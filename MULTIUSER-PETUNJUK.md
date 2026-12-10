# Panduan aktivasi Multiuser Administrasi Wali Kelas

## Isi perubahan
- Akun `spenagrespro@gmail.com` dipromosikan menjadi **Admin Sekolah** tanpa mengubah password.
- Admin dapat membuat akun Wali Kelas, memilih kelas lama yang belum memiliki wali kelas, atau membuat kelas baru dari panel admin.
- Wali Kelas hanya dapat membaca/mengubah data kelas yang ditugaskan kepadanya.
- Data lama tetap dipertahankan dan dipetakan ke kelas lama (misalnya 9G).
- Pembatasan akses diterapkan di Supabase Row Level Security (RLS), bukan hanya tampilan aplikasi.

## Urutan pemasangan — jangan dibalik

### 1. Pastikan backup tersedia
Simpan file backup JSON yang sudah diunduh di komputer Anda. Jangan menghapus proyek Supabase lama.

### 2. Jalankan migrasi database
1. Buka Supabase Dashboard proyek aplikasi.
2. Pilih **SQL Editor** → **New query**.
3. Buka file `supabase/multiuser-migration.sql` dari ZIP ini.
4. Salin seluruh isinya ke SQL Editor.
5. Sebelum menekan Run, pastikan email Admin pada bagian komentar SQL adalah `spenagrespro@gmail.com`.
6. Klik **Run** satu kali. Jangan menjalankan ulang kecuali sudah diperiksa bersama.

Migrasi menambah tabel dan kolom, menghubungkan data lama ke kelas yang sudah ada, mewajibkan setiap baris memiliki class_id, memastikan catatan siswa cocok dengan kelas siswa, dan mengganti seluruh policy lama pada tabel aplikasi. Migrasi tidak menghapus baris data siswa/absensi/nilai. Jalankan hanya setelah backup tersedia dan pastikan proyek Supabase yang dipilih benar.

### 3. Deploy fungsi pembuatan akun wali kelas
Fungsi ini menggunakan `SUPABASE_SERVICE_ROLE_KEY` hanya di sisi server Supabase; jangan pernah memasukkan service role key ke file `.env` Vite atau Vercel.

Dari komputer yang sudah terpasang Supabase CLI dan sudah login:

```bash
supabase link --project-ref PROJECT_REF_ANDA
supabase functions deploy admin-create-teacher
```

Variabel `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` disediakan sebagai environment standar untuk Supabase Edge Functions. Jangan menyalin service role key ke browser.

### 4. Deploy aplikasi web
1. Ganti kode aplikasi lama dengan isi folder proyek `administrasi-wali-kelas` dari ZIP.
2. Pertahankan nilai `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` yang sama seperti proyek lama.
3. Jalankan `npm install` lalu `npm run build`.
4. Deploy ke Vercel seperti biasanya.

## Penggunaan pertama
1. Login memakai akun Admin lama `spenagrespro@gmail.com` dan password lama.
2. Admin akan masuk ke panel **Manajemen Kelas & Wali Kelas**.
3. Pada formulir Admin, pilih kelas lama `9G` pada daftar **Pilih kelas yang sudah ada**. Pastikan tahun pelajaran yang tampil `2026/2027`. Sistem akan menugaskan wali kelas ke kelas 9G yang sudah ada, bukan membuat kelas duplikat. Jika kelas tidak muncul pada daftar, jangan membuat 9G baru; berhenti dan minta pemeriksaan.
4. Buat akun berikutnya untuk kelas lain, misalnya 9A, 9B, dan seterusnya.
5. Bagikan email dan password awal kepada wali kelas. Minta mereka mengganti password setelah login melalui fitur reset password Supabase atau pengaturan akun yang disediakan sekolah.

## Catatan penting
- Admin saat ini diarahkan ke panel manajemen kelas/akun. Pengelolaan data harian dilakukan melalui akun Wali Kelas yang sudah ditugaskan.
- Pastikan kelas dan tahun pelajaran yang dimasukkan sama persis ketika ingin menautkan wali kelas ke kelas lama.
- Jika SQL Editor menampilkan error, berhenti dan kirim tangkapan layar error tersebut. Jangan lanjut deploy fungsi sebelum migrasi berhasil.
- Uji dengan dua akun: Admin dan Wali Kelas. Pastikan akun wali kelas tidak dapat melihat data kelas lain.
- ZIP ini tidak berisi file `.env` maupun secret Supabase.
