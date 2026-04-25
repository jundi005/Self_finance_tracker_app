# Design System - Self Finance Tracker

## 1. Design Philosophy
Aplikasi ini mengadopsi gaya **Modern Dark UI** dengan sentuhan **Glassmorphism**. Fokus utamanya adalah memberikan pengalaman pengguna yang bersih, fokus pada data, dan terlihat futuristik namun tetap profesional.

## 2. Palet Warna (Color Palette)
Aplikasi ini menggunakan sistem warna berbasis **Slate** untuk latar belakang dan **Violet** sebagai warna aksen utama.

### Warna Utama (Primary)
- **Primary:** `#8b5cf6` (Violet 500) - Digunakan untuk tombol utama, ikon aktif, dan elemen branding.
- **Primary Dark:** `#7c3aed` (Violet 600) - Digunakan untuk state hover tombol.
- **Primary Light:** `#a78bfa` (Violet 400) - Digunakan untuk gradasi dan teks aksen ringan.

### Latar Belakang & Permukaan
- **Background (Dark):** `#0f172a` (Slate 900) - Warna latar belakang utama aplikasi.
- **Accent (Dark Accent):** `#1e293b` (Slate 800) - Digunakan untuk input dan elemen permukaan sekunder.
- **Card (Dark Card):** `rgba(30, 41, 59, 0.5)` - Komponen kartu dengan transparansi dan efek blur (`backdrop-blur-md`).

### Tipografi (Typography)
- **Light Text:** `#f1f5f9` (Slate 100) - Teks utama dengan kontras tinggi.
- **Medium Text:** `#94a3b8` (Slate 400) - Teks sekunder, label, dan keterangan pembantu.

## 3. Tipografi
- **Font Family:** `Inter`, sans-serif.
- **Headings:** Menggunakan `font-bold` atau `font-extrabold` dengan *tracking-tight* untuk memberikan kesan modern dan kokoh.
- **Body:** Menggunakan `font-medium` untuk teks interaktif dan `font-normal` untuk informasi panjang.

## 4. Komponen UI Inti

### Kartu (Card)
- **Styling:** `bg-dark-card`, `backdrop-blur-md`, `border border-slate-800`, `rounded-2xl`.
- **Interaksi:** Skala mikro (1.02) saat di-hover jika kartu tersebut bersifat interaktif.

### Tombol (Buttons)
- **Rounded:** `rounded-xl`.
- **Primary:** Latar belakang violet solid atau gradasi dengan bayangan ringan dekoratif.
- **Ghost/Outline:** Menggunakan border slate dengan transisi warna saat hover.

### Input & Form
- **Styling:** Latar belakang `dark-accent`, border `slate-700`, focus ring `primary`.
- **Border Radius:** `rounded-xl` untuk konsistensi dengan tombol dan kartu.

## 5. Layout & Navigasi
- **Struktur:** Sidebar statis pada desktop yang berubah menjadi Bottom Navigation atau Mobile Sidebar pada layar kecil.
- **Spacing:** Menggunakan sistem spacing Tailwind (Cth: `p-6`, `space-y-6`) dengan penekanan pada padding yang lega untuk meningkatkan keterbacaan data.

## 6. Animasi & Transisi
Menggunakan **Framer Motion** untuk memberikan kesan aplikasi yang "hidup":
- **Page Transitions:** Fade-in dan slide-up ringan saat berpindah halaman.
- **Modal/Dropdown:** Muncul dengan efek *scale* dan *opacity* untuk kehalusan visual.
- **Feedback:** Mikro-interaksi pada klik tombol dan hover kartu.

## 7. Ikonografi
- **Style:** Menggunakan ikon tipe *Outline* dengan stroke dasar `2px`.
- **Warna:** Konsisten menggunakan warna `primary` untuk ikon kunci dan `medium-text` untuk ikon navigasi non-aktif.

---
*Dokumentasi Desain ini merefleksikan identitas visual "Zenith Finance" per April 2026.*
