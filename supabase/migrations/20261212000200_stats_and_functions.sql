-- =====================================================================
-- QUELLI DEL GIOVEDÌ — Migrazione 2: viste, motore statistico, funzioni
-- ---------------------------------------------------------------------
-- Tutte le statistiche si calcolano da qui, partendo SOLO dalle partite
-- con stato 'completed'. Nessun numero è memorizzato a parte: se una
-- partita viene corretta, ogni classifica è subito aggiornata.
-- =====================================================================

-- Partite con stagione (ricavata dalla data) e numero progressivo.
-- Il numero progressivo è l'ordine cronologico tra le partite disputate:
-- se si inserisce una partita vecchia dimenticata, la numerazione resta corretta.
create or replace view public.matches_view
with (security_invoker = true)
as
select
  m.*,
  s.id   as season_id,
  s.name as season_name,
  case when m.status = 'completed' then
    row_number() over (partition by (m.status = 'completed') order by m.played_on, m.created_at)
  end as match_number,
  case
    when m.status <> 'completed' then null
    when m.score_a > m.score_b then 'A'
    when m.score_b > m.score_a then 'B'
    else 'X'
  end as outcome
from public.matches m
left join public.seasons s on m.played_on between s.start_date and s.end_date;

-- Una riga per giocatore per partita disputata: base dello storico individuale.
create or replace view public.player_match_rows
with (security_invoker = true)
as
select
  mp.match_id,
  mp.player_id,
  mp.side,
  mv.played_on,
  mv.match_number,
  mv.season_id,
  case when mp.side = 'A' then mv.score_a else mv.score_b end as goals_for,
  case when mp.side = 'A' then mv.score_b else mv.score_a end as goals_against,
  case
    when mv.outcome = 'X' then 'P'
    when mv.outcome = mp.side::text then 'V'
    else 'S'
  end as team_result,
  (select count(*) from public.goals g where g.match_id = mp.match_id and g.scorer_id = mp.player_id and not g.is_own_goal)::int as goals,
  (select count(*) from public.goals g where g.match_id = mp.match_id and g.assist_id = mp.player_id)::int as assists,
  (select count(*) from public.goals g where g.match_id = mp.match_id and g.scorer_id = mp.player_id and g.is_own_goal)::int as own_goals,
  r.rating,
  r.comment as rating_comment,
  (select count(*) from public.goalkeeper_spells k where k.match_id = mp.match_id and k.player_id = mp.player_id) > 0 as was_goalkeeper,
  (select sum(k.goals_conceded) from public.goalkeeper_spells k where k.match_id = mp.match_id and k.player_id = mp.player_id)::int as gk_goals_conceded
from public.match_players mp
join public.matches_view mv on mv.id = mp.match_id and mv.status = 'completed'
left join public.ratings r on r.match_id = mp.match_id and r.player_id = mp.player_id;

-- Partite disputate nel periodo richiesto (stagione o intero storico).
create or replace function public.scope_matches(p_season_id uuid default null)
returns table (id uuid, played_on date, score_a smallint, score_b smallint)
language sql
stable
set search_path = ''
as $$
  select m.id, m.played_on, m.score_a, m.score_b
  from public.matches m
  where m.status = 'completed'
    and (
      p_season_id is null
      or exists (
        select 1 from public.seasons s
        where s.id = p_season_id and m.played_on between s.start_date and s.end_date
      )
    );
$$;

