# Administrasi Wali Kelas

Starter aplikasi web React + Supabase. Aplikasi memerlukan proyek Supabase aktif sebelum dapat digunakan. Jangan menganggap aplikasi online/siap produksi sebelum konfigurasi dan pengujian selesai.

## Fitur yang tersedia pada starter
- Login email/kata sandi melalui Supabase Auth (daftar akun dan masuk).
- Pengaturan nama sekolah, jenjang, kelas, wali kelas, semester, tahun pelajaran, warna.
- CRUD data siswa, absensi, catatan perkembangan, pelanggaran/pembinaan, prestasi, nilai, dan jadwal.
- Pencarian pada daftar data, ekspor Excel/PDF untuk modul, laporan riwayat absensi siswa.
- Backup JSON dan pemulihan upsert.
- Dashboard statistik siswa dan ringkasan seluruh catatan absensi.
- Layout responsif.

## Menjalankan lokal
1. Buat proyek di https://supabase.com/dashboard.
2. Di Project Settings → API, salin Project URL dan publishable key (atau anon key).
3. Salin `.env.example` menjadi `.env`, lalu isi:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Buka SQL Editor Supabase dan jalankan seluruh `supabase/schema.sql`.
5. Authentication → Providers, aktifkan Email. Untuk uji awal, atur email confirmation sesuai kebijakan sekolah.
6. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
7. Buka alamat lokal yang ditampilkan Vite.

## Deploy ke Vercel
1. Push folder proyek ke repository Git.
2. Import repository di https://vercel.com/new.
3. Tambahkan Environment Variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. Build command `npm run build`, output `dist`.
5. Deploy. Tambahkan domain produksi di Supabase Authentication → URL Configuration → Site URL dan Redirect URLs.

## Deploy ke Netlify
1. Import repository di https://app.netlify.com/.
2. Build command `npm run build`; publish directory `dist`.
3. Tambahkan dua environment variables Supabase seperti di atas.
4. Deploy. File `netlify.toml` sudah menyediakan fallback SPA.

## Keamanan dan batasan yang wajib ditinjau
- Gunakan hanya publishable/anon key di browser. **JANGAN PERNAH** memasukkan `service_role` key ke frontend, Git, atau file `.env` yang dibundel.
- RLS pada SQL ini membatasi akses ke pengguna terautentikasi, tetapi semua akun terautentikasi dalam satu proyek dapat melihat/mengelola data yang sama. Cocok hanya untuk instalasi satu sekolah dengan akun wali kelas yang dipercaya. Untuk multi-sekolah/multi-kelas, tambahkan profil, `school_id`/`class_id`, dan policy RLS berbasis keanggotaan sebelum produksi.
- Batasi pendaftaran akun (invite-only) sebelum mengisi data siswa. Atur kebijakan kata sandi, MFA bila tersedia, dan daftar pengguna yang berwenang.
- Backup JSON adalah ekspor manual dari browser. Aktifkan backup database terjadwal/PITR sesuai paket Supabase dan kebijakan retensi sekolah. Uji pemulihan secara berkala.
- Foto siswa: kolom `photo_url` tersedia, tetapi upload/storage dan tampilan foto belum diimplementasikan pada starter ini.
- Rekap bulanan/semester, filter rentang tanggal, impor massal, dan cetak laporan naratif lengkap perlu disempurnakan sesuai format sekolah.
- Sebelum produksi, lakukan uji CRUD, hak akses, backup-restore, validasi data, serta review privasi dan persetujuan pengelolaan data anak.

## Status
Ini adalah source project siap dikonfigurasi dan dideploy, **bukan layanan yang sudah di-hosting atau sudah terhubung ke Supabase milik Anda**. Tidak ada kredensial atau data sekolah yang ditanam di dalam paket.


## Import Data Siswa dari Excel

Pada menu **Data Siswa**, pilih **Import Excel**. Unduh template yang disediakan aplikasi, isi data siswa, lalu unggah file `.xlsx` atau `.xls`.

Kolom template: NIS, NISN, Nama Lengkap, Tempat Lahir, Tanggal Lahir, Jenis Kelamin, Alamat, Nama Orang Tua, Telepon Orang Tua.

- Nama lengkap wajib diisi.
- Tanggal lahir dapat diisi dengan format `YYYY-MM-DD` atau `DD/MM/YYYY`.
- Jenis kelamin yang dikenali: `Laki-laki`/`L` dan `Perempuan`/`P`.
- Baris dengan NIS atau NISN yang sudah terdaftar akan dilewati.
- Import hanya menambahkan data baru; tidak menghapus atau memperbarui data yang sudah ada.
- Fitur ini tidak memerlukan perubahan skema database Supabase.


