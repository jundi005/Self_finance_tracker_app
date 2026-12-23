# Panduan setup Self Finance Tracker

Kodenya sudah selesai. Panduan ini berisi langkah yang hanya bisa Anda lakukan, karena butuh akun Supabase, Vercel, GitHub, dan Telegram Anda.

Urutannya: **A. coba dulu di proyek percobaan**, lalu **B. pindahkan ke versi asli**. Versi asli tidak berubah sampai Anda masuk ke bagian B.

Jangan kirim token bot, kunci `service_role`, atau kata sandi database ke siapa pun, termasuk lewat chat.

---

## A. Coba di proyek percobaan

### A1. Siapkan database
1. Di supabase.com, buat proyek baru, misalnya `keuangan-uji`.
2. Buka **SQL Editor**, tempel seluruh isi `supabase/1_pasang.sql`, lalu tekan **Run**.
3. Hasil terakhir harus menunjukkan `selisih = 0` dan `tanpa_rls = 0`.

### A2. Jalankan aplikasinya
Butuh Node.js 22 atau lebih baru.
1. Salin `.env.example` menjadi `.env`. Isi alamat proyek dan kunci **anon** dari pengaturan API proyek percobaan.
2. Di folder proyek, jalankan:
   ```
   npm install
   npm run dev
   ```
3. Buka alamat yang muncul, daftar dengan email Anda, lalu coba catat, ubah, dan hapus transaksi.

Email bawaan Supabase hanya terkirim ke anggota tim proyek. Untuk percobaan, pakai email akun Supabase Anda.

### A3. Jadikan akun Anda admin
Buka `supabase/2_jadikan_admin.sql`, ganti `GANTI_DENGAN_EMAIL_ANDA`, lalu jalankan di SQL Editor. Muat ulang aplikasi. Menu Admin muncul.

Bila semua terasa benar, lanjut ke bagian B. Bot bisa dicoba di sini juga dengan langkah B6, memakai bot percobaan terpisah.

---

## B. Pindahkan ke versi asli

Kerjakan B1 sampai B5 dalam satu waktu, saat pengguna sedang sepi. Jangan biarkan aplikasi lama dipakai lama setelah B2, karena cara lamanya mengubah saldo bisa membuat selisih.

### B1. Periksa dan cadangkan
Di SQL Editor proyek **asli**:
1. Jalankan `0_cek_sebelum_pasang.sql` satu per satu. Catat jumlah datanya.
2. Jalankan `0b_cadangkan.sql`. Semua tabel disalin ke tempat terpisah bernama `cadangan`.

### B2. Pasang database
1. Jalankan `1_pasang.sql`. Data lama tidak dihapus. Bila ada langkah yang gagal, semuanya batal dan tidak ada yang berubah.
2. Periksa `selisih = 0` dan `tanpa_rls = 0`, lalu cocokkan jumlah transaksi dengan catatan B1.
3. Jalankan `2_jadikan_admin.sql` dengan email Anda. Di daftar hasilnya, pastikan tidak ada admin yang tidak Anda kenal.

Bila muncul pesan "Pemasangan dihentikan", salin pesannya dan kirim ke saya. Tidak ada yang berubah.

### B3. Atur email dan alamat di Supabase (Authentication)
1. **URL Configuration**
   - Site URL: `https://self-finance-tracker-two.vercel.app`
   - Redirect URLs: `https://self-finance-tracker-two.vercel.app/**`
2. **SMTP Settings: wajib sebelum dijual.** Tanpa SMTP sendiri, email konfirmasi hanya terkirim ke anggota tim proyek, jadi pelanggan tidak bisa mendaftar. Pakai layanan seperti Brevo atau Resend, lalu isi host, port, username, dan password dari mereka. Matikan pelacakan tautan di layanan itu.
3. **Email Templates**: ganti ke bahasa Indonesia.
   - Confirm signup, judul `Konfirmasi email Anda`:
     ```html
     <p>Tekan tautan ini untuk mengaktifkan akun Self Finance Tracker Anda:</p>
     <p><a href="{{ .ConfirmationURL }}">Aktifkan akun</a></p>
     ```
   - Reset password, judul `Buat kata sandi baru`:
     ```html
     <p>Tekan tautan ini untuk membuat kata sandi baru:</p>
     <p><a href="{{ .ConfirmationURL }}">Buat kata sandi baru</a></p>
     <p>Abaikan email ini bila Anda tidak memintanya.</p>
     ```
4. Atur panjang kata sandi minimal menjadi 8.

### B4. Isi pengaturan Vercel
Di proyek Vercel, buka **Settings > Environment Variables**, isi untuk Production:
- `VITE_SUPABASE_URL`: alamat proyek asli
- `VITE_SUPABASE_ANON_KEY`: kunci anon proyek asli

Pastikan Framework Preset `Vite`, Build Command `npm run build`, dan Output Directory `dist`.

### B5. Ganti isi repo
1. Di folder repo di komputer Anda, buat cabang baru: `git switch -c versi-baru`.
2. Hapus semua isi folder **kecuali folder `.git`**, lalu salin isi zip ini ke sana. Pastikan berkas berawalan titik seperti `.gitignore` ikut tersalin.
3. Simpan dan kirim:
   ```
   git add -A
   git commit -m "Versi baru"
   git push -u origin versi-baru
   ```