-- ---------------------------------------------------------------------
-- STATISTICHE INDIVIDUALI
-- ---------------------------------------------------------------------
create or replace function public.player_stats(p_season_id uuid default null)
returns table (
  player_id              uuid,
  appearances            int,
  goals                  int,
  assists                int,
  own_goals              int,
  goals_per_match        numeric,
  ratings_count          int,
  avg_rating             numeric,
  best_rating            numeric,
  worst_rating           numeric,
  gk_appearances         int,
  gk_goals_conceded      int,
  gk_conceded_per_match  numeric,
  gk_clean_sheets        int
)
language sql
stable
set search_path = ''
as $$
  with scope as (
    select id from public.scope_matches(p_season_id)
  ),
  app as (
    select mp.player_id, count(*)::int as n
    from public.match_players mp join scope on scope.id = mp.match_id
    group by mp.player_id
  ),
  gl as (
    select g.scorer_id as player_id,
           count(*) filter (where not g.is_own_goal)::int as goals,
           count(*) filter (where g.is_own_goal)::int as own_goals
    from public.goals g join scope on scope.id = g.match_id
    where g.scorer_id is not null
    group by g.scorer_id
  ),
  ast as (
    select g.assist_id as player_id, count(*)::int as assists
    from public.goals g join scope on scope.id = g.match_id
    where g.assist_id is not null
    group by g.assist_id
  ),
  rt as (
    select r.player_id, count(*)::int as n, avg(r.rating) as avg_r, max(r.rating) as best, min(r.rating) as worst
    from public.ratings r join scope on scope.id = r.match_id
    group by r.player_id
  ),
  gk_match as (
    select k.player_id, k.match_id, sum(k.goals_conceded)::int as conceded
    from public.goalkeeper_spells k join scope on scope.id = k.match_id
    group by k.player_id, k.match_id
  ),
  gk as (
    select player_id, count(*)::int as n, sum(conceded)::int as conceded,
           count(*) filter (where conceded = 0)::int as clean
    from gk_match group by player_id
  )
  select
    p.id,
    coalesce(app.n, 0),
    coalesce(gl.goals, 0),
    coalesce(ast.assists, 0),
    coalesce(gl.own_goals, 0),
    case when coalesce(app.n, 0) > 0 then round(coalesce(gl.goals, 0)::numeric / app.n, 2) end,
    coalesce(rt.n, 0),
    round(rt.avg_r, 2),
    rt.best,
    rt.worst,
    coalesce(gk.n, 0),
    coalesce(gk.conceded, 0),
    case when coalesce(gk.n, 0) > 0 then round(gk.conceded::numeric / gk.n, 2) end,
    coalesce(gk.clean, 0)
  from public.players p
  left join app on app.player_id = p.id
  left join gl  on gl.player_id  = p.id
  left join ast on ast.player_id = p.id
  left join rt  on rt.player_id  = p.id
  left join gk  on gk.player_id  = p.id;
$$;

-- ---------------------------------------------------------------------
-- STATISTICHE DI SQUADRA (le vittorie appartengono solo alle squadre)
-- ---------------------------------------------------------------------
create or replace function public.team_stats(p_season_id uuid default null)
returns table (
  side           public.team_side,
  name           text,
  color          text,
  played         int,
  wins           int,
  draws          int,
  losses         int,
  goals_for      int,
  goals_against  int,
  goal_diff      int
)
language sql
stable
set search_path = ''
as $$
  with scope as (select * from public.scope_matches(p_season_id)),
  per_side as (
    select 'A'::public.team_side as side, score_a as gf, score_b as ga from scope
    union all
    select 'B'::public.team_side, score_b, score_a from scope
  )
  select
    t.side, t.name, t.color,
    count(ps.side)::int,
    count(*) filter (where ps.gf > ps.ga)::int,
    count(*) filter (where ps.gf = ps.ga)::int,
    count(*) filter (where ps.gf < ps.ga)::int,
    coalesce(sum(ps.gf), 0)::int,
    coalesce(sum(ps.ga), 0)::int,
    (coalesce(sum(ps.gf), 0) - coalesce(sum(ps.ga), 0))::int
  from public.teams t
  left join per_side ps on ps.side = t.side
  group by t.side, t.name, t.color
  order by t.side;
$$;

