# Penyesuaian panel Admin dan hak akses

## Isi perubahan
- Panel Admin ditambah menu Data Siswa seluruh kelas (tambah, ubah, hapus, dan pilih kelas).
- Panel Admin ditambah pemantauan data operasional seluruh kelas dalam mode baca-saja.
- Menu Kelas & Akun Wali Kelas memuat penugasan akun ke kelas dan pembuatan akun melalui Edge Function yang sudah ada.
- Wali Kelas tetap menggunakan panel operasional yang sudah ada.
- Disediakan SQL `supabase/penyesuaian-hak-akses-admin-wali.sql` untuk mengganti policy tabel agar Admin hanya membaca data operasional dan Wali Kelas mengelola kelas sendiri.

## Sangat penting sebelum menerapkan
1. Buat backup terbaru dari Supabase.
2. Jangan jalankan SQL ini sebelum ditinjau/diuji pada salinan proyek atau setelah memastikan nama policy dan struktur tabel sesuai database aktif.
3. SQL ini tidak menghapus baris data, tetapi mengganti policy RLS pada `students`, `class_settings`, `attendance`, `student_notes`, `discipline`, `achievements`, `grades`, `schedules`, serta policy file `achievement-documents`.
4. Jalankan SQL di Supabase SQL Editor hanya setelah backup dan persetujuan. Pastikan akun Admin masih dapat membaca tabel `profiles`, `classes`, dan `students`.
5. Perubahan penugasan akun melalui dropdown memerlukan policy Admin UPDATE pada `classes` yang sudah ada dari migrasi multiuser.
6. Jika memindahkan wali kelas yang sudah ditugaskan ke kelas lain, lepaskan penugasan lamanya terlebih dahulu karena indeks unik hanya mengizinkan satu kelas per akun.

## Pengujian
- JSX `src/App.jsx` telah lolos pemeriksaan parser.
- Build Vite belum dapat diverifikasi di lingkungan Linux ini karena paket native Rollup/esbuild pada `node_modules` berasal dari platform Windows dan pemasangan ulang dependensi mengalami timeout.
- Jalankan `npm install` lalu `npm run build` pada Windows di folder proyek sebelum commit/push.
- Setelah deploy dan SQL diterapkan, uji akun Admin dan dua akun Wali Kelas pada kelas berbeda. Pastikan Admin tidak dapat INSERT/UPDATE/DELETE tabel operasional, Wali Kelas tidak dapat membaca kelas lain, dan setiap akun hanya dapat mengelola siswanya sendiri.
