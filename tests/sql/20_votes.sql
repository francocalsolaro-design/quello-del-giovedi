-- Test delle votazioni anonime (dati fittizi, solo per test).
\set ON_ERROR_STOP 1
\set QUIET on
\pset tuples_only on

select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$
declare v uuid;
begin
  insert into public.polls (award_id, season_id, title, closes_at, created_by)
  values ((select id from public.awards where code = 'pallone_oro'), tests.id('s2026'), 'Pallone d''Oro 2026', now() + interval '7 days', auth.uid())
  returning id into v;
  insert into tests.ids values ('poll', v);
  insert into public.poll_candidates (poll_id, player_id)
  values (v, tests.id('p2')), (v, tests.id('p3')), (v, tests.id('guest'));
  perform public.cast_vote(v, tests.id('p3'));
  perform tests.expect_error(format('select public.cast_vote(%L, %L)', v, tests.id('p2')), 'già votato');
  perform tests.expect_error(format('select public.cast_vote(%L, %L)', v, tests.id('p12')), 'Candidato non valido');
  -- risultati nascosti finché è aperta, anche per l'admin
  perform tests.expect_error(format('select * from public.poll_results(%L)', v), 'alla chiusura');
  -- nessuno legge i singoli voti, nemmeno l'admin
  perform tests.expect_error('select * from public.votes', 'permission denied');
  assert (select has_voted and votes_cast = 1 and is_open from public.poll_status(v));
end $$;
reset role;

select tests.login('mario@test.local') \g /dev/null
set role authenticated;
do $$ begin
  assert (select not has_voted from public.poll_status(tests.id('poll')));
  perform public.cast_vote(tests.id('poll'), tests.id('p3'));
  perform tests.expect_error(format('select public.close_poll(%L)', tests.id('poll')), 'Solo un amministratore');
end $$;
reset role;

select tests.login('pagellista@test.local') \g /dev/null
set role authenticated;
do $$ begin
  perform public.cast_vote(tests.id('poll'), tests.id('guest'));
end $$;
reset role;

-- utente non approvato o senza diritto di voto
select tests.login('intruso@test.local') \g /dev/null
set role authenticated;
do $$ begin
  perform tests.expect_error(format('select public.cast_vote(%L, %L)', tests.id('poll'), tests.id('p3')), 'Non sei abilitato');
  perform tests.expect_error(format('select * from public.poll_results(%L)', tests.id('poll')), 'non autorizzato');
end $$;
reset role;

select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$
declare r record;
begin
  perform public.close_poll(tests.id('poll'));
  assert (select not is_open from public.poll_status(tests.id('poll')));
  perform tests.expect_error(format('select public.cast_vote(%L, %L)', tests.id('poll'), tests.id('p3')), 'non è aperta');
  select * into r from public.poll_results(tests.id('poll')) limit 1;
  assert r.player_id = tests.id('p3') and r.votes = 2, 'p3 vince con 2 voti';
  assert (select sum(votes) from public.poll_results(tests.id('poll'))) = 3;
  -- proclamazione e storico premi
  insert into public.award_winners (award_id, season_id, player_id, poll_id)
  values ((select id from public.awards where code = 'pallone_oro'), tests.id('s2026'), tests.id('p3'), tests.id('poll'));
  assert (select count(*) from public.award_winners) = 1;
  -- eliminare una votazione elimina i voti ma conserva il premio proclamato
  delete from public.polls where id = tests.id('poll');
  assert (select count(*) from public.award_winners where poll_id is null) = 1;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.votes) = 0, 'voti eliminati con la votazione';
end $$;
set role authenticated;
do $$ begin
  null;
end $$;
reset role;

\echo '   ✔ test votazioni superati'
