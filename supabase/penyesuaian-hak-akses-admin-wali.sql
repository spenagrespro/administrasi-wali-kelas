-- PENYESUAIAN HAK AKSES ADMIN SEKOLAH DAN WALI KELAS
-- Jalankan hanya setelah backup dan pemeriksaan data. Tidak menghapus atau memindahkan baris data.
-- Admin: kelola siswa/kelas/akun; baca data operasional.
-- Wali Kelas: kelola siswa dan data operasional pada kelas yang ditugaskan.
begin;

-- Hapus policy multiuser lama pada tabel yang hak aksesnya diubah.
do $$ declare t text; pol record; begin
  foreach t in array array['students','class_settings','attendance','student_notes','discipline','achievements','grades','schedules'] loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Data siswa: Admin seluruh kelas; Wali Kelas hanya kelasnya sendiri.
create policy "students admin all" on public.students for all to authenticated
using (public.is_school_admin()) with check (public.is_school_admin());
create policy "students wali own class" on public.students for all to authenticated
using (class_id in (select public.my_class_ids()))
with check (class_id in (select public.my_class_ids()));

-- Pengaturan kelas: Admin hanya membaca; Wali Kelas boleh mengelola pengaturan kelasnya.
create policy "class settings admin read" on public.class_settings for select to authenticated
using (public.is_school_admin());
create policy "class settings wali manage own" on public.class_settings for all to authenticated
using (class_id in (select public.my_class_ids()))
with check (class_id in (select public.my_class_ids()));

-- Data operasional: Admin SELECT saja. Wali Kelas dapat CRUD kelasnya.
do $$ declare t text; begin
  foreach t in array array['attendance','student_notes','discipline','achievements','grades','schedules'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_school_admin())', 'admin read '||t, t);
    execute format('create policy %I on public.%I for select to authenticated using (class_id in (select public.my_class_ids()))', 'wali read '||t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (class_id in (select public.my_class_ids()))', 'wali insert '||t, t);
    execute format('create policy %I on public.%I for update to authenticated using (class_id in (select public.my_class_ids())) with check (class_id in (select public.my_class_ids()))', 'wali update '||t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (class_id in (select public.my_class_ids()))', 'wali delete '||t, t);
  end loop;
end $$;

-- Beri hak SQL dasar untuk role authenticated (RLS tetap menjadi pembatas baris).
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.class_settings to authenticated;
grant select, insert, update, delete on public.attendance, public.student_notes, public.discipline,
  public.achievements, public.grades, public.schedules to authenticated;

-- File prestasi: Admin hanya dapat membaca; Wali Kelas dapat mengelola file milik siswa kelasnya.
drop policy if exists "Multiuser read achievement documents" on storage.objects;
drop policy if exists "Multiuser upload achievement documents" on storage.objects;
drop policy if exists "Multiuser update achievement documents" on storage.objects;
drop policy if exists "Multiuser delete achievement documents" on storage.objects;
create policy "Achievement documents admin and wali read" on storage.objects for select to authenticated
using (bucket_id='achievement-documents' and (
  public.is_school_admin() or exists (
    select 1 from public.students s
    where s.id::text=(storage.foldername(name))[1]
      and s.class_id in (select public.my_class_ids())
  )
));
create policy "Achievement documents wali upload" on storage.objects for insert to authenticated
with check (bucket_id='achievement-documents' and exists (
  select 1 from public.students s
  where s.id::text=(storage.foldername(name))[1]
    and s.class_id in (select public.my_class_ids())
));
create policy "Achievement documents wali update" on storage.objects for update to authenticated
using (bucket_id='achievement-documents' and exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1]
    and s.class_id in (select public.my_class_ids())
)) with check (bucket_id='achievement-documents' and exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1]
    and s.class_id in (select public.my_class_ids())
));
create policy "Achievement documents wali delete" on storage.objects for delete to authenticated
using (bucket_id='achievement-documents' and exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1]
    and s.class_id in (select public.my_class_ids())
));

commit;
