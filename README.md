# Self Finance Tracker

Catatan keuangan pribadi dan bisnis, budget, hutang piutang, rutinitas, serta bot Telegram.

React, TypeScript, Vite, Tailwind, Supabase. Cara memasang ada di [PANDUAN-SETUP.md](PANDUAN-SETUP.md).

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan di komputer |
| `npm test` | Menguji logika nominal, tanggal, dan pesan bot |
| `npm run build` | Memeriksa tipe lalu membuat versi siap pasang |

- `src/pages` halaman, `src/ui` komponen dan formulir, `src/state` data, `src/lib` fungsi umum
- `supabase/1_pasang.sql` seluruh struktur database, aturan akses, dan fungsi saldo
- `supabase/1b_perbaiki_pencatatan.sql` hanya untuk database yang dipasang sebelum 23 Desember 2026 malam, sekaligus menguji semua fungsi
- `supabase/functions` bot Telegram, pengingat, dan hapus akun

Aturan penting: saldo hanya berubah lewat fungsi database (`save_transaction`, `move_balance`, `pay_debt`, dan lainnya). Jangan mengubah kolom `balance` langsung dari aplikasi.
