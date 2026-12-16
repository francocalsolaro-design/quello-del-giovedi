-- Permessi espliciti per l'API dati di Supabase.
--
-- Dal 2026 i nuovi progetti Supabase non concedono più in automatico ai ruoli
-- "authenticated" e "anon" l'accesso alle tabelle create nello schema public:
-- senza queste righe l'app riceve "permission denied" e mostra un errore.
-- Chi può leggere o scrivere cosa resta deciso dalle regole RLS
-- (20261212000300_security.sql): qui si apre solo la porta dell'API agli
-- utenti con accesso, mai agli anonimi.
--
-- Lo script si può eseguire più volte senza effetti collaterali.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

-- Restano chiusi, come in 20261212000300_security.sql:
-- i voti si leggono e scrivono solo tramite le funzioni dedicate;
revoke all on public.votes from authenticated;
-- il registro modifiche lo scrive solo il trigger;
revoke insert, update, delete on public.audit_log from authenticated;
-- le funzioni interne non si chiamano dall'app;
revoke execute on function public.handle_new_user() from authenticated, public;
revoke execute on function public.audit_row() from authenticated, public;
revoke execute on function public.enforce_match_consistency() from authenticated, public;
-- e gli utenti anonimi non hanno accesso a nulla.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
