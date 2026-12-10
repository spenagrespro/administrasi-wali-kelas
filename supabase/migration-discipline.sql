-- Jalankan di Supabase SQL Editor satu kali sebelum memakai fitur Pelanggaran & Pembinaan.
alter table public.discipline add column if not exists category text;
alter table public.discipline add column if not exists severity text default 'Ringan';
alter table public.discipline add column if not exists status text default 'Belum ditindaklanjuti';
alter table public.discipline add column if not exists follow_up_date date;
update public.discipline set severity='Ringan' where severity is null;
update public.discipline set status='Belum ditindaklanjuti' where status is null;