-- ---------------------------------------------------------------------
-- SALVATAGGIO ATOMICO DI UNA PARTITA
-- Riceve l'intera partita in JSON e la salva in un'unica transazione:
-- o va tutto a buon fine o non cambia nulla. Le righe collegate vengono
-- sostituite, quindi una modifica non può mai duplicare gol o presenze.
--
-- Formato:
-- {
--   "id": uuid | null,            -- null = nuova partita
--   "played_on": "2026-12-10", "kickoff_time": "21:00", "venue": "...",
--   "status": "draft" | "completed", "score_a": 5, "score_b": 3, "notes": "...",
--   "players":     [{"player_id": uuid, "side": "A"}],
--   "goals":       [{"side": "A", "scorer_id": uuid|null, "assist_id": uuid|null, "is_own_goal": false, "minute": null}],
--   "goalkeepers": [{"player_id": uuid, "side": "A", "goals_conceded": 3, "from_minute": null, "to_minute": null}],
--   "ratings":     [{"player_id": uuid, "rating": 6.5, "comment": "..."}]   -- facoltativo
-- }
-- ---------------------------------------------------------------------
create or replace function public.save_match(p jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id      uuid := nullif(p ->> 'id', '')::uuid;
  v_locked  boolean := false;
  v_dup     text;
begin
  if not public.is_admin() then
    raise exception 'Solo un amministratore può registrare o modificare le partite.' using errcode = '42501';
  end if;
  if nullif(p ->> 'played_on', '') is null then
    raise exception 'Indica la data della partita.' using errcode = '23514';
  end if;

  -- giocatori inseriti due volte
  select string_agg(distinct coalesce(nullif(btrim(pl.nickname), ''), pl.first_name || ' ' || pl.last_name), ', ')
    into v_dup
    from (
      select (x ->> 'player_id')::uuid as player_id
      from jsonb_array_elements(coalesce(p -> 'players', '[]'::jsonb)) x
    ) s
    join public.players pl on pl.id = s.player_id
   group by s.player_id
  having count(*) > 1;
  if v_dup is not null then
    raise exception 'Giocatore inserito due volte: %', v_dup using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.matches (played_on, kickoff_time, venue, status, score_a, score_b, notes, created_by)
    values (
      (p ->> 'played_on')::date,
      nullif(p ->> 'kickoff_time', '')::time,
      nullif(btrim(p ->> 'venue'), ''),
      coalesce(nullif(p ->> 'status', ''), 'draft')::public.match_status,
      nullif(p ->> 'score_a', '')::smallint,
      nullif(p ->> 'score_b', '')::smallint,
      nullif(btrim(p ->> 'notes'), ''),
      auth.uid()
    )
    returning id into v_id;
  else
    update public.matches set
      played_on    = (p ->> 'played_on')::date,
      kickoff_time = nullif(p ->> 'kickoff_time', '')::time,
      venue        = nullif(btrim(p ->> 'venue'), ''),
      status       = coalesce(nullif(p ->> 'status', ''), 'draft')::public.match_status,
      score_a      = nullif(p ->> 'score_a', '')::smallint,
      score_b      = nullif(p ->> 'score_b', '')::smallint,
      notes        = nullif(btrim(p ->> 'notes'), '')
    where id = v_id
    returning ratings_locked into v_locked;
    if not found then
      raise exception 'Partita non trovata.' using errcode = 'P0002';
    end if;
  end if;

  -- 1. eventi collegati (verranno reinseriti)
  delete from public.goals where match_id = v_id;
  delete from public.goalkeeper_spells where match_id = v_id;

  -- 2. formazioni: rimuove chi non c'è più, aggiorna/aggiunge gli altri
  delete from public.match_players mp
   where mp.match_id = v_id
     and mp.player_id not in (
       select (x ->> 'player_id')::uuid from jsonb_array_elements(coalesce(p -> 'players', '[]'::jsonb)) x
     );

  insert into public.match_players (match_id, player_id, side)
  select v_id, (x ->> 'player_id')::uuid, (x ->> 'side')::public.team_side
    from jsonb_array_elements(coalesce(p -> 'players', '[]'::jsonb)) x
  on conflict (match_id, player_id) do update set side = excluded.side
    where public.match_players.side is distinct from excluded.side;

  -- 3. gol, assist, autogol
  insert into public.goals (match_id, side, scorer_id, assist_id, is_own_goal, minute)
  select v_id,
         (x ->> 'side')::public.team_side,
         nullif(x ->> 'scorer_id', '')::uuid,
         nullif(x ->> 'assist_id', '')::uuid,
         coalesce((x ->> 'is_own_goal')::boolean, false),
         nullif(x ->> 'minute', '')::smallint
    from jsonb_array_elements(coalesce(p -> 'goals', '[]'::jsonb)) x;

  -- 4. portieri
  insert into public.goalkeeper_spells (match_id, player_id, side, goals_conceded, from_minute, to_minute)
  select v_id,
         (x ->> 'player_id')::uuid,
         (x ->> 'side')::public.team_side,
         coalesce(nullif(x ->> 'goals_conceded', '')::smallint, 0),
         nullif(x ->> 'from_minute', '')::smallint,
         nullif(x ->> 'to_minute', '')::smallint
    from jsonb_array_elements(coalesce(p -> 'goalkeepers', '[]'::jsonb)) x;

  -- 5. pagelle (solo se inviate e se non sono chiuse)
  if p ? 'ratings' and not v_locked then
    perform public.save_ratings(v_id, p -> 'ratings');
  end if;

  return v_id;
end;
$$;

-- Pagelle: utilizzabile dall'admin e dal "pagellista" (can_rate).
-- Sostituisce i voti della partita con quelli inviati; un giocatore
-- senza voto non entra nelle medie.
create or replace function public.save_ratings(p_match_id uuid, p_ratings jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.can_rate() then
    raise exception 'Non hai i permessi per inserire le pagelle.' using errcode = '42501';
  end if;

  delete from public.ratings r
   where r.match_id = p_match_id
     and r.player_id not in (
       select (x ->> 'player_id')::uuid
         from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) x
        where nullif(x ->> 'rating', '') is not null
     );

  insert into public.ratings (match_id, player_id, rating, comment, rated_by)
  select p_match_id,
         (x ->> 'player_id')::uuid,
         (x ->> 'rating')::numeric,
         nullif(btrim(x ->> 'comment'), ''),
         auth.uid()
    from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) x
   where nullif(x ->> 'rating', '') is not null
  on conflict (match_id, player_id) do update
     set rating = excluded.rating, comment = excluded.comment, rated_by = excluded.rated_by
   where (public.ratings.rating, public.ratings.comment) is distinct from (excluded.rating, excluded.comment);
