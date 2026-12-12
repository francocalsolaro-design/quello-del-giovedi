-- =====================================================================
-- QUELLI DEL GIOVEDÌ — Migrazione 1: schema principale
-- ---------------------------------------------------------------------
-- Principi:
--  * Le statistiche NON vengono mai salvate: sono calcolate al volo dalle
--    partite registrate (vedi migrazione 3). Così una modifica a una
--    partita aggiorna tutto automaticamente e non esistono duplicazioni.
--  * Integrità garantita dal database (chiavi esterne, vincoli, trigger),
--    non solo dall'interfaccia.
--  * Nessun dato storico viene cancellato automaticamente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipi enumerati
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'member');
create type public.player_role as enum ('portiere', 'difensore', 'centrocampista', 'attaccante', 'jolly');
create type public.match_status as enum ('draft', 'completed');
create type public.team_side as enum ('A', 'B');

-- ---------------------------------------------------------------------
-- Funzione di utilità: aggiorna updated_at
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- GIOCATORI: anagrafica permanente
-- ---------------------------------------------------------------------
create table public.players (
  id              uuid primary key default gen_random_uuid(),
  first_name      text not null check (length(btrim(first_name)) between 1 and 60),
  last_name       text not null default '' check (length(last_name) <= 60),
  nickname        text check (nickname is null or length(btrim(nickname)) between 1 and 40),
  photo_url       text,
  preferred_role  public.player_role,
  joined_on       date,
  is_active       boolean not null default true,
  is_guest        boolean not null default false, -- giocatore occasionale
  notes           text check (notes is null or length(notes) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.players is 'Anagrafica permanente dei partecipanti. Non si cancella un giocatore con partite: lo si disattiva.';
comment on column public.players.is_guest is 'Giocatore occasionale (ospite).';

-- Evita doppioni evidenti (stesso nome, cognome e soprannome).
create unique index players_identity_uq
  on public.players (lower(btrim(first_name)), lower(btrim(last_name)), coalesce(lower(btrim(nickname)), ''));

create trigger players_touch before update on public.players
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- PROFILI UTENTE (account di accesso) e permessi
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text,
  display_name  text not null default '' check (length(display_name) <= 60),
  role          public.app_role not null default 'member',
  approved      boolean not null default false, -- un admin deve approvare i nuovi account
  can_vote      boolean not null default true,  -- può partecipare alle votazioni dei premi
  can_rate      boolean not null default false, -- "pagellista": può inserire i voti
  player_id     uuid unique references public.players (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.profiles is 'Un profilo per ogni account. Il primo account creato diventa automaticamente amministratore.';

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Funzioni di controllo dei permessi (usate dalle regole RLS).
-- SECURITY DEFINER per poter leggere profiles senza ricorsione RLS.
create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.approved
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.approved and p.role = 'admin'
  );
$$;

create or replace function public.can_rate()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.approved and (p.role = 'admin' or p.can_rate)
  );
$$;

-- Alla registrazione di un nuovo account crea il profilo.
-- Il primissimo account dell'installazione diventa amministratore approvato.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first boolean;
begin
  perform pg_advisory_xact_lock(424242); -- evita due "primi admin" in parallelo
  select not exists (select 1 from public.profiles) into v_first;
  insert into public.profiles (id, email, display_name, role, approved, can_rate)
  values (
    new.id,
    new.email,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    case when v_first then 'admin'::public.app_role else 'member'::public.app_role end,
    v_first,
    v_first
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Protegge i campi sensibili del profilo: solo un admin può cambiarli,
-- e non si può rimuovere l'ultimo amministratore.
create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role, new.approved, new.can_vote, new.can_rate, new.player_id, new.email)
     is distinct from (old.role, old.approved, old.can_vote, old.can_rate, old.player_id, old.email)
     and not public.is_admin()
     and auth.uid() is not null -- le operazioni di servizio (SQL editor) sono consentite
  then
    raise exception 'Solo un amministratore può modificare ruolo e permessi.'
      using errcode = '42501';
  end if;

  if old.role = 'admin' and old.approved
     and (new.role <> 'admin' or not new.approved)
     and (select count(*) from public.profiles where role = 'admin' and approved) <= 1
  then
    raise exception 'Deve rimanere almeno un amministratore.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

create or replace function public.protect_last_admin_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.approved
     and (select count(*) from public.profiles where role = 'admin' and approved) <= 1
     and exists (select 1 from auth.users u where u.id = old.id) -- non durante la cancellazione dell'account
  then
    raise exception 'Deve rimanere almeno un amministratore.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger profiles_protect_delete before delete on public.profiles
  for each row execute function public.protect_last_admin_delete();

-- ---------------------------------------------------------------------
-- SQUADRE: sempre due (lato A e lato B), nomi personalizzabili.
-- ---------------------------------------------------------------------
create table public.teams (
  side        public.team_side primary key,
  name        text not null check (length(btrim(name)) between 1 and 40),
  color       text not null default '#c6ff3d' check (color ~ '^#[0-9a-fA-F]{6}$'),
  updated_at  timestamptz not null default now()
);
comment on table public.teams is 'Le due squadre storiche. Il nome si può cambiare in qualsiasi momento; lo storico resta legato al lato (A/B).';

insert into public.teams (side, name, color) values
  ('A', 'Squadra A', '#c6ff3d'),
  ('B', 'Squadra B', '#f5f5f4');

create trigger teams_touch before update on public.teams
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- STAGIONI: intervalli di date che non possono sovrapporsi.
-- La stagione di una partita si ricava dalla data (non viene salvata),
-- quindi creare o modificare una stagione riclassifica tutto in automatico.
-- ---------------------------------------------------------------------
create table public.seasons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(btrim(name)) between 1 and 40),
  start_date  date not null,
  end_date    date not null,
  created_at  timestamptz not null default now(),
  check (end_date >= start_date),
  constraint seasons_no_overlap exclude using gist (daterange(start_date, end_date, '[]') with &&)
);

