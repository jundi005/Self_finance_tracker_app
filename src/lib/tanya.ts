import { hargaOf } from './harga.ts';
import { dateText } from './dates.ts';
import { hargaKini, paketDari, sebutHarga } from './paket.ts';
import type { AppSettings } from '../types.ts';
import { trialText } from './format.ts';

export const SITUS = 'https://kashari.web.id';
/** Versi aplikasi Android terbaru yang bisa diunduh. Naikkan bersama versionCode di android/app/build.gradle. */
export const APK = { kode: 6, nama: '1.5', berkas: '/unduh/Kashari.apk' };

// Aplikasi Android membuka alamat dengan ?apk=versi. Dicatat saat halaman pertama dimuat, sebelum alamatnya berganti.
if (typeof window !== 'undefined') { const v = new URLSearchParams(location.search).get('apk'); if (v && /^\d{1,4}$/.test(v)) try { sessionStorage.setItem('sft_apk', v); } catch { /* mode privat */ } }
export const apkLama = () => { const n = Number(sessionStorage.getItem('sft_apk') ?? 0); return n > 0 && n < APK.kode; };

/** Tanya jawab di halaman depan, dipakai juga untuk hasil pencarian Google. */
export const tanya = (app: AppSettings, paket = paketDari(app), h = hargaOf(app), kini = sebutHarga(paket, (p) => hargaKini(p, h.promo))): [string, string][] => [
  ['Apakah saldo saya terhubung ke bank?', 'Tidak. Anda mencatat sendiri, dan Kashari tidak pernah meminta PIN, kata sandi, atau OTP bank Anda.'],
  app.trial_days > 0 ? ['Apa yang terjadi setelah masa gratis habis?', `Setelah ${trialText(app.trial_days)} gratis, data Anda tetap tersimpan, bisa dilihat, dan bisa diunduh. Untuk mencatat lagi, pilih paket ${kini}.`] : ['Berapa harganya?', `${kini}, semua fitur terbuka.`],
  ...(h.promo ? [['Sampai kapan harga promonya?', `Sampai ${dateText(h.until!)}. Setelah itu harganya ${sebutHarga(paket, (p) => p.harga)}. Yang mendaftar sebelum promo berakhir tetap membayar harga promo saat memperpanjang.`] as [string, string]] : []),
  ['Bagaimana cara membayar?', 'Transfer ke rekening yang tertera di halaman Langganan, lalu kirim buktinya. Paket aktif setelah admin memeriksa. Langganan tidak diperpanjang otomatis.'],
  ['Apakah harus memakai Telegram?', 'Tidak. Semua bisa dicatat dari aplikasi. Telegram hanya mempercepat.'],
  ['Siapa yang bisa melihat catatan saya?', 'Dari aplikasi, hanya akun Anda. Halaman admin menampilkan nama, email, masa aktif, bukti pembayaran, dan kapan aplikasi terakhir dibuka, bukan catatan keuangan.'],
  ['Bisa dipakai di HP apa saja?', 'Android, iPhone, dan laptop, semuanya lewat browser dengan akun yang sama. Untuk Android tersedia aplikasi dengan widget di layar utama.'],
  ['Catatan lama saya ada di Excel. Bisa dipindahkan?', 'Bisa. Unggah berkas Excel atau CSV, periksa kolomnya, lalu simpan. Berkas yang sama tidak akan masuk dua kali.'],
  ['Bagaimana kalau saya ingin berhenti?', 'Cukup tidak memperpanjang. Anda bisa mengunduh semua data ke Excel atau menghapus akun sendiri kapan saja.'],
];
