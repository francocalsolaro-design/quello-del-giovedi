-- =====================================================================
-- Test del database: permessi, partite, statistiche, pagelle, stagioni.
-- I dati qui sono FITTIZI e servono solo per i test: non finiscono mai
-- nel database reale.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET on
\pset tuples_only on

create schema tests;
grant usage on schema tests to authenticated;

create function tests.login(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from auth.users where email = p_email), false);
end $$;
grant execute on function tests.login(text) to authenticated;

-- Esegue uno statement e verifica che fallisca con un messaggio che contiene p_pattern.
create function tests.expect_error(p_sql text, p_pattern text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
    set constraints all immediate; -- esegue subito i controlli differiti
    set constraints all deferred;
  exception when others then
    if sqlerrm ilike '%' || p_pattern || '%' then
      return;
    end if;
    raise exception 'Errore inatteso. Atteso "%", ottenuto "%"', p_pattern, sqlerrm;
  end;
  raise exception 'Doveva fallire (atteso "%"): %', p_pattern, p_sql;
end $$;
grant execute on function tests.expect_error(text, text) to authenticated;

create table tests.ids (k text primary key, id uuid);
grant all on tests.ids to authenticated;
create function tests.id(k text) returns uuid language sql stable as $$ select id from tests.ids where tests.ids.k = $1 $$;
grant execute on function tests.id(text) to authenticated;

-- ---------------------------------------------------------------------
-- 1. Registrazione: il primo account è admin, gli altri in attesa
-- ---------------------------------------------------------------------
insert into auth.users (email, raw_user_meta_data) values ('admin@test.local', '{"display_name":"Admin"}');
insert into auth.users (email) values ('mario@test.local'), ('pagellista@test.local'), ('intruso@test.local');

do $$ begin
  assert (select role = 'admin' and approved from public.profiles where email = 'admin@test.local'), 'il primo utente deve essere admin approvato';
  assert (select role = 'member' and not approved from public.profiles where email = 'mario@test.local'), 'i successivi devono essere in attesa';
  assert (select display_name from public.profiles where email = 'admin@test.local') = 'Admin';
end $$;

-- ---------------------------------------------------------------------
-- 2. Utente non approvato: non vede nulla e non può scrivere
-- ---------------------------------------------------------------------
select tests.login('intruso@test.local') \g /dev/null
set role authenticated;
do $$ begin
  assert (select count(*) from public.teams) = 0, 'utente non approvato non deve vedere le squadre';
  assert not public.is_member();
  perform tests.expect_error($q$ insert into public.players (first_name) values ('Hacker') $q$, 'row-level security');
  perform tests.expect_error($q$ update public.profiles set approved = true where id = auth.uid() $q$, 'Solo un amministratore');
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 3. L'admin approva gli utenti e nomina il pagellista
-- ---------------------------------------------------------------------
select tests.login('admin@test.local') \g /dev/null
set role authenticated;
update public.profiles set approved = true where email in ('mario@test.local', 'pagellista@test.local');
update public.profiles set can_rate = true where email = 'pagellista@test.local';
do $$ begin
  assert (select count(*) from public.profiles where approved) = 3;
  -- non si può rimuovere l'ultimo admin
  perform tests.expect_error($q$ update public.profiles set role = 'member' where email = 'admin@test.local' $q$, 'almeno un amministratore');
end $$;
reset role;

-- un membro non può promuoversi
select tests.login('mario@test.local') \g /dev/null
set role authenticated;
do $$ begin
  perform tests.expect_error($q$ update public.profiles set role = 'admin' where id = auth.uid() $q$, 'Solo un amministratore');
  -- ma può cambiare il proprio nome
  update public.profiles set display_name = 'Mario B.' where id = auth.uid();
  assert (select count(*) from public.profiles) = 1, 'un membro vede solo il proprio profilo';
  perform tests.expect_error($q$ insert into public.players (first_name) values ('X') $q$, 'row-level security');
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 4. Anagrafica: 12 giocatori + 1 ospite, stagione
-- ---------------------------------------------------------------------
select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$
declare i int; v uuid;
begin
  for i in 1..12 loop
    insert into public.players (first_name, last_name, preferred_role)
    values ('Giocatore', 'Test ' || lpad(i::text, 2, '0'), case when i in (1, 7) then 'portiere'::public.player_role else 'jolly' end)
    returning id into v;
    insert into tests.ids values ('p' || i, v);
  end loop;
  insert into public.players (first_name, last_name, is_guest) values ('Ospite', 'Occasionale', true) returning id into v;
  insert into tests.ids values ('guest', v);
  insert into public.seasons (name, start_date, end_date) values ('2026', '2026-01-01', '2026-12-31') returning id into v;
  insert into tests.ids values ('s2026', v);
  insert into public.seasons (name, start_date, end_date) values ('2027', '2027-01-01', '2027-12-31') returning id into v;
  insert into tests.ids values ('s2027', v);
end $$;
do $$ begin
  -- stagioni sovrapposte rifiutate
  perform tests.expect_error($q$ insert into public.seasons (name, start_date, end_date) values ('X', '2026-06-01', '2027-02-01') $q$, 'seasons_no_overlap');
  -- doppione anagrafico rifiutato
  perform tests.expect_error($q$ insert into public.players (first_name, last_name) values ('giocatore', 'test 01') $q$, 'players_identity_uq');
end $$;

-- ---------------------------------------------------------------------
-- 5. Partita 1 (2026-12-03): A 3 - 2 B, completa
--    A: p1 (portiere), p2, p3, p4, p5, p6     B: p7 (portiere), p8..p11, guest
--    Gol A: p2 (assist p3), p2, autogol di p8  | Gol B: p9 (assist guest), guest
--    Portieri A: p1 fino al 25' (1 gol subito), poi p4 (1 gol subito)
-- ---------------------------------------------------------------------
reset role;
create function tests.match1_payload(p_id uuid, p_score_a int, p_score_b int) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p_id,
    'played_on', '2026-12-03', 'kickoff_time', '21:00', 'venue', 'Campo test',
    'status', 'completed', 'score_a', p_score_a, 'score_b', p_score_b, 'notes', 'Partita di prova',
    'players', (
      select jsonb_agg(jsonb_build_object('player_id', tests.id(k), 'side', s)) from (values
        ('p1','A'),('p2','A'),('p3','A'),('p4','A'),('p5','A'),('p6','A'),
        ('p7','B'),('p8','B'),('p9','B'),('p10','B'),('p11','B'),('guest','B')) v(k, s)),
    'goals', jsonb_build_array(
      jsonb_build_object('side','A','scorer_id',tests.id('p2'),'assist_id',tests.id('p3')),
      jsonb_build_object('side','A','scorer_id',tests.id('p2')),
      jsonb_build_object('side','A','scorer_id',tests.id('p8'),'is_own_goal',true),
      jsonb_build_object('side','B','scorer_id',tests.id('p9'),'assist_id',tests.id('guest')),
      jsonb_build_object('side','B','scorer_id',tests.id('guest'))),
    'goalkeepers', jsonb_build_array(
      jsonb_build_object('player_id',tests.id('p1'),'side','A','goals_conceded',1,'from_minute',0,'to_minute',25),
      jsonb_build_object('player_id',tests.id('p4'),'side','A','goals_conceded',1,'from_minute',25,'to_minute',50),
      jsonb_build_object('player_id',tests.id('p7'),'side','B','goals_conceded',3)),
    'ratings', jsonb_build_array(
      jsonb_build_object('player_id',tests.id('p2'),'rating',8.5,'comment','Doppietta'),
      jsonb_build_object('player_id',tests.id('p8'),'rating',4),
      jsonb_build_object('player_id',tests.id('guest'),'rating',7))
  )
