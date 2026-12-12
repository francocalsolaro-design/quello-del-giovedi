-- =====================================================================
-- QUELLI DEL GIOVEDÌ — Migrazione 4: foto dei giocatori (Supabase Storage)
-- Bucket privato: le foto sono visibili solo ai membri approvati,
-- tramite link firmati a scadenza generati dall'app.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "membri vedono le foto"
  on storage.objects for select to authenticated
  using (bucket_id = 'player-photos' and public.is_member());

create policy "admin carica foto"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and public.is_admin());

create policy "admin aggiorna foto"
  on storage.objects for update to authenticated
  using (bucket_id = 'player-photos' and public.is_admin());

create policy "admin elimina foto"
  on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and public.is_admin());
