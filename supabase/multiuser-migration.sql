-- MIGRASI MULTIUSER ADMIN SEKOLAH + WALI KELAS
-- Jalankan SATU KALI di Supabase SQL Editor setelah backup JSON berhasil diunduh.
-- Migrasi mempertahankan seluruh baris data yang sudah ada dan menempatkannya ke kelas lama (default 9G).
begin;
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'wali_kelas' check (role in ('admin','wali_kelas')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  level text,
  school_year text not null default '2026/2027',
  teacher_user_id uuid references auth.users(id) on delete set null,
  teacher_name text,
  created_at timestamptz not null default now()
);

-- Buat kelas awal berdasarkan pengaturan lama, tanpa menghapus data.
insert into public.classes(class_name, level, school_year, teacher_name)
select coalesce(class_name,'9G'), coalesce(level,'SMP'), coalesce(school_year,'2026/2027'), teacher_name
from public.class_settings where not exists (select 1 from public.classes) order by created_at nulls first limit 1;
insert into public.classes(class_name, level, school_year)
select '9G','SMP','2026/2027' where not exists (select 1 from public.classes);

alter table public.class_settings add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.students add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.attendance add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.student_notes add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.discipline add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.achievements add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.grades add column if not exists class_id uuid references public.classes(id) on delete restrict;
alter table public.schedules add column if not exists class_id uuid references public.classes(id) on delete restrict;

-- Kaitkan seluruh data lama ke kelas pertama. Nilai class_id yang sudah ada tidak ditimpa.
update public.class_settings set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.students set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.attendance a set class_id=s.class_id from public.students s where a.student_id=s.id and a.class_id is null;
update public.student_notes a set class_id=s.class_id from public.students s where a.student_id=s.id and a.class_id is null;
update public.discipline a set class_id=s.class_id from public.students s where a.student_id=s.id and a.class_id is null;
update public.achievements a set class_id=s.class_id from public.students s where a.student_id=s.id and a.class_id is null;
update public.grades a set class_id=s.class_id from public.students s where a.student_id=s.id and a.class_id is null;
-- Jika ada catatan lama tanpa student_id atau relasi siswa tidak cocok, tetap tempatkan
-- pada kelas legacy 9G sesuai konfirmasi pemilik data; tidak ada baris yang dibiarkan tanpa kelas.
update public.attendance set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.student_notes set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.discipline set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.achievements set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.grades set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;
update public.schedules set class_id=(select id from public.classes order by created_at nulls first limit 1) where class_id is null;

-- Semua baris operasional wajib memiliki kelas setelah pemetaan data lama.
alter table public.class_settings alter column class_id set not null;
alter table public.students alter column class_id set not null;
alter table public.attendance alter column class_id set not null;
alter table public.student_notes alter column class_id set not null;
alter table public.discipline alter column class_id set not null;
alter table public.achievements alter column class_id set not null;
alter table public.grades alter column class_id set not null;
alter table public.schedules alter column class_id set not null;

-- Pastikan catatan yang menyebut siswa hanya dapat dikaitkan ke kelas siswa tersebut.
-- Trigger ini juga melindungi penulisan langsung melalui API, bukan hanya formulir aplikasi.
create or replace function public.enforce_student_class_match()
returns trigger
language plpgsql
set search_path = public
as $$
declare student_class uuid;
begin
  if new.student_id is not null then
    select s.class_id into student_class
    from public.students s
    where s.id = new.student_id;

    if not found then
      raise exception 'Siswa tidak ditemukan atau tidak dapat diakses.';
    end if;

    if student_class is distinct from new.class_id then
      raise exception 'Kelas catatan harus sama dengan kelas siswa.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists attendance_student_class_guard on public.attendance;
create trigger attendance_student_class_guard before insert or update of student_id, class_id on public.attendance
for each row execute function public.enforce_student_class_match();
drop trigger if exists notes_student_class_guard on public.student_notes;
create trigger notes_student_class_guard before insert or update of student_id, class_id on public.student_notes
for each row execute function public.enforce_student_class_match();
drop trigger if exists discipline_student_class_guard on public.discipline;
create trigger discipline_student_class_guard before insert or update of student_id, class_id on public.discipline
for each row execute function public.enforce_student_class_match();
drop trigger if exists achievements_student_class_guard on public.achievements;
create trigger achievements_student_class_guard before insert or update of student_id, class_id on public.achievements
for each row execute function public.enforce_student_class_match();
drop trigger if exists grades_student_class_guard on public.grades;
create trigger grades_student_class_guard before insert or update of student_id, class_id on public.grades
for each row execute function public.enforce_student_class_match();

-- Jadikan akun pemilik aplikasi yang sudah ada sebagai Admin. Email ini dapat diubah sebelum menjalankan SQL.
insert into public.profiles(user_id,email,full_name,role,is_active)
select id,email,coalesce(raw_user_meta_data->>'full_name','Admin Sekolah'),'admin',true
from auth.users where lower(email)=lower('spenagrespro@gmail.com')
on conflict (user_id) do update set role='admin', is_active=true, email=excluded.email;

