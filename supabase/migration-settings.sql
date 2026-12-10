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