$$;
grant execute on function tests.match1_payload(uuid, int, int) to authenticated;
set role authenticated;

do $$ begin insert into tests.ids values ('m1', public.save_match(tests.match1_payload(null, 3, 2))); end $$;

do $$
declare s record;
begin
  assert (select status from public.matches where id = tests.id('m1')) = 'completed';
  assert (select match_number from public.matches_view where id = tests.id('m1')) = 1;
  assert (select season_name from public.matches_view where id = tests.id('m1')) = '2026';

  select * into s from public.player_stats() where player_id = tests.id('p2');
  assert s.appearances = 1 and s.goals = 2 and s.assists = 0 and s.goals_per_match = 2, format('p2 %s', s);
  assert s.avg_rating = 8.5 and s.ratings_count = 1;

  select * into s from public.player_stats() where player_id = tests.id('p3');
  assert s.assists = 1 and s.goals = 0 and s.avg_rating is null and s.ratings_count = 0, 'chi non ha voto non entra nella media';

  select * into s from public.player_stats() where player_id = tests.id('p8');
  assert s.own_goals = 1 and s.goals = 0, 'autogol separati dai gol';

  select * into s from public.player_stats() where player_id = tests.id('p1');
  assert s.gk_appearances = 1 and s.gk_goals_conceded = 1 and s.gk_clean_sheets = 0;
  select * into s from public.player_stats() where player_id = tests.id('p4');
  assert s.gk_goals_conceded = 1, 'gol subiti divisi per turno in porta';

  select * into s from public.player_stats() where player_id = tests.id('guest');
  assert s.appearances = 1 and s.goals = 1 and s.assists = 1, 'ospite conteggiato normalmente';

  select * into s from public.player_stats() where player_id = tests.id('p12');
  assert s.appearances = 0 and s.goals_per_match is null, 'chi non gioca non ha presenze';

  select * into s from public.team_stats() where side = 'A';
  assert s.played = 1 and s.wins = 1 and s.goals_for = 3 and s.goals_against = 2 and s.goal_diff = 1;
  select * into s from public.team_stats() where side = 'B';
  assert s.losses = 1;

  assert (select team_result from public.player_match_rows where player_id = tests.id('p9')) = 'S';