create or replace function public.is_school_admin()
returns boolean language sql stable security definer set search_path=public,auth
as $$ select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin' and p.is_active=true) $$;

create or replace function public.my_class_ids()
returns setof uuid language sql stable security definer set search_path=public,auth
as $$ select c.id from public.classes c join public.profiles p on p.user_id=c.teacher_user_id where p.user_id=auth.uid() and p.role='wali_kelas' and p.is_active=true $$;

-- RLS berbasis peran dan kelas. Admin seluruh kelas; wali kelas hanya kelas yang ditugaskan.
do $$ declare t text; pol record; begin
 foreach t in array array['class_settings','students','attendance','student_notes','discipline','achievements','grades','schedules'] loop
  execute format('alter table public.%I enable row level security',t);
  -- Hapus seluruh policy lama agar tidak ada aturan permisif yang tertinggal.
  for pol in select policyname from pg_policies where schemaname='public' and tablename=t loop
   execute format('drop policy %I on public.%I',pol.policyname,t);
  end loop;
  execute format('create policy "multiuser access %s" on public.%I for all to authenticated using (public.is_school_admin() or class_id in (select public.my_class_ids())) with check (public.is_school_admin() or class_id in (select public.my_class_ids()))',t,t);
 end loop;
end $$;

alter table public.profiles enable row level security;
do $$ declare pol record; begin for pol in select policyname from pg_policies where schemaname='public' and tablename='profiles' loop execute format('drop policy %I on public.profiles',pol.policyname); end loop; end $$;
drop policy if exists "profile self or admin read" on public.profiles;
drop policy if exists "profile admin manage" on public.profiles;
create policy "profile self or admin read" on public.profiles for select to authenticated using (user_id=auth.uid() or public.is_school_admin());
create policy "profile admin manage" on public.profiles for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

alter table public.classes enable row level security;
do $$ declare pol record; begin for pol in select policyname from pg_policies where schemaname='public' and tablename='classes' loop execute format('drop policy %I on public.classes',pol.policyname); end loop; end $$;
drop policy if exists "classes visible by role" on public.classes;
drop policy if exists "classes admin manage" on public.classes;
create policy "classes visible by role" on public.classes for select to authenticated using (public.is_school_admin() or id in (select public.my_class_ids()));
create policy "classes admin manage" on public.classes for all to authenticated using (public.is_school_admin()) with check (public.is_school_admin());

create unique index if not exists classes_one_class_per_teacher_uidx on public.classes(teacher_user_id) where teacher_user_id is not null;
create index if not exists classes_teacher_user_idx on public.classes(teacher_user_id);
create index if not exists students_class_id_idx on public.students(class_id);
create index if not exists attendance_class_id_idx on public.attendance(class_id);
create index if not exists student_notes_class_id_idx on public.student_notes(class_id);
create index if not exists discipline_class_id_idx on public.discipline(class_id);
create index if not exists achievements_class_id_idx on public.achievements(class_id);
create index if not exists grades_class_id_idx on public.grades(class_id);
create index if not exists schedules_class_id_idx on public.schedules(class_id);

-- Verifikasi setelah migrasi:
-- select p.email,p.role,c.class_name,c.school_year from profiles p left join classes c on c.teacher_user_id=p.user_id;
-- select class_name, count(*) from students s join classes c on c.id=s.class_id group by class_name;

-- File foto/sertifikat prestasi: folder pertama pada path adalah UUID siswa.
-- Akses file mengikuti kelas pemilik siswa; admin dapat mengakses semua kelas.
drop policy if exists "Authenticated users read achievement documents" on storage.objects;
drop policy if exists "Authenticated users upload achievement documents" on storage.objects;
drop policy if exists "Authenticated users update achievement documents" on storage.objects;
drop policy if exists "Authenticated users delete achievement documents" on storage.objects;
drop policy if exists "Multiuser read achievement documents" on storage.objects;
drop policy if exists "Multiuser upload achievement documents" on storage.objects;
drop policy if exists "Multiuser update achievement documents" on storage.objects;
drop policy if exists "Multiuser delete achievement documents" on storage.objects;
create policy "Multiuser read achievement documents" on storage.objects for select to authenticated
using (bucket_id='achievement-documents' and (public.is_school_admin() or exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1] and s.class_id in (select public.my_class_ids())
)));
create policy "Multiuser upload achievement documents" on storage.objects for insert to authenticated
with check (bucket_id='achievement-documents' and (public.is_school_admin() or exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1] and s.class_id in (select public.my_class_ids())
)));
create policy "Multiuser update achievement documents" on storage.objects for update to authenticated
using (bucket_id='achievement-documents' and (public.is_school_admin() or exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1] and s.class_id in (select public.my_class_ids())
))) with check (bucket_id='achievement-documents' and (public.is_school_admin() or exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1] and s.class_id in (select public.my_class_ids())
)));
create policy "Multiuser delete achievement documents" on storage.objects for delete to authenticated
using (bucket_id='achievement-documents' and (public.is_school_admin() or exists (
  select 1 from public.students s where s.id::text=(storage.foldername(name))[1] and s.class_id in (select public.my_class_ids())
)));

commit;
