import type { Fokus, Todo, Transaction } from '../types.ts';
import { addDays, diffDays, iso, monday, weekday, type Period } from './dates.ts';
import { isDue, logDate, type Routine } from './routines.ts';

const keluar = (r: Transaction) => r.type === 'expense' && !r.is_debt;
const jumlah = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Seberapa cepat budget terpakai dibanding hari yang sudah lewat. */
export function lajuBudget(budget: number, pakai: number, p: Period, hari: string) {
  if (budget <= 0) return null;
  const semua = diffDays(p.end, p.start) + 1, lewat = Math.min(semua, Math.max(1, diffDays(hari, p.start) + 1)), pct = Math.round((pakai * 100) / budget), jalan = Math.round((lewat * 100) / semua), sisaHari = semua - lewat, sisa = budget - pakai;
  return { pct, jalan, sisa, sisaHari, perHari: sisa > 0 && sisaHari > 0 ? Math.floor(sisa / sisaHari / 1000) * 1000 : 0, status: sisa < 0 ? 'lewat' as const : pct > jalan + 5 ? 'cepat' as const : 'aman' as const };
}
export interface HariUang { date: string; n: number; banyak: number; besar: string }
/** Pengeluaran tiap hari dalam satu bulan. "tingkat" 0 sampai 4, dibanding rata-rata hari yang ada belanjanya. */
export function perHari(rows: Transaction[], dari: string, sampai: string) {
  const m = new Map<string, HariUang & { max: number }>();
  for (const r of rows) if (keluar(r) && r.date >= dari && r.date <= sampai) { const x = m.get(r.date) ?? { date: r.date, n: 0, banyak: 0, besar: '', max: 0 }, a = Number(r.amount); x.n += a; x.banyak++; if (a > x.max) { x.max = a; x.besar = r.notes || r.category; } m.set(r.date, x); }
  const rata = m.size ? jumlah([...m.values()].map((x) => x.n)) / m.size : 0;
  return { hari: m as Map<string, HariUang>, tingkat: (d: string) => { const n = m.get(d)?.n ?? 0; return !n ? 0 : n <= rata * 0.5 ? 1 : n <= rata ? 2 : n <= rata * 2 ? 3 : 4; } };
}
export const terbesar = (rows: Transaction[], n = 5) => rows.filter(keluar).sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, n);

export type Kotak = 'ya' | 'tidak' | 'kosong';
export interface Riwayat { logs: Set<string>; libur: Set<string> }
/** Rutinitas yang punya jadwal harian. Yang bebas sepekan dan bulanan tidak cocok dihitung per hari. */
export const harian = (r: Routine) => r.frequency === 'daily' || (r.frequency === 'weekly' && !!r.days?.length);
/** Hari ini yang belum dicentang, hari libur, dan hari sebelum rutinitas dibuat tidak dianggap terlewat. */
export function kotak(r: Routine, d: string, x: Riwayat, hari: string): Kotak {
  if (d > hari || !isDue(r, d)) return 'kosong'; const k = r.id + logDate(r, d);
  if (x.logs.has(k)) return 'ya'; if (d === hari || x.libur.has(k) || (r.created_at && d < iso(new Date(r.created_at)))) return 'kosong'; return 'tidak';
}
export const PEKAN = 18;
export function konsistensi(r: Routine, x: Riwayat, hari: string) {
  const awal = addDays(monday(hari), -7 * (PEKAN - 1)), sel = Array.from({ length: diffDays(hari, awal) + 1 }, (_, i) => { const date = addDays(awal, i); return { date, k: kotak(r, date, x, hari) }; });
  let beruntun = 0; for (let i = sel.length - 1; i >= 0; i--) { if (sel[i].k === 'tidak') break; if (sel[i].k === 'ya') beruntun++; }
  const b = sel.slice(-30), ya = b.filter((s) => s.k === 'ya').length, n = ya + b.filter((s) => s.k === 'tidak').length;
  return { sel, beruntun, persen: n ? Math.round((ya * 100) / n) : null };
}
/** Persentase berhasil tiap hari dalam sepekan, Senin lebih dulu. Kosong bila datanya belum dua pekan. */
export function hariRajin(list: { sel: { date: string; k: Kotak }[] }[]) {
  const a = Array.from({ length: 7 }, () => [0, 0]), hari = new Set<string>();
  for (const l of list) for (const s of l.sel) if (s.k !== 'kosong') { const i = (weekday(s.date) + 6) % 7; a[i][1]++; if (s.k === 'ya') a[i][0]++; hari.add(s.date); }
  return hari.size < 14 ? null : a.map(([ya, n]) => (n ? Math.round((ya * 100) / n) : null));
}
export function selesaiRentang(routines: Routine[], x: Riwayat, dari: string, sampai: string, hari: string) {
  let ya = 0, n = 0; for (const r of routines) for (let d = dari; d <= sampai; d = addDays(d, 1)) { const k = kotak(r, d, x, hari); if (k === 'kosong') { if (d === hari && isDue(r, d) && !x.libur.has(r.id + d)) n++; continue; } n++; if (k === 'ya') ya++; } return { ya, n };
}
/** Tugas selesai per pekan (Senin), lima pekan terakhir. */
export function tugasPekan(todos: Pick<Todo, 'due_date' | 'selesai_pada'>[], hari: string) {
  return Array.from({ length: 5 }, (_, i) => { const dari = addDays(monday(hari), -7 * (4 - i)), sampai = addDays(dari, 6), t = todos.filter((x) => { if (!x.selesai_pada) return false; const d = iso(new Date(x.selesai_pada)); return d >= dari && d <= sampai; }), lambat = t.filter((x) => x.due_date && iso(new Date(x.selesai_pada!)) > x.due_date).length; return { dari, tepat: t.length - lambat, lambat }; });
}
export const menitRentang = (f: Fokus[], dari: string, sampai: string) => jumlah(f.filter((x) => x.hari >= dari && x.hari <= sampai).map((x) => x.menit));
export function perKegiatan(f: Fokus[], n = 5) { const m = new Map<string, [string, number]>(); for (const x of f) { const k = x.nama.trim().toLowerCase(), o = m.get(k); m.set(k, [o?.[0] ?? x.nama.trim(), (o?.[1] ?? 0) + x.menit]); } return [...m.values()].sort((a, b) => b[1] - a[1]).slice(0, n); }