end $$;

-- ---------------------------------------------------------------------
-- 6. Controlli di coerenza
-- ---------------------------------------------------------------------
do $$
declare p jsonb;
begin
  -- risultato incoerente con i gol
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', tests.match1_payload(null, 4, 2)), 'non corrisponde ai gol registrati');

  -- giocatore inserito due volte
  p := tests.match1_payload(null, 3, 2);
  p := jsonb_set(p, '{players}', (p -> 'players') || jsonb_build_array(jsonb_build_object('player_id', tests.id('p2'), 'side', 'B')));
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'inserito due volte');

  -- marcatore non presente
  p := tests.match1_payload(null, 3, 2);
  p := jsonb_set(p, '{goals,0,scorer_id}', to_jsonb(tests.id('p12')));
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'goals_scorer_fk');

  -- marcatore nella squadra sbagliata
  p := tests.match1_payload(null, 3, 2);
  p := jsonb_set(p, '{goals,0,scorer_id}', to_jsonb(tests.id('p9')));
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'squadra a cui è assegnato');

  -- gol subiti dal portiere incoerenti
  p := tests.match1_payload(null, 3, 2);
  p := jsonb_set(p, '{goalkeepers,2,goals_conceded}', '1');
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'portieri della squadra B');

  -- voto fuori scala o non a mezzi punti
  p := tests.match1_payload(null, 3, 2);
  p := jsonb_set(p, '{ratings,0,rating}', '6.3');
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'ratings_rating_check');
  p := jsonb_set(p, '{ratings,0,rating}', '11');
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', p), 'ratings_rating_check');

  -- ma la stessa partita incoerente si può salvare come BOZZA
  p := jsonb_set(tests.match1_payload(null, 4, 2), '{status}', '"draft"');
  p := jsonb_set(p, '{played_on}', '"2026-12-10"');
  insert into tests.ids values ('draft', public.save_match(p));