## Fitur Absensi (versi pengembangan)
- Rekap absensi harian, bulanan, dan semester.
- Input absensi harian seluruh siswa dalam satu layar.
- Status Hadir, Sakit, Izin, dan Alpa serta keterangan opsional.
- Jika siswa sudah memiliki catatan absensi pada tanggal yang sama, penyimpanan memperbarui catatan tersebut.
- Ekspor rekap periode ke Excel dan PDF.
- Periode semester mengikuti pengaturan tahun pelajaran: Ganjil Juli–Desember dan Genap Januari–Juni.

## Catatan Perkembangan Otomatis
Menu Catatan Perkembangan menyediakan penyusunan draf per siswa berdasarkan data Supabase yang tersedia:
- Rekap status absensi pada rentang tanggal pilihan.
- Nilai yang tersimpan untuk siswa (tabel nilai saat ini tidak memiliki kolom tanggal, sehingga seluruh entri nilai siswa disertakan).
- Pelanggaran dan pembinaan beserta uraian/tindak lanjut pada rentang tanggal.
- Prestasi pada rentang tanggal.
- Catatan perkembangan sebelumnya pada rentang tanggal.

Draf dapat ditinjau dan diedit wali kelas sebelum disimpan sebagai catatan dengan kategori `Ringkasan Otomatis`. Sistem hanya merangkum data yang tersimpan; draf tidak membuat penilaian karakter atau kesimpulan yang tidak didukung data. Tidak diperlukan perubahan skema Supabase.


## Pembaruan Pelanggaran & Pembinaan
Jalankan `supabase/migration-discipline.sql` di Supabase SQL Editor satu kali. Fitur ini menambahkan kategori, tingkat, status tindak lanjut, dan tanggal tindak lanjut; data pelanggaran lama tetap dipertahankan.


## Fitur Prestasi Siswa
Menu Prestasi menyediakan pencatatan prestasi per siswa, tanggal, kategori akademik/nonakademik, tingkat sekolah hingga internasional, penyelenggara, keterangan, unggah foto dokumentasi, unggah sertifikat PDF/gambar, filter, rekap per siswa, serta ekspor Excel/PDF.

Sebelum deploy, jalankan seluruh isi `supabase/migration-achievements.sql` di Supabase SQL Editor. Migrasi menambah kolom metadata dan membuat bucket Storage privat `achievement-documents` dengan kebijakan akses untuk pengguna terautentikasi. File tidak dibuat menjadi tautan publik; aplikasi membuat signed URL sementara saat menampilkan dokumen. Batas foto 5 MB dan sertifikat 10 MB.

## Rekap Nilai dan Import Excel

Menu Rekap Nilai menyediakan pencatatan nilai manual, edit dan hapus, filter siswa/semester/mata pelajaran, ringkasan jumlah entri, rata-rata, siswa yang memiliki nilai, nilai tertinggi, serta ekspor PDF dan Excel.

Untuk impor, unduh template `template-import-nilai.xlsx` dari menu Rekap Nilai. Kolom template: `NIS`, `Nama Siswa`, `Mata Pelajaran`, `Semester`, `Nilai`, `Keterangan`. Siswa dicocokkan berdasarkan NIS; jika NIS tidak diisi, sistem mencocokkan nama siswa secara persis dan harus unik. Semester harus `Ganjil` atau `Genap`, nilai berupa angka 0–100. Impor menambahkan data baru dan tidak menghapus atau menimpa nilai yang sudah ada.

Fitur ini menggunakan tabel `grades` yang sudah tersedia pada skema aplikasi, sehingga tidak memerlukan migrasi SQL tambahan.


## Jadwal Pelajaran dan Import Excel

Menu Jadwal Pelajaran mendukung tambah, edit, hapus, pencarian, filter hari, ekspor Excel/PDF, template Excel, dan impor `.xlsx`/`.xls`. Kolom template: Hari, Jam Mulai, Jam Selesai, Mata Pelajaran, Guru Pengampu, Ruang. Kolom wajib: Hari (Senin–Sabtu), jam mulai, jam selesai, dan mata pelajaran. Waktu menggunakan format HH:MM. Sistem memeriksa jam selesai, benturan antarbaris impor, dan benturan dengan jadwal yang sudah tersimpan; jadwal yang bentrok dilewati saat impor. Tidak diperlukan perubahan skema Supabase karena memakai tabel `schedules` yang sudah ada.


## Pengembangan menu Pengaturan
Menu Pengaturan sekarang mencakup identitas sekolah (NPSN, alamat, kontak, URL logo), kelas dan tahun ajaran, periode semester, identitas wali kelas, kepala sekolah, lokasi laporan, URL tanda tangan, serta warna aplikasi.

### Upgrade database Supabase
Untuk proyek yang sudah berjalan, buka **Supabase → SQL Editor**, salin seluruh isi `supabase/migration-settings.sql`, lalu klik **Run** satu kali. Jangan jalankan ulang schema.sql pada database aktif. Kolom baru bersifat tambahan dan tidak menghapus data lama.

Logo dan tanda tangan saat ini diisi menggunakan URL gambar publik yang dapat diakses browser; unggah file ke layanan penyimpanan terlebih dahulu bila diperlukan.
