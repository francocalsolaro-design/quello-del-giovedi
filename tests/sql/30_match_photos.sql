-- Test delle foto delle partite (dati fittizi, solo per test).
\set ON_ERROR_STOP 1
\set QUIET on
\pset tuples_only on

-- L'admin aggiunge e cambia la foto di una partita
select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$ begin
  insert into public.match_photos (match_id, path) values (tests.id('m1'), tests.id('m1') || '/1.jpg');
  -- una sola foto per partita
  perform tests.expect_error(format('insert into public.match_photos (match_id, path) values (%L, %L)', tests.id('m1'), 'x/2.jpg'), 'match_photos_pkey');
  update public.match_photos set path = tests.id('m1') || '/2.jpg' where match_id = tests.id('m1');
  assert (select created_by from public.match_photos where match_id = tests.id('m1')) = auth.uid();
  assert (select count(*) from public.audit_log where table_name = 'match_photos') = 2, 'modifiche nel registro';
end $$;
reset role;

-- Un membro vede la foto ma non può cambiarla né eliminarla
select tests.login('mario@test.local') \g /dev/null
set role authenticated;
do $$ begin
  assert (select count(*) from public.match_photos) = 1;
  perform tests.expect_error(format('insert into public.match_photos (match_id, path) values (%L, %L)', tests.id('m2'), 'x/1.jpg'), 'row-level security');
  update public.match_photos set path = 'rubata.jpg';
  delete from public.match_photos;
  assert (select path from public.match_photos where match_id = tests.id('m1')) like '%/2.jpg', 'nessuna modifica da un membro';
end $$;
reset role;

-- Un utente non approvato non vede nulla
select tests.login('intruso@test.local') \g /dev/null
set role authenticated;
do $$ begin
  assert (select count(*) from public.match_photos) = 0;
end $$;
reset role;

-- Eliminando la partita sparisce anche il riferimento alla foto
select tests.login('admin@test.local') \g /dev/null
set role authenticated;
do $$ begin
  delete from public.matches where id = tests.id('m1');
  assert (select count(*) from public.match_photos) = 0;
end $$;
reset role;

\echo '   ✔ test foto partite superati'