-- ---------------------------------------------------------------------
-- PARTITE
-- ---------------------------------------------------------------------
create table public.matches (
  id              uuid primary key default gen_random_uuid(),
  played_on       date not null,
  kickoff_time    time,
  venue           text check (venue is null or length(venue) <= 120),
  status          public.match_status not null default 'draft',
  score_a         smallint check (score_a between 0 and 99),
  score_b         smallint check (score_b between 0 and 99),
  ratings_locked  boolean not null default false, -- pagelle chiuse definitivamente
  notes           text check (notes is null or length(notes) <= 4000),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint completed_has_score check (status = 'draft' or (score_a is not null and score_b is not null))
);
create index matches_played_on_idx on public.matches (played_on desc);

create trigger matches_touch before update on public.matches
  for each row execute function public.touch_updated_at();

-- Formazioni effettive: chi ha giocato e in quale squadra.
-- La chiave primaria impedisce di inserire due volte lo stesso giocatore.
create table public.match_players (
  match_id   uuid not null references public.matches (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete restrict,
  side       public.team_side not null,
  primary key (match_id, player_id)
);
create index match_players_player_idx on public.match_players (player_id);

-- Gol. side = squadra a cui viene assegnato il gol.
-- Per un autogol, scorer_id è chi l'ha commesso (giocatore della squadra avversaria).
-- scorer_id nullo = gol non attribuito (marcatore non ricordato).
-- Le chiavi esterne composte garantiscono che marcatore e assistman siano presenti.
create table public.goals (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  side         public.team_side not null,
  scorer_id    uuid,
  assist_id    uuid,
  is_own_goal  boolean not null default false,
  minute       smallint check (minute is null or minute between 0 and 200),
  created_at   timestamptz not null default now(),
  constraint goals_scorer_fk foreign key (match_id, scorer_id)
    references public.match_players (match_id, player_id) on delete restrict,
  constraint goals_assist_fk foreign key (match_id, assist_id)
    references public.match_players (match_id, player_id) on delete restrict,
  constraint own_goal_needs_player check (not is_own_goal or scorer_id is not null),
  constraint own_goal_no_assist check (not is_own_goal or assist_id is null),
  constraint assist_not_scorer check (assist_id is null or scorer_id is null or assist_id <> scorer_id)
);
create index goals_match_idx on public.goals (match_id);
create index goals_scorer_idx on public.goals (scorer_id);
create index goals_assist_idx on public.goals (assist_id);

-- Turni in porta: chi ha difeso la porta e quanti gol ha subito in quel periodo.
-- Più turni per partita permettono di registrare i cambi di ruolo.
create table public.goalkeeper_spells (
  id              uuid primary key default gen_random_uuid(),
  match_id        uuid not null references public.matches (id) on delete cascade,
  player_id       uuid not null,
  side            public.team_side not null,
  goals_conceded  smallint not null default 0 check (goals_conceded between 0 and 99),
  from_minute     smallint check (from_minute is null or from_minute between 0 and 200),
  to_minute       smallint check (to_minute is null or to_minute between 0 and 200),
  constraint gk_player_fk foreign key (match_id, player_id)
    references public.match_players (match_id, player_id) on delete cascade,
  constraint gk_minutes check (from_minute is null or to_minute is null or to_minute >= from_minute)
);
create index gk_match_idx on public.goalkeeper_spells (match_id);
create index gk_player_idx on public.goalkeeper_spells (player_id);

-- Pagelle: voto da 1 a 10 con mezzi voti, commento facoltativo.
create table public.ratings (
  match_id    uuid not null,
  player_id   uuid not null,
  rating      numeric(3,1) not null
                check (rating between 1 and 10 and rating * 2 = trunc(rating * 2)),
  comment     text check (comment is null or length(comment) <= 500),
  rated_by    uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (match_id, player_id),
  constraint ratings_player_fk foreign key (match_id, player_id)
    references public.match_players (match_id, player_id) on delete cascade
);
create index ratings_player_idx on public.ratings (player_id);

-- Coerenza delle squadre: marcatore/assist/portiere devono essere nella squadra giusta.
create or replace function public.check_goal_sides()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_scorer_side public.team_side;
  v_assist_side public.team_side;
begin
  if new.scorer_id is not null then
    select side into v_scorer_side from public.match_players
      where match_id = new.match_id and player_id = new.scorer_id;
    if not new.is_own_goal and v_scorer_side <> new.side then
      raise exception 'Il marcatore deve giocare nella squadra a cui è assegnato il gol.' using errcode = '23514';
    end if;
    if new.is_own_goal and v_scorer_side = new.side then
      raise exception 'Un autogol deve essere commesso da un giocatore della squadra avversaria.' using errcode = '23514';
    end if;
  end if;
  if new.assist_id is not null then
    select side into v_assist_side from public.match_players
      where match_id = new.match_id and player_id = new.assist_id;
    if v_assist_side <> new.side then
      raise exception 'L''assist deve essere di un compagno di squadra del marcatore.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger goals_check_sides before insert or update on public.goals
  for each row execute function public.check_goal_sides();

create or replace function public.check_gk_side()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.match_players
    where match_id = new.match_id and player_id = new.player_id and side = new.side
  ) then
    raise exception 'Il portiere deve appartenere alla squadra indicata.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger gk_check_side before insert or update on public.goalkeeper_spells
  for each row execute function public.check_gk_side();

