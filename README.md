# Kashari

Catatan keuangan pribadi dan bisnis, budget, hutang piutang, rutinitas, serta bot Telegram.

React, TypeScript, Vite, Tailwind, Supabase. Cara memasang ada di [PANDUAN-SETUP.md](PANDUAN-SETUP.md).

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan di komputer |
| `npm test` | Menguji logika nominal, tanggal, dan pesan bot |
| `npm run build` | Memeriksa tipe lalu membuat versi siap pasang |

- `src/pages` halaman, `src/ui` komponen dan formulir, `src/state` data, `src/lib` fungsi umum
- `supabase/1_pasang.sql` seluruh struktur database, aturan akses, dan fungsi saldo
- `supabase/2_perbarui.sql` menambah pengingat tugas, notifikasi HP, dan budget otomatis ke database yang sudah terpasang.
- `supabase/siap-tempel/` versi satu berkas dari `supabase/functions/`. Setelah mengubah fungsi, buat ulang dengan `npm run fungsi`.
- `supabase/4_widget_dan_pembersih.sql` menambah sambungan widget HP dan pembersih riwayat jadwal, sesudah `2_perbarui.sql`.
- `android/` aplikasi Android dan empat widgetnya. Dibangun dan diuji otomatis di GitHub saat cabang `android` didorong; hasil yang belum ditandatangani masuk ke cabang `hasil-apk`. Kunci tanda tangan tidak pernah disimpan di repo.
- `supabase/1c_matikan_sistem_lama.sql` hanya untuk database lama yang masih punya pemicu saldo versi sebelumnya, sekaligus menguji semua fungsi. `0c_lihat_sistem_lama.sql` menampilkan sisa kode lama itu
- `supabase/functions` bot Telegram, pengingat dan email langganan, hapus akun, dan hapus pengguna oleh super admin
- `supabase/8_admin_paket_widget.sql` tim admin, paket, ringkasan pendapatan, dan rutinitas berjumlah di widget
- `supabase/9_titipan.sql` titipan: uang orang lain yang dipegang pengguna
- `supabase/10_produktivitas_laporan.sql` blok waktu, sesi fokus, ide dari widget, dan data laporan
- `supabase/email` template email akun untuk Supabase

Aturan penting: saldo hanya berubah lewat fungsi database (`save_transaction`, `move_balance`, `pay_debt`, dan lainnya). Jangan mengubah kolom `balance` langsung dari aplikasi.
