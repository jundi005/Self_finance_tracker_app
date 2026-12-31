import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Blok } from '../types.ts';
import { weekday } from './dates.ts';

const menit = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const menitAntara = (a: string, b: string) => (a && b ? menit(b) - menit(a) : 0);
/** Jam bulat berikutnya, ditambah beberapa jam. Tidak melewati tengah malam. */
export const jamBerikut = (n: number, kini = new Date()) => { const h = kini.getHours() + n; return h > 23 ? (n > 1 ? '23:59' : '23:00') : `${String(h).padStart(2, '0')}:00`; };
export function lamaTeks(n: number) { const j = Math.floor(n / 60), m = Math.round(n % 60); return [j && `${j} jam`, m && `${m} menit`].filter(Boolean).join(' ') || '0 menit'; }
/** 90 menit menjadi "1,5". */
export const jamAngka = (n: number) => String(Math.round(n / 6) / 10).replace('.', ',');

export const blokBerlaku = (b: Blok, date: string) => (b.tanggal ? b.tanggal === date : !!b.hari?.includes(weekday(date)));
/** Blok yang sedang berjalan. Bila bertumpuk, yang paling akhir dimulai. */
export function blokKini(blok: Blok[], date: string, kini = new Date()) {
  const n = kini.getHours() * 60 + kini.getMinutes();
  return blok.filter((b) => blokBerlaku(b, date) && menit(b.mulai) <= n && n < menit(b.selesai)).sort((a, b) => menit(b.mulai) - menit(a.mulai))[0];
}
export const saat = (jam: string, kini = new Date()) => { const d = new Date(kini); d.setHours(Number(jam.slice(0, 2)), Number(jam.slice(3, 5)), 0, 0); return d.getTime(); };

/**
 * Fokus yang sedang berjalan, disimpan di perangkat supaya tetap terhitung walau aplikasi ditutup.
 * "awal" sisa saat dimulai, "sisa" sisa saat terakhir dilanjutkan, "sejak" kosong berarti sedang dijeda. Semua dalam milidetik.
 */
export interface Jalan { id: string; uid: string; blok: string | null; nama: string; hari: string; total: number; awal: number; sisa: number; sejak: number | null; usai?: boolean }
const KUNCI = 'sft_fokus', dengar = new Set<() => void>();
let ingat: { teks: string | null; isi: Jalan | null } = { teks: null, isi: null };
function baca(): Jalan | null {
  let t: string | null = null; try { t = localStorage.getItem(KUNCI); } catch { /* penyimpanan ditutup */ }
  if (t !== ingat.teks) { let isi: Jalan | null = null; try { isi = t ? (JSON.parse(t) as Jalan) : null; } catch { /* rusak */ } ingat = { teks: t, isi }; }
  return ingat.isi;
}
export function simpanJalan(j: Jalan | null) { try { if (j) localStorage.setItem(KUNCI, JSON.stringify(j)); else localStorage.removeItem(KUNCI); } catch { /* tetap jalan selama aplikasi terbuka */ ingat = { teks: null, isi: j }; } dengar.forEach((f) => f()); }
const pantau = (f: () => void) => { dengar.add(f); addEventListener('storage', f); return () => { dengar.delete(f); removeEventListener('storage', f); }; };
export const useJalan = (uid?: string) => { const j = useSyncExternalStore(pantau, baca, () => null); return j && j.uid === uid ? j : null; };

export const sisaJalan = (j: Jalan, kini = Date.now()) => Math.max(0, Math.min(j.sisa, j.sejak === null ? j.sisa : j.sisa - (kini - j.sejak)));
/** Menit yang benar-benar dijalani, tanpa waktu jeda. Di bawah satu menit tidak dihitung. */
export const menitJalan = (j: Jalan, kini = Date.now()) => { const ms = j.awal - sisaJalan(j, kini); return ms < 60000 ? 0 : Math.min(1440, Math.round(ms / 60000)); };
export const hitungMundur = (ms: number) => { const s = Math.ceil(ms / 1000), j = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), d = s % 60, z = (n: number) => String(n).padStart(2, '0'); return j ? `${j}:${z(m)}:${z(d)}` : `${z(m)}:${z(d)}`; };

/** Jam yang terus berjalan, untuk tampilan. */
export function useKini(tiap: number) { const [n, set] = useState(Date.now); useEffect(() => { const t = setInterval(() => set(Date.now()), tiap), f = () => set(Date.now()); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); }; }, [tiap]); return n; }
