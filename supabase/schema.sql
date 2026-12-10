-- Jalankan seluruh SQL ini di Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.class_settings (
 id uuid primary key default gen_random_uuid(), school_name text not null default 'Nama Sekolah',
 level text default 'SMA', class_name text default 'X-A', teacher_name text,
 semester text default 'Ganjil', school_year text default '2026/2027', accent text default '#173b32',
 created_at timestamptz default now()
);
create table if not exists public.students (
 id uuid primary key default gen_random_uuid(), nis text, nisn text, name text not null,
 birth_place text, birth_date date, gender text check(gender in ('Laki-laki','Perempuan')),
 address text, parent_name text, parent_phone text, photo_url text, created_at timestamptz default now()
);
create table if not exists public.attendance (
 id uuid primary key default gen_random_uuid(), student_id uuid references public.students(id) on delete cascade,
 attendance_date date not null, status text not null check(status in ('Hadir','Sakit','Izin','Alpa')),
 note text, created_at timestamptz default now()
);
create table if not exists public.student_notes (
 id uuid primary key default gen_random_uuid(), student_id uuid references public.students(id) on delete cascade,
 note_date date, category text, note text, created_at timestamptz default now()
);
create table if not exists public.discipline (
 id uuid primary key default gen_random_uuid(), student_id uuid references public.students(id) on delete cascade,
 event_date date, type text, description text, action_taken text, created_at timestamptz default now()
);
create table if not exists public.achievements (
 id uuid primary key default gen_random_uuid(), student_id uuid references public.students(id) on delete cascade,
 event_date date, achievement text, level text, category text, created_at timestamptz default now()
);
create table if not exists public.grades (
 id uuid primary key default gen_random_uuid(), student_id uuid references public.students(id) on delete cascade,
 subject text not null, semester text, score numeric(5,2), notes text, created_at timestamptz default now()
);
create table if not exists public.schedules (
 id uuid primary key default gen_random_uuid(), day text, start_time time, end_time time,
 subject text, teacher text, room text, created_at timestamptz default now()
);
-- Aplikasi single-tenant: semua akun yang berhasil login pada proyek ini dapat mengelola data.
-- Untuk sekolah dengan banyak wali kelas, gunakan tabel profiles/tenant_id dan kebijakan berbasis sekolah.
do $$ declare t text; begin
 foreach t in array array['class_settings','students','attendance','student_notes','discipline','achievements','grades','schedules'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists "authenticated users manage %s" on public.%I',t,t);
  execute format('create policy "authenticated users manage %s" on public.%I for all to authenticated using (true) with check (true)',t,t);
 end loop;
end $$;
create index if not exists attendance_date_idx on public.attendance(attendance_date);
create index if not exists attendance_student_idx on public.attendance(student_id);
create index if not exists grades_student_idx on public.grades(student_id);

-- Kolom tambahan untuk menu Pengaturan.
-- Jalankan sekali di Supabase SQL Editor untuk memperluas menu Pengaturan.
alter table public.class_settings add column if not exists npsn text;
alter table public.class_settings add column if not exists school_address text;
alter table public.class_settings add column if not exists school_phone text;
alter table public.class_settings add column if not exists school_email text;
alter table public.class_settings add column if not exists logo_url text;
alter table public.class_settings add column if not exists teacher_nip text;
alter table public.class_settings add column if not exists semester_start date;
alter table public.class_settings add column if not exists semester_end date;
alter table public.class_settings add column if not exists principal_name text;
alter table public.class_settings add column if not exists principal_nip text;
alter table public.class_settings add column if not exists report_city text default 'Gresik';
alter table public.class_settings add column if not exists signature_url text;