end $$;

do $$ begin
  -- la bozza non conta nelle statistiche e non ha numero
  assert (select match_number from public.matches_view where id = tests.id('draft')) is null;
  assert (select appearances from public.player_stats() where player_id = tests.id('p2')) = 1, 'bozza esclusa dalle statistiche';
  assert (select played from public.team_stats() where side = 'A') = 1;
  -- l'elenco errori della bozza è disponibile
  assert exists (select 1 from public.validate_match(tests.id('draft')) where code = 'score_mismatch');
  -- completare la bozza senza correggerla fallisce
  perform tests.expect_error($q$ update public.matches set status = 'completed' where id = tests.id('draft') $q$, 'non corrisponde');
end $$;

-- ---------------------------------------------------------------------
-- 7. Modifica della partita 1: nessuna duplicazione, statistiche aggiornate
--    p2 passa in squadra B; i suoi gol diventano di p3 (A); risultato 3-2 invariato
-- ---------------------------------------------------------------------
do $$
declare p jsonb;
begin
  p := tests.match1_payload(tests.id('m1'), 3, 2);
  p := jsonb_set(p, '{players,1,side}', '"B"');                   -- p2 in squadra B
  p := jsonb_set(p, '{goals,0}', jsonb_build_object('side','A','scorer_id',tests.id('p3'),'assist_id',tests.id('p5')));
  p := jsonb_set(p, '{goals,1}', jsonb_build_object('side','A','scorer_id',tests.id('p3')));
  perform public.save_match(p);
  -- salvo due volte di fila: non deve duplicare nulla
  perform public.save_match(p);

  assert (select count(*) from public.goals where match_id = tests.id('m1')) = 5, 'gol non duplicati';
  assert (select count(*) from public.match_players where match_id = tests.id('m1')) = 12, 'presenze non duplicate';
  assert (select goals from public.player_stats() where player_id = tests.id('p2')) = 0;
  assert (select goals from public.player_stats() where player_id = tests.id('p3')) = 2;
  assert (select assists from public.player_stats() where player_id = tests.id('p3')) = 0;
  assert (select assists from public.player_stats() where player_id = tests.id('p5')) = 1;
  assert (select side from public.match_players where match_id = tests.id('m1') and player_id = tests.id('p2')) = 'B';
  assert (select count(*) from public.matches where status = 'completed') = 1;
  -- le versioni precedenti sono nel registro modifiche
  assert (select count(*) from public.audit_log where table_name = 'goals' and operation = 'DELETE') >= 5;
end $$;

-- ---------------------------------------------------------------------
-- 8. Seconda partita (stagione 2027) e medie
-- ---------------------------------------------------------------------
do $$ begin
  insert into tests.ids values ('m2', public.save_match(jsonb_build_object(
    'played_on', '2027-01-07', 'status', 'completed', 'score_a', 1, 'score_b', 1,
    'players', jsonb_build_array(
      jsonb_build_object('player_id', tests.id('p2'), 'side', 'A'),
      jsonb_build_object('player_id', tests.id('p3'), 'side', 'A'),
      jsonb_build_object('player_id', tests.id('p8'), 'side', 'B'),
      jsonb_build_object('player_id', tests.id('p9'), 'side', 'B')),
    'goals', jsonb_build_array(
      jsonb_build_object('side','A','scorer_id',tests.id('p2')),
      jsonb_build_object('side','B','scorer_id',null)),
    'ratings', jsonb_build_array(
      jsonb_build_object('player_id', tests.id('p2'), 'rating', 5.5)))));

  -- storico: p2 media (8.5 + 5.5)/2 = 7, miglior 8.5, peggior 5.5
  assert (select avg_rating from public.player_stats() where player_id = tests.id('p2')) = 7.00;
  assert (select best_rating from public.player_stats() where player_id = tests.id('p2')) = 8.5;
  assert (select worst_rating from public.player_stats() where player_id = tests.id('p2')) = 5.5;
  assert (select appearances from public.player_stats() where player_id = tests.id('p2')) = 2;
  assert (select goals_per_match from public.player_stats() where player_id = tests.id('p2')) = 0.50;
  -- stagione 2027
  assert (select avg_rating from public.player_stats(tests.id('s2027')) where player_id = tests.id('p2')) = 5.5;
  assert (select appearances from public.player_stats(tests.id('s2026')) where player_id = tests.id('p2')) = 1;
  assert (select draws from public.team_stats(tests.id('s2027')) where side = 'A') = 1;
  assert (select played from public.team_stats() where side = 'B') = 2;
  assert (select match_number from public.matches_view where id = tests.id('m2')) = 2;
  -- gol non attribuito: avviso, non errore
  assert exists (select 1 from public.validate_match(tests.id('m2')) where code = 'unattributed' and level = 'warning');