-- Se un giocatore cambia squadra nella formazione, i dati collegati devono essere ricontrollati:
-- il controllo finale lo fa validate_match (vincolo differito più sotto).

-- Blocco pagelle: se la partita ha le pagelle chiuse, i voti non si toccano.
create or replace function public.check_ratings_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_locked boolean;
  v_match uuid := coalesce(new.match_id, old.match_id);
begin
  select ratings_locked into v_locked from public.matches where id = v_match;
  -- se la partita non esiste più (cancellazione a cascata) si consente
  if coalesce(v_locked, false) then
    raise exception 'Le pagelle di questa partita sono chiuse. Riaprile per modificarle.' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger ratings_lock before insert or update or delete on public.ratings
  for each row execute function public.check_ratings_lock();

-- ---------------------------------------------------------------------
-- VALIDAZIONE DI UNA PARTITA
-- Restituisce errori (bloccanti) e avvisi. Una partita "completed" deve
-- essere priva di errori; una bozza può essere salvata comunque.
-- ---------------------------------------------------------------------
create or replace function public.validate_match(p_match_id uuid)
returns table (level text, code text, message text)
language plpgsql
stable
set search_path = ''
as $$
declare
  m public.matches%rowtype;
  v_goals_a int;
  v_goals_b int;
  v_players_a int;
  v_players_b int;
  v_gk_a int;
  v_gk_b int;
  v_conc_a int;
  v_conc_b int;
  v_unattributed int;
  v_unrated int;
  v_wrong_side int;