4. Gabungkan cabang itu ke cabang utama di GitHub. Vercel memasang versi baru otomatis.
5. Ubah repo menjadi **private** (GitHub: Settings > General > Danger Zone), karena aplikasi ini akan dijual.

Buka situsnya dan masuk dengan akun Anda. Cocokkan saldo tiap rekening. Bila masih muncul tampilan lama, tutup semua tab lalu buka lagi.

### B6. Bot Telegram
1. Di Telegram, buka **@BotFather**, kirim `/newbot`, lalu ikuti petunjuknya. Simpan tokennya.
2. Buat dua kata rahasia panjang dan acak. Pakai huruf dan angka saja, masing-masing sekitar 40 karakter.
3. Di Supabase, buka **Edge Functions > Secrets**, isi:
   - `TELEGRAM_BOT_TOKEN`: token dari BotFather
   - `TELEGRAM_WEBHOOK_SECRET`: kata rahasia pertama
   - `CRON_SECRET`: kata rahasia kedua
4. Di folder proyek, pasang ketiga fungsi server. Ganti `KODE_PROYEK` dengan kode di alamat dashboard Supabase Anda:
   ```
   npx supabase login
   npx supabase functions deploy --use-api --project-ref KODE_PROYEK
   ```
   Bila versi CLI menolak `--project-ref`, jalankan `npx supabase link` lebih dulu, lalu ulangi tanpa bagian itu.
   **Langkah 4 ini juga dibutuhkan untuk tombol Hapus akun, walau bot belum dipakai.**
5. Hubungkan Telegram ke server. Buka alamat ini di browser setelah mengganti tiga bagian berhuruf besar:
   ```
   https://api.telegram.org/botTOKEN_BOT/setWebhook?url=https://KODE_PROYEK.supabase.co/functions/v1/telegram-webhook&secret_token=RAHASIA_PERTAMA&allowed_updates=["message"]
   ```
   Hasilnya harus `"ok":true`. Hapus alamat itu dari riwayat browser, karena berisi token.
6. Di aplikasi, buka **Admin > Pembayaran**, isi username bot, lalu simpan.
7. Buka menu **Telegram**, hubungkan akun Anda, dan kirim `makan siang 25rb`. Pastikan saldonya berkurang.

Bot milik tiap pengguna di versi lama tidak dipakai lagi. Pengguna lama perlu menghubungkan ulang satu kali.

### B7. Pengingat otomatis
1. Buka `3_jadwal_pengingat.sql`, ganti `KODE_PROYEK` dan `KUNCI_CRON` (sama dengan `CRON_SECRET`), lalu jalankan.
2. Bila di hasilnya ada jadwal lama yang memanggil `cron-schedule-reminder`, hentikan dengan perintah di bagian bawah berkas itu. Hapus juga fungsi `cron-schedule-reminder` di menu Edge Functions.
3. Uji: buat rutinitas dengan jam 10 menit dari sekarang. Pengingat datang paling lambat 5 menit setelah jamnya.

### B8. Isi data penjualan
Di **Admin > Pembayaran**, isi bank, nomor rekening, dan atas nama. Selama nomor rekening kosong, pelanggan hanya melihat tombol WhatsApp.

---

## C. Periksa sebelum mengundang pelanggan
- [ ] Daftar dengan email yang **bukan** anggota tim Supabase. Email konfirmasi masuk.
- [ ] Lupa kata sandi berjalan sampai selesai.
- [ ] Buka di iPhone: masuk, catat transaksi, dan tambahkan ke layar utama.
- [ ] Ganti foto profil.
- [ ] Hapus akun percobaan, lalu pastikan tidak bisa masuk lagi.
- [ ] Perpanjang akun percobaan 1 bulan dari Admin, lalu batalkan.
- [ ] Baca halaman `/privasi` dan `/ketentuan`. Isinya draf dari saya dan belum diperiksa ahli hukum. Ubah di `src/pages/landing.tsx`.

## D. Setelah berjalan stabil, sekitar dua pekan
1. Jalankan `9_rapikan_setelah_stabil.sql`. Isinya menghapus token bot pengguna yang dulu tersimpan sebagai teks biasa.
2. Hapus salinan cadangan, karena di dalamnya masih ada token itu: `drop schema cadangan cascade;`

## Bila ada masalah
- **Tampilan salah:** di Vercel, buka Deployments, pilih versi lama, lalu Instant Rollback. Pakai ini hanya sebentar, karena aplikasi lama bisa membuat selisih saldo.
- **Saldo terasa salah:** jalankan `select * from wallet_check where difference <> 0;`. Hasil kosong berarti saldo cocok dengan riwayatnya.
- **Bot diam:** buka `https://api.telegram.org/botTOKEN_BOT/getWebhookInfo`, lalu lihat `last_error_message`.
- **Data hilang atau berubah:** jangan hapus apa pun. Salinannya ada di skema `cadangan`.
