-- =====================================================================
-- QUELLI DEL GIOVEDÌ — Migrazione 3: regole di accesso (Row Level Security)
-- ---------------------------------------------------------------------
--  * Utente non registrato o non approvato: non vede nulla.
--  * Membro approvato: legge tutto (tranne i singoli voti e i dati
--    degli altri account), vota, modifica il proprio nome visualizzato.
--  * Pagellista (can_rate): inserisce e modifica le pagelle.
--  * Amministratore: gestisce tutto.
-- =====================================================================

alter table public.players            enable row level security;
alter table public.profiles           enable row level security;
alter table public.teams              enable row level security;
alter table public.seasons            enable row level security;
alter table public.matches            enable row level security;
alter table public.match_players      enable row level security;
alter table public.goals              enable row level security;
alter table public.goalkeeper_spells  enable row level security;
alter table public.ratings            enable row level security;
alter table public.awards             enable row level security;
alter table public.polls              enable row level security;
alter table public.poll_candidates    enable row level security;
alter table public.votes              enable row level security;
alter table public.award_winners      enable row level security;
alter table public.announcements      enable row level security;
alter table public.app_settings       enable row level security;
alter table public.audit_log          enable row level security;

-- Nessun accesso per gli utenti anonimi.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Lettura per i membri, scrittura per gli admin (tabelle "normali").
do $$
declare t text;
begin
  foreach t in array array['players', 'teams', 'seasons', 'matches', 'match_players', 'goals',
                           'goalkeeper_spells', 'awards', 'polls', 'poll_candidates',
                           'award_winners', 'announcements', 'app_settings']
  loop
    execute format('create policy "membri leggono" on public.%I for select to authenticated using (public.is_member())', t);
    execute format('create policy "admin inserisce" on public.%I for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy "admin modifica" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy "admin elimina" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;
end;
$$;

-- Pagelle: lettura per i membri, scrittura per admin e pagellisti.
create policy "membri leggono" on public.ratings
  for select to authenticated using (public.is_member());
create policy "pagellista inserisce" on public.ratings
  for insert to authenticated with check (public.can_rate());
create policy "pagellista modifica" on public.ratings
  for update to authenticated using (public.can_rate()) with check (public.can_rate());
create policy "pagellista elimina" on public.ratings
  for delete to authenticated using (public.can_rate());

-- Profili: ognuno vede il proprio, l'admin vede e gestisce tutti.
create policy "leggo il mio profilo" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "modifico il mio profilo" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy "admin elimina profili" on public.profiles
  for delete to authenticated using (public.is_admin());

-- Voti: nessuna policy => nessuno li legge o scrive direttamente.
-- Si passa solo da cast_vote(), poll_status() e poll_results().
revoke all on public.votes from authenticated;

-- Registro modifiche: solo lettura per gli admin; scrive solo il trigger.
create policy "admin legge audit" on public.audit_log
  for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.audit_log from authenticated;

-- Le funzioni interne non devono essere chiamate direttamente dall'app.
revoke execute on function public.handle_new_user() from authenticated, public;
revoke execute on function public.audit_row() from authenticated, public;
revoke execute on function public.enforce_match_consistency() from authenticated, public;

-- Elenco giocatori-collegati per i membri (nome visualizzato, non email):
-- serve per mostrare "chi sei" nella scheda giocatore.
create or replace function public.my_profile()
returns table (id uuid, email text, display_name text, role public.app_role, approved boolean,
               can_vote boolean, can_rate boolean, player_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select id, email, display_name, role, approved, can_vote, can_rate, player_id
  from public.profiles where id = auth.uid();
$$;