begin
  select * into m from public.matches where id = p_match_id;
  if not found then
    return query select 'error', 'not_found', 'Partita non trovata.';
    return;
  end if;

  select count(*) filter (where side = 'A'), count(*) filter (where side = 'B')
    into v_players_a, v_players_b
    from public.match_players where match_id = p_match_id;

  select count(*) filter (where side = 'A'), count(*) filter (where side = 'B'),
         count(*) filter (where scorer_id is null)
    into v_goals_a, v_goals_b, v_unattributed
    from public.goals where match_id = p_match_id;

  select count(*) filter (where side = 'A'), count(*) filter (where side = 'B'),
         coalesce(sum(goals_conceded) filter (where side = 'A'), 0),
         coalesce(sum(goals_conceded) filter (where side = 'B'), 0)
    into v_gk_a, v_gk_b, v_conc_a, v_conc_b
    from public.goalkeeper_spells where match_id = p_match_id;

  -- dati incoerenti dopo un cambio di squadra
  select count(*) into v_wrong_side
    from public.goals g
    left join public.match_players s on s.match_id = g.match_id and s.player_id = g.scorer_id
    left join public.match_players a on a.match_id = g.match_id and a.player_id = g.assist_id
   where g.match_id = p_match_id
     and ((s.player_id is not null and ((not g.is_own_goal and s.side <> g.side) or (g.is_own_goal and s.side = g.side)))
       or (a.player_id is not null and a.side <> g.side));
  if v_wrong_side > 0 then
    return query select 'error', 'goal_side', 'Alcuni gol o assist sono assegnati a giocatori della squadra sbagliata.';
  end if;

  if v_players_a = 0 or v_players_b = 0 then
    return query select 'error', 'empty_team', 'Ogni squadra deve avere almeno un giocatore.';
  end if;

  if m.score_a is null or m.score_b is null then
    return query select 'error', 'no_score', 'Manca il risultato finale.';
  else
    if v_goals_a <> m.score_a or v_goals_b <> m.score_b then
      return query select 'error', 'score_mismatch',
        format('Il risultato (%s-%s) non corrisponde ai gol registrati (%s-%s).', m.score_a, m.score_b, v_goals_a, v_goals_b);
    end if;
    if v_gk_a > 0 and v_conc_a <> m.score_b then
      return query select 'error', 'gk_mismatch_a',
        format('I gol subiti dai portieri della squadra A (%s) non corrispondono ai gol avversari (%s).', v_conc_a, m.score_b);
    end if;
    if v_gk_b > 0 and v_conc_b <> m.score_a then
      return query select 'error', 'gk_mismatch_b',
        format('I gol subiti dai portieri della squadra B (%s) non corrispondono ai gol avversari (%s).', v_conc_b, m.score_a);
    end if;
  end if;

  if v_gk_a = 0 or v_gk_b = 0 then
    return query select 'warning', 'no_goalkeeper', 'Non sono stati indicati i portieri di entrambe le squadre.';
  end if;
  if v_unattributed > 0 then
    return query select 'warning', 'unattributed', format('%s gol senza marcatore indicato.', v_unattributed);
  end if;
  if abs(v_players_a - v_players_b) > 1 then
    return query select 'warning', 'unbalanced', format('Squadre con numero di giocatori diverso (%s contro %s).', v_players_a, v_players_b);
  end if;

  select count(*) into v_unrated
    from public.match_players mp
   where mp.match_id = p_match_id
     and not exists (select 1 from public.ratings r where r.match_id = mp.match_id and r.player_id = mp.player_id);
  if v_unrated > 0 and v_players_a + v_players_b > 0 then
    return query select 'warning', 'unrated', format('%s giocatori senza voto in pagella.', v_unrated);
  end if;
end;
$$;

-- Vincolo differito: al momento del COMMIT ogni partita "completed" che è
-- stata toccata deve essere coerente. Così la coerenza è garantita anche
-- se qualcuno modifica le tabelle senza passare dall'app.
create or replace function public.enforce_match_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match uuid;
  v_status public.match_status;
  v_errors text;
begin
  if tg_table_name = 'matches' then
    v_match := coalesce(new.id, old.id);
  else
    v_match := coalesce(new.match_id, old.match_id);
  end if;

  select status into v_status from public.matches where id = v_match;
  if v_status is distinct from 'completed' then
    return null;
  end if;

  select string_agg(message, ' ') into v_errors
    from public.validate_match(v_match) where level = 'error';
  if v_errors is not null then
    raise exception 'Partita non valida: %', v_errors using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger matches_consistency
  after insert or update on public.matches
  deferrable initially deferred
  for each row execute function public.enforce_match_consistency();
create constraint trigger match_players_consistency
  after insert or update or delete on public.match_players
  deferrable initially deferred
  for each row execute function public.enforce_match_consistency();
create constraint trigger goals_consistency
  after insert or update or delete on public.goals
  deferrable initially deferred
  for each row execute function public.enforce_match_consistency();
create constraint trigger gk_consistency
  after insert or update or delete on public.goalkeeper_spells
  deferrable initially deferred
  for each row execute function public.enforce_match_consistency();

