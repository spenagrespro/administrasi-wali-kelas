-- Jalankan sekali di Supabase SQL Editor sebelum deploy fitur Prestasi.
-- Menambah metadata dan membuat bucket privat untuk foto/sertifikat.
alter table public.achievements add column if not exists organizer text;
alter table public.achievements add column if not exists description text;
alter table public.achievements add column if not exists photo_path text;
alter table public.achievements add column if not exists certificate_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('achievement-documents', 'achievement-documents', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists "Authenticated users read achievement documents" on storage.objects;
create policy "Authenticated users read achievement documents" on storage.objects for select to authenticated using (bucket_id = 'achievement-documents');
drop policy if exists "Authenticated users upload achievement documents" on storage.objects;
create policy "Authenticated users upload achievement documents" on storage.objects for insert to authenticated with check (bucket_id = 'achievement-documents');
drop policy if exists "Authenticated users update achievement documents" on storage.objects;
create policy "Authenticated users update achievement documents" on storage.objects for update to authenticated using (bucket_id = 'achievement-documents') with check (bucket_id = 'achievement-documents');
drop policy if exists "Authenticated users delete achievement documents" on storage.objects;
create policy "Authenticated users delete achievement documents" on storage.objects for delete to authenticated using (bucket_id = 'achievement-documents');
