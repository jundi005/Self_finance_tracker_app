# Panduan setup Kashari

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
   - Site URL: `https://kashari.web.id`
   - Redirect URLs: `https://kashari.web.id/**` dan `https://self-finance-tracker-two.vercel.app/**` (alamat lama, masih dipakai APK 1.2)
2. **SMTP Settings: wajib sebelum dijual.** Tanpa SMTP sendiri, email konfirmasi hanya terkirim ke anggota tim proyek, jadi pelanggan tidak bisa mendaftar. Pakai layanan seperti Brevo atau Resend, lalu isi host, port, username, dan password dari mereka. Matikan pelacakan tautan di layanan itu.
3. **Email Templates**: ganti ke bahasa Indonesia.
   - Confirm signup, judul `Konfirmasi email Anda`:
     ```html
     <p>Tekan tautan ini untuk mengaktifkan akun Kashari Anda:</p>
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

### B6. Database dan fungsi server
1. Di Supabase, buka **SQL Editor**, jalankan seluruh isi `2_perbarui.sql`. Hasil yang benar: 25 baris LOLOS.
2. Buka **Edge Functions**. Pasang tiga fungsi dari folder `supabase/siap-tempel/`, satu per satu:
   - Bila fungsinya belum ada: **Deploy a new function > Via Editor**, beri nama persis `pengingat`, `telegram-webhook`, atau `hapus-akun`.
   - Bila sudah ada (misalnya `telegram-webhook` versi lama): buka fungsinya, pilih tab **Code**.
   - Hapus isi `index.ts`, tempel isi berkas yang namanya sama, lalu **Deploy**.
   - Di pengaturan fungsi itu, matikan **Verify JWT**, lalu simpan. Pengamannya ada di dalam fungsi.
3. Tunggu 5 menit. Kunci notifikasi dibuat otomatis saat jadwal pertama berjalan.
4. Di aplikasi, buka **Profil dan keamanan > Pengingat**, nyalakan **Notifikasi di perangkat ini**, lalu tekan **Kirim contoh**.

Yang terbiasa dengan terminal bisa memakai `npx supabase functions deploy --use-api --project-ref nktuilefqcwkuixesfup`.

### B6b. Pembaruan 24 Desember 2026

1. SQL Editor: jalankan seluruh isi `supabase/5_pembaruan.sql`. Hasil yang benar: baris 1 sampai 13 LOLOS. Pemasangan baru lewat `1_pasang.sql` sudah memuat isi ini.
2. Edge Functions: tempel ulang isi `telegram-webhook`, `pengingat`, dan `hapus-akun` dari folder `supabase/siap-tempel/`, lalu Deploy.
3. Menu Admin, Pengaturan pembayaran: isi rekening bank. Tombol **Kirim bukti transfer** baru muncul di halaman pelanggan setelah nomor rekening terisi.

### B6c. Pembaruan 25 Desember 2026

1. SQL Editor: jalankan seluruh isi `supabase/6_pembaruan.sql`. Semua baris hasilnya harus LOLOS. Pemasangan baru lewat `1_pasang.sql` sudah memuat isi ini.
2. Edge Functions: tempel ulang isi `telegram-webhook` dari folder `supabase/siap-tempel/`, lalu Deploy.

### B6d. Harga promo

SQL Editor: jalankan seluruh isi `supabase/7_harga_promo.sql`. Harga dan tanggal promo berikutnya diatur dari **Admin > Pengaturan pembayaran**.

### B6e. Super admin, paket, dan email langganan (27 Desember 2026)

1. SQL Editor: jalankan seluruh isi `supabase/8_admin_paket_widget.sql`. Semua baris hasilnya harus LOLOS. Admin yang sudah ada menjadi Super admin.
2. Edge Functions: tempel ulang isi `pengingat` dari folder `supabase/siap-tempel/`, lalu Deploy.
3. Edge Functions: buat fungsi baru bernama persis `hapus-pengguna` dari `supabase/siap-tempel/hapus-pengguna.ts`, matikan **Verify JWT**, lalu Deploy. Dipakai tombol **Hapus akun** di halaman admin.
4. Email: verifikasi domain di Resend, lalu di **Edge Functions > Secrets** tambahkan `RESEND_API_KEY`. Pengirimnya `Kashari <halo@kashari.web.id>`; bila ingin berbeda, tambahkan `EMAIL_PENGIRIM`.
5. Template email akun ada di `supabase/email/`. Petunjuknya di `Baca dulu.txt`.

Tim diatur dari **Admin > Tim**, paket dan promo dari **Admin > Paket**, dan rekening tujuan dari **Admin > Paket > Tujuan transfer**.

### B6f. Titipan (28 Desember 2026)

1. SQL Editor: jalankan seluruh isi `supabase/9_titipan.sql`, sesudah berkas 8. Baris 1 sampai 8 harus LOLOS dan baris 21 harus 0 rekening.
2. Edge Functions: tempel ulang isi `telegram-webhook` dari folder `supabase/siap-tempel/`, lalu Deploy. Tanpa ini, perintah `saldo` di bot masih ikut menghitung titipan.

### B6g. Blok waktu, fokus, ide, dan laporan baru (31 Desember 2026)

1. SQL Editor: jalankan seluruh isi `supabase/10_produktivitas_laporan.sql`, sesudah berkas 9. Baris 1 sampai 8 harus LOLOS dan baris 20 harus 0 rekening.
2. Edge Functions tidak perlu diubah.
3. Widget Tulis ide butuh APK 1.5. Pasang di atas versi lama.

### B7. Bot Telegram (boleh menyusul)
1. Di Telegram, buka **@BotFather**, kirim `/newbot`, lalu ikuti petunjuknya.
2. Di Supabase, buka **Edge Functions > Secrets**, tambahkan `TELEGRAM_BOT_TOKEN` berisi token dari BotFather. Jangan kirim token itu ke siapa pun.
3. Tunggu 5 menit. Bot tersambung sendiri dan username-nya terisi di Admin > Paket > Tujuan transfer.
4. Di aplikasi, buka menu **Telegram**, hubungkan akun Anda, dan kirim `makan siang 25rb`.
5. Bila hasil `2_perbarui.sql` menyebut "masih ada jadwal versi lama", hentikan dengan perintah di bagian bawah `3_jadwal_pengingat.sql`, lalu hapus fungsi `cron-schedule-reminder`.

Bot milik tiap pengguna di versi lama tidak dipakai lagi. Pengguna lama perlu menghubungkan ulang satu kali.

### B7b. Aplikasi Android dan widget
1. Di SQL Editor, jalankan `4_widget_dan_pembersih.sql`. Hasil yang benar: 6 baris LOLOS.
2. Kirim berkas APK ke HP, buka, lalu izinkan pemasangan dari sumber itu.
3. Tekan lama layar utama, pilih **Widget > Kashari**, letakkan, lalu tekan **Hubungkan akun**.
4. Alamat website tertanam di APK. Bila domain berubah, ganti `situs` di `android/app/build.gradle` dan buat APK baru dengan kunci tanda tangan yang sama.

Merilis versi Android berikutnya: naikkan `versionCode`, `versionName`, dan angka `apk=` di `android/app/build.gradle` serta `AndroidManifest.xml`, ganti `public/unduh/Kashari.apk`, lalu naikkan `APK` di `src/lib/tanya.ts`. Pengguna versi lama melihat pemberitahuan di Beranda.

Bila alamat website berganti, ubah di `src/lib/tanya.ts`, `scripts/depan.mjs`, `index.html`, `public/robots.txt`, `public/sitemap.xml`, `android/app/build.gradle`, dan `URL_APP` di `supabase/functions/pengingat/index.ts`.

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
- [ ] Baca halaman `/privasi` dan `/ketentuan`. Isinya draf dari saya dan belum diperiksa ahli hukum. Ubah di `src/pages/legal.tsx`.

## D. Setelah berjalan stabil, sekitar dua pekan
1. Jalankan `9_rapikan_setelah_stabil.sql`. Isinya menghapus token bot pengguna yang dulu tersimpan sebagai teks biasa.
2. Hapus salinan cadangan, karena di dalamnya masih ada token itu: `drop schema cadangan cascade;`

## Bila ada masalah
- **Tampilan salah:** di Vercel, buka Deployments, pilih versi lama, lalu Instant Rollback. Pakai ini hanya sebentar, karena aplikasi lama bisa membuat selisih saldo.
- **Saldo terasa salah:** jalankan `select * from wallet_check where difference <> 0;`. Hasil kosong berarti saldo cocok dengan riwayatnya.
- **Bot diam:** buka `https://api.telegram.org/botTOKEN_BOT/getWebhookInfo`, lalu lihat `last_error_message`.
- **Data hilang atau berubah:** jangan hapus apa pun. Salinannya ada di skema `cadangan`.
- **Pengingat tidak datang:** di Edge Functions > pengingat > Logs, lihat pesan galat terakhir.