-- ---------------------------------------------------------------------
-- PREMI E VOTAZIONI
-- ---------------------------------------------------------------------
create table public.awards (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[a-z0-9_]+$'),
  name          text not null check (length(btrim(name)) between 1 and 60),
  description   text,
  is_automatic  boolean not null default false, -- assegnato dal calcolo (es. Scarpa d'Oro)
  sort_order    smallint not null default 100,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- Catalogo iniziale dei premi (configurazione, non dati di gioco).
insert into public.awards (code, name, description, is_automatic, sort_order) values
  ('pallone_oro',     'Pallone d''Oro',            'Miglior giocatore della stagione.',                   false, 10),
  ('scarpa_oro',      'Scarpa d''Oro',             'Capocannoniere della stagione (calcolata in automatico dai gol registrati).', true, 20),
  ('miglior_portiere','Miglior portiere',          'Miglior portiere della stagione.',                    false, 30),
  ('piu_migliorato',  'Giocatore più migliorato',  'Chi è cresciuto di più durante la stagione.',         false, 40),
  ('fair_play',       'Premio Fair Play',          'Correttezza e sportività.',                           false, 50),
  ('simpatia',        'Premio Simpatia',           'L''anima dello spogliatoio.',                         false, 60),
  ('bidone_oro',      'Bidone d''Oro',             'Il "peggior" giocatore della stagione. Con affetto.', false, 70);

create table public.polls (
  id           uuid primary key default gen_random_uuid(),
  award_id     uuid not null references public.awards (id) on delete restrict,
  season_id    uuid references public.seasons (id) on delete restrict,
  title        text not null check (length(btrim(title)) between 1 and 120),
  description  text check (description is null or length(description) <= 1000),
  opens_at     timestamptz not null default now(),
  closes_at    timestamptz not null,
  closed_at    timestamptz, -- chiusura anticipata manuale
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table public.poll_candidates (
  poll_id    uuid not null references public.polls (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete restrict,
  primary key (poll_id, player_id)
);

-- Voti: nessuno (nemmeno l'admin) può leggerli dall'app. Si vota solo
-- tramite cast_vote() e i totali si leggono solo a votazione chiusa.
create table public.votes (
  poll_id       uuid not null references public.polls (id) on delete cascade,
  voter_id      uuid not null references auth.users (id) on delete cascade,
  candidate_id  uuid not null,
  created_at    timestamptz not null default now(),
  primary key (poll_id, voter_id), -- un solo voto per premio
  constraint votes_candidate_fk foreign key (poll_id, candidate_id)
    references public.poll_candidates (poll_id, player_id) on delete no action
);

create table public.award_winners (
  id          uuid primary key default gen_random_uuid(),
  award_id    uuid not null references public.awards (id) on delete restrict,
  season_id   uuid references public.seasons (id) on delete restrict,
  player_id   uuid not null references public.players (id) on delete restrict,
  poll_id     uuid references public.polls (id) on delete set null,
  awarded_on  date not null default current_date,
  notes       text check (notes is null or length(notes) <= 500),
  created_at  timestamptz not null default now()
);
create unique index award_winners_uq
  on public.award_winners (award_id, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid), player_id);

-- ---------------------------------------------------------------------
-- NOTIZIE E IMPOSTAZIONI
-- ---------------------------------------------------------------------
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 1 and 120),
  body        text check (body is null or length(body) <= 4000),
  pinned      boolean not null default false,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.app_settings (
  id                 smallint primary key default 1 check (id = 1), -- riga unica
  match_weekday      smallint not null default 4 check (match_weekday between 0 and 6), -- 0 = domenica, 4 = giovedì
  kickoff_time       time not null default '21:00',
  default_venue      text check (default_venue is null or length(default_venue) <= 120),
  next_match_date    date,  -- se valorizzata sostituisce il "prossimo giovedì"
  next_match_note    text check (next_match_note is null or length(next_match_note) <= 300),
  updated_at         timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- REGISTRO DELLE MODIFICHE (audit): conserva ogni versione precedente
-- dei dati più importanti, così nulla va perso anche dopo una correzione.
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  operation   text not null,
  row_id      text,
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index audit_log_changed_at_idx on public.audit_log (changed_at desc);

create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_id text;
begin
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id',
                   concat_ws('/', coalesce(v_new, v_old) ->> 'match_id', coalesce(v_new, v_old) ->> 'player_id'),
                   coalesce(v_new, v_old) ->> 'side');
  insert into public.audit_log (table_name, operation, row_id, old_data, new_data, changed_by)
  values (tg_table_name, tg_op, v_id, v_old, v_new, auth.uid());
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['players', 'teams', 'seasons', 'matches', 'match_players', 'goals',
                           'goalkeeper_spells', 'ratings', 'polls', 'award_winners', 'profiles']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end;
$$;