end $$;

-- Rinominare una squadra non perde lo storico
update public.teams set name = 'I Leoni' where side = 'A';
do $$ begin
  assert (select name from public.team_stats() where side = 'A') = 'I Leoni';
  assert (select wins from public.team_stats() where side = 'A') = 1;
end $$;

-- Un giocatore con partite non si può cancellare (si disattiva)
do $$ begin
  perform tests.expect_error(format('delete from public.players where id = %L', tests.id('p2')), 'foreign key');
  update public.players set is_active = false where id = tests.id('p2');
end $$;
reset role;

-- ---------------------------------------------------------------------
-- 9. Pagelle: pagellista, chiusura, riapertura
-- ---------------------------------------------------------------------
select tests.login('pagellista@test.local') \g /dev/null
set role authenticated;
do $$ begin
  perform public.save_ratings(tests.id('m1'), jsonb_build_array(
    jsonb_build_object('player_id', tests.id('p2'), 'rating', 7, 'comment', 'Corretto'),
    jsonb_build_object('player_id', tests.id('p3'), 'rating', 9.5),
    jsonb_build_object('player_id', tests.id('p8'), 'rating', null)));
  assert (select count(*) from public.ratings where match_id = tests.id('m1')) = 2, 'voto vuoto = nessun voto';
  assert (select rating from public.ratings where match_id = tests.id('m1') and player_id = tests.id('p3')) = 9.5;
  -- il pagellista non può modificare la partita
  perform tests.expect_error(format('select public.save_match(%L::jsonb)', tests.match1_payload(tests.id('m1'), 3, 2)), 'Solo un amministratore');
  perform public.set_ratings_locked(tests.id('m1'), true);
  perform tests.expect_error(format($q$ select public.save_ratings(%L, '[]'::jsonb) $q$, tests.id('m1')), 'pagelle di questa partita sono chiuse');
  perform tests.expect_error(format('select public.set_ratings_locked(%L, false)', tests.id('m1')), 'Solo un amministratore');
end $$;
reset role;

select tests.login('mario@test.local') \g /dev/null
set role authenticated;
do $$ begin
  perform tests.expect_error(format($q$ select public.save_ratings(%L, '[]'::jsonb) $q$, tests.id('m1')), 'permessi');
  assert (select count(*) from public.ratings) > 0, 'i membri leggono le pagelle';
end $$;
reset role;

select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$ begin
  -- con le pagelle chiuse l'admin può comunque correggere la partita: i voti restano intatti
  perform public.save_match(tests.match1_payload(tests.id('m1'), 3, 2));
  assert (select rating from public.ratings where match_id = tests.id('m1') and player_id = tests.id('p3')) = 9.5;
  perform public.set_ratings_locked(tests.id('m1'), false);
  perform public.save_ratings(tests.id('m1'), '[]'::jsonb);
  assert (select count(*) from public.ratings where match_id = tests.id('m1')) = 0;
end $$;
reset role;

\echo '   ✔ test core superati'
