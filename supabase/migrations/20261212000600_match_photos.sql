-- =====================================================================
-- QUELLI DEL GIOVEDÌ — Migrazione 6: foto delle partite
-- ---------------------------------------------------------------------
-- Una foto per partita (es. la foto di gruppo a fine partita).
-- Il file sta nel bucket privato "match-photos"; qui si tiene solo il
-- percorso. Vedono le foto i membri approvati, le gestisce l'admin.
-- Lo script si può eseguire più volte senza effetti collaterali.
-- =====================================================================

create table if not exists public.match_photos (
  match_id    uuid primary key references public.matches (id) on delete cascade,
  path        text not null check (length(path) <= 300),
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

alter table public.match_photos enable row level security;

drop policy if exists "membri leggono" on public.match_photos;
drop policy if exists "admin inserisce" on public.match_photos;
drop policy if exists "admin modifica" on public.match_photos;
drop policy if exists "admin elimina" on public.match_photos;
create policy "membri leggono" on public.match_photos
  for select to authenticated using (public.is_member());
create policy "admin inserisce" on public.match_photos
  for insert to authenticated with check (public.is_admin());
create policy "admin modifica" on public.match_photos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin elimina" on public.match_photos
  for delete to authenticated using (public.is_admin());

-- Permessi espliciti per l'API dati (i nuovi progetti Supabase non li danno più
-- in automatico). Chi può fare cosa lo decidono le regole qui sopra.
revoke all on public.match_photos from anon;
grant select, insert, update, delete on public.match_photos to authenticated;
grant all on public.match_photos to service_role;

-- Registro modifiche
drop trigger if exists match_photos_audit on public.match_photos;
create trigger match_photos_audit after insert or update or delete on public.match_photos
  for each row execute function public.audit_row();

-- Bucket privato per i file (fino a 5 MB; l'app li riduce prima dell'invio)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('match-photos', 'match-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "membri vedono le foto partite" on storage.objects;
drop policy if exists "admin carica foto partite" on storage.objects;
drop policy if exists "admin aggiorna foto partite" on storage.objects;
drop policy if exists "admin elimina foto partite" on storage.objects;
create policy "membri vedono le foto partite"
  on storage.objects for select to authenticated
  using (bucket_id = 'match-photos' and public.is_member());
create policy "admin carica foto partite"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'match-photos' and public.is_admin());
create policy "admin aggiorna foto partite"
  on storage.objects for update to authenticated
  using (bucket_id = 'match-photos' and public.is_admin());
create policy "admin elimina foto partite"
  on storage.objects for delete to authenticated
  using (bucket_id = 'match-photos' and public.is_admin());
