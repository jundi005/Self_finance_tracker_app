# Self Finance Tracker - Dokumentasi Layanan

## 1. Pendahuluan
Self Finance Tracker adalah aplikasi manajemen keuangan dan produktivitas pribadi yang dirancang untuk membantu pengguna mengelola uang, bisnis, utang, dan tugas harian dalam satu platform yang terintegrasi.

## 2. Arsitektur & Teknologi
- **Frontend:** React (Vite), TypeScript, Tailwind CSS.
- **Backend & Database:** Supabase (PostgreSQL, Authentication).
- **Animasi:** Framer Motion (untuk transisi antar halaman dan modal).
- **Ikon:** Lucide-react (komponen kustom).
- **Data Visualisasi:** Recharts (untuk grafik di halaman Bisnis dan Laporan).

## 3. Fitur Utama
- **Multi-Account Management:** Kelola berbagai rekening (Cash, Tabungan, E-Wallet, dll).
- **Finance Tracking:** Catatan otomatis untuk pemasukan dan pengeluaran.
- **Business Tracker:** Kelola profit dari berbagai bisnis secara terpisah.
- **Debt & Credit Tracking:** Pengelolaan utang dan piutang yang terintegrasi dengan saldo rekening.
- **Productivity Tools:** To-do list dengan pengingat dan Checklist harian dengan sistem streak.
- **Security:** Penguncian aplikasi dengan PIN 6 digit dan Biometrik (Sidik Jari/Wajah).
- **Notifications:** Notifikasi sistem (Browser) dan integrasi Telegram Bot untuk pengingat tugas dan checklist.
- **Telegram Integration:** Simpan ide, tugas, dan agenda langsung lewat chat Telegram (Two-Way Sync).

## 4. Detail Halaman

### A. Landing Page & Auth
- **Landing Page:** Informasi singkat tentang aplikasi dan tombol Login.
- **Login/Register:** Autentikasi menggunakan email dan password melalui Supabase.
- **Admin Approval:** Pengguna baru (selain admin utama) harus disetujui oleh admin sebelum bisa mengakses Dashboard.

### B. Dashboard
Halaman utama yang menampilkan ringkasan data:
- **Total Saldo:** Gabungan dari semua rekening aktif.
- **Ringkasan Keuangan:** Grafik atau angka pengeluaran/pemasukan terakhir.
- **Quick Actions:** Tombol cepat untuk menambah data.
- **Daily Checklist Progress:** Status checklist harian pengguna.

### C. Finance Tracker (Keuangan Pribadi)
- **Tambah Transaksi:** Melalui modal (Plus (+) di pojok kanan atas).
- **Riwayat Transaksi:** Menampilkan 50 data per halaman dengan navigasi (Next/Prev).
- **Opsi Transaksi:** Klik pada item riwayat untuk memunculkan opsi Edit atau Hapus.
- **Kategori & Rekening:** Setiap transaksi terikat pada kategori dan rekening tertentu.

### D. Business Tracker (Bisnis)
- **Chart Profit:** Grafik batang profit per bisnis (Filter: 1 Bulan, 1 Tahun).
- **Manage Business:** Tambah atau edit nama bisnis yang dikelola.
- **Record Transactions:** Catat pemasukan/pengeluaran khusus operasional bisnis.
- **History:** Riwayat transaksi per bisnis yang rapi dengan pagination.

### E. Debt (Utang Piutang)
- **Hutang (Payable):** Mencatat uang yang harus dibayar. Menambah saldo rekening saat dicatat.
- **Piutang (Receivable):** Mencatat uang yang akan diterima. Mengurangi saldo rekening saat dicatat.
- **Integrasi Keuangan:** Setiap pencatatan utang/piutang otomatis mencatat data di Finance Tracker dengan kategori "Debt".
- **Pembayaran:** Fitur untuk membayar sebagian atau melunasi utang/piutang.

### F. Wallet (Rekening)
- **Daftar Rekening:** Menampilkan semua rekening yang dimiliki beserta saldonya.
- **Tambah/Edit/Hapus:** Pengelolaan rekening (Hapus hanya bisa jika saldo 0).
- **Transfer Antar Rekening:** Fitur untuk memindahkan saldo dari satu rekening ke rekening lain.

### G. Productivity
- **To-Do List:** Buat tugas dengan tenggat waktu dan pengingat.
- **Daily Checklist:** Daftar tugas rutin harian.
- **Streak System:** Memberikan poin dan menjaga semangat dengan visualisasi api (streak) jika checklist selesai setiap hari.

### H. Reports (Laporan)
- **Visualisasi Data:** Grafik lingkaran (Pie Chart) untuk pengeluaran per kategori.
- **Tabulasi:** Data mendalam tentang aliran kas bulanan.

### I. Settings (Pengaturan)
- **Profil:** Lihat informasi akun.
- **PIN Security:** Aktifkan/Ganti PIN aplikasi dan Sidik Jari.
- **Notification Settings:** Atur waktu pengingat harian, jenis suara notifikasi, dan integrasi Telegram Bot Token & Chat ID.

## 5. Alur Pengguna (User Flow)

### 1. Registrasi & Akses
1. Pengguna mendaftar melalui halaman Auth.
2. Pengguna menunggu persetujuan Admin (jika bukan admin utama).
3. Setelah disetujui, pengguna masuk ke Dashboard.

### 2. Pengaturan Keamanan (Opsional)
1. Pengguna menuju Settings.
2. Mengaktifkan PIN 6 digit.
3. Aplikasi akan meminta PIN setiap kali dibuka kembali.

### 3. Manajemen Keuangan Harian
1. Pengguna menambah Rekening di halaman Wallet.
2. Pengguna mencatat transaksi harian di Finance Tracker.
3. Setiap transaksi akan memperbarui saldo di Rekening yang dipilih.

### 4. Siklus Bisnis
1. Pengguna mendaftarkan nama bisnis di Business Tracker.
2. Mencatat transaksi bisnis.
3. Melihat performa profit lewat grafik yang disediakan.

### 5. Produktivitas
1. Pengguna mengatur Daily Checklist di pagi hari.
2. Menambah To-Do List untuk tugas spesifik.
3. Mendapatkan notifikasi pengingat 5 menit sebelum waktu jatuh tempo.

## 6. Integrasi Khusus
- **Telegram Bot Integration:** 
  - **Reminders:** Semua notifikasi aplikasi (reminders, streak alerts, budget alerts) akan dikirim ke akun Telegram pengguna.
  - **Remote Input:** Pengguna dapat mengirim pesan ke bot dengan format `ide: isi ide`, `todo: isi tugas`, atau `agenda: isi agenda` untuk menyimpan data langsung ke database aplikasi tanpa membuka website.
- **Debt to Finance:** Menghubungkan secara otomatis data utang piutang ke catatan keuangan agar cash flow tetap akurat tanpa input ganda.
- **Wallet to Finance:** Aliran saldo di Wallet sangat bergantung pada input dari Finance, Business, dan Debt Tracker.

---
*Dokumentasi ini dibuat secara otomatis pada April 2026 berdasarkan struktur aplikasi terkini.*
