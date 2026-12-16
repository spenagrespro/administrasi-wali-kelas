# Perbaikan tampilan Pelanggaran & Pembinaan untuk Admin

Perubahan ini hanya mengubah tabel pemantauan Admin (mode baca-saja). Untuk menu Pelanggaran & Pembinaan, tabel sekarang menampilkan:
- Tanggal
- Kelas
- Nama siswa
- Jenis
- Kategori
- Tingkat
- Uraian pelanggaran
- Tindak lanjut / pembinaan
- Status

Tidak ada perubahan skema database dan tidak ada SQL yang perlu dijalankan.

## Cara uji
1. Salin `.env` dari proyek sebelumnya ke folder proyek ini.
2. Jalankan `npm install` lalu `npm run build`.
3. Jalankan `npm run dev` dan login sebagai Admin.
4. Buka Pemantauan Administrasi > Pelanggaran & Pembinaan.
5. Pastikan kolom detail terlihat. Jika kolom masih `—`, periksa data Wali Kelas pada record terkait; bisa jadi kolom tersebut memang belum diisi.

Perubahan ini tidak mengubah data siswa maupun riwayat administrasi.