end;
$$;

-- Chiusura/riapertura delle pagelle. Chiude: admin o pagellista. Riapre: solo admin.
create or replace function public.set_ratings_locked(p_match_id uuid, p_locked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_locked and not public.can_rate() then
    raise exception 'Non hai i permessi per chiudere le pagelle.' using errcode = '42501';
  end if;
  if not p_locked and not public.is_admin() then
    raise exception 'Solo un amministratore può riaprire le pagelle.' using errcode = '42501';
  end if;
  update public.matches set ratings_locked = p_locked where id = p_match_id;
  if not found then
    raise exception 'Partita non trovata.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- VOTAZIONI ANONIME
-- ---------------------------------------------------------------------
create or replace function public.poll_is_open(p public.polls)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.closed_at is null and now() >= p.opens_at and now() < p.closes_at;
$$;

create or replace function public.cast_vote(p_poll_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and approved and can_vote) then
    raise exception 'Non sei abilitato a votare.' using errcode = '42501';
  end if;
  select * into v_poll from public.polls where id = p_poll_id;
  if not found then
    raise exception 'Votazione non trovata.' using errcode = 'P0002';
  end if;
  if not public.poll_is_open(v_poll) then
    raise exception 'La votazione non è aperta.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.poll_candidates where poll_id = p_poll_id and player_id = p_candidate_id) then
    raise exception 'Candidato non valido.' using errcode = '23503';
  end if;
  begin
    insert into public.votes (poll_id, voter_id, candidate_id) values (p_poll_id, auth.uid(), p_candidate_id);
  exception when unique_violation then
    raise exception 'Hai già votato per questo premio.' using errcode = '23505';
  end;
end;
$$;

-- Stato di una votazione visibile a tutti: quanti hanno votato e se io ho votato.
-- Non rivela MAI per chi ha votato qualcuno.
create or replace function public.poll_status(p_poll_id uuid)
returns table (is_open boolean, votes_cast int, eligible_voters int, has_voted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.poll_is_open(p),
    (select count(*)::int from public.votes v where v.poll_id = p.id),
    (select count(*)::int from public.profiles pr where pr.approved and pr.can_vote),
    exists (select 1 from public.votes v where v.poll_id = p.id and v.voter_id = auth.uid())
  from public.polls p
  where p.id = p_poll_id and public.is_member();
$$;

-- Risultati: disponibili solo a votazione chiusa.
create or replace function public.poll_results(p_poll_id uuid)
returns table (player_id uuid, votes int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_poll public.polls%rowtype;
begin
  if not public.is_member() then
    raise exception 'Accesso non autorizzato.' using errcode = '42501';
  end if;
  select * into v_poll from public.polls where id = p_poll_id;
  if not found then
    raise exception 'Votazione non trovata.' using errcode = 'P0002';
  end if;
  if v_poll.closed_at is null and now() < v_poll.closes_at then
    raise exception 'I risultati saranno visibili alla chiusura della votazione.' using errcode = 'P0001';
  end if;
  return query
    select c.player_id, count(v.voter_id)::int
      from public.poll_candidates c
      left join public.votes v on v.poll_id = c.poll_id and v.candidate_id = c.player_id
     where c.poll_id = p_poll_id
     group by c.player_id
     order by count(v.voter_id) desc;
end;
$$;

-- Chiusura anticipata di una votazione (admin).
create or replace function public.close_poll(p_poll_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un amministratore può chiudere una votazione.' using errcode = '42501';
  end if;
  update public.polls set closed_at = now() where id = p_poll_id and closed_at is null;
end;
$$;
