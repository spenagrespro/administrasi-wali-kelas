-- Jalankan sekali di Supabase > SQL Editor sebelum memakai Pengaturan versi terbaru.
alter table public.class_settings add column if not exists npsn text;
alter table public.class_settings add column if not exists school_address text;
alter table public.class_settings add column if not exists school_phone text;
alter table public.class_settings add column if not exists school_email text;
alter table public.class_settings add column if not exists school_logo_url text;
alter table public.class_settings add column if not exists teacher_nip text;
alter table public.class_settings add column if not exists semester_start date;
alter table public.class_settings add column if not exists semester_end date;
