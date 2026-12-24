import { iso } from './dates.ts';

export type Sel = string | number | boolean | Date | null | undefined;
export const KOLOM = [['tanggal', 'Tanggal'], ['catatan', 'Catatan'], ['kategori', 'Kategori'], ['masuk', 'Uang masuk'], ['keluar', 'Uang keluar'], ['nominal', 'Nominal'], ['jenis', 'Jenis (masuk atau keluar)'], ['rekening', 'Rekening'], ['bisnis', 'Untuk atau bisnis']] as const;
export type Kolom = (typeof KOLOM)[number][0];
export type Peta = Partial<Record<Kolom, number>>;
export interface Baris { d: string; t: 'income' | 'expense'; a: number; c: string; b: string; n: string; rekening: string }

const NAMA: [Kolom, RegExp][] = [
  ['tanggal', /^(tgl|tanggal|date|waktu)/], ['masuk', /^(uang )?(masuk|pemasukan|income|kredit|credit|debet masuk)/], ['keluar', /^(uang )?(keluar|pengeluaran|expense|debit|debet)/],
  ['nominal', /^(nominal|jumlah|amount|nilai|total|harga)/], ['jenis', /^(jenis|tipe|type)/], ['kategori', /^(kategori|category)/], ['rekening', /^(rekening|akun|account|dompet|wallet|sumber)/],
  ['bisnis', /^(untuk|bisnis|usaha|business)/], ['catatan', /^(catatan|keterangan|deskripsi|description|uraian|notes?|nama|item)/],
];
const teks = (v: Sel) => (v === null || v === undefined ? '' : v instanceof Date ? iso(v) : String(v)).trim();

/** Mencari baris judul di 15 baris pertama, lalu menebak kolomnya. */
export function tebak(rows: Sel[][]): { kepala: number; peta: Peta } {
  let best = { kepala: 0, peta: {} as Peta, n: 0 };
  rows.slice(0, 15).forEach((r, i) => {
    const peta: Peta = {};
    r.forEach((v, k) => { const s = teks(v).toLowerCase(); if (!s || s.length > 40) return; const m = NAMA.find(([n, re]) => peta[n] === undefined && re.test(s)); if (m) peta[m[0]] = k; });
    const n = Object.keys(peta).length; if (n > best.n) best = { kepala: i, peta, n };
  });
  return { kepala: best.kepala, peta: best.peta };
}

const BULAN = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'], INGGRIS: Record<string, number> = { may: 5, aug: 8, oct: 10, dec: 12, ags: 8, agt: 8 };
const jadi = (y: number, m: number, d: number) => { if (y < 100) y += 2000; const x = new Date(y, m - 1, d, 12); return y >= 1990 && x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? iso(x) : null; };
/** Tanggal ditulis dengan hari lebih dulu (31/12/2026), sesuai kebiasaan di Indonesia. */
export function tanggal(v: Sel): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : jadi(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === 'number') { if (v < 32874 || v > 73050) return null; const d = new Date(Math.round((Math.floor(v) - 25569) * 864e5)); return jadi(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  const s = teks(v).toLowerCase().replace(/^(senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad),?\s+/, ''); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s); if (m) return jadi(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?!\d)/.exec(s); if (m) return jadi(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[-/. ]+([a-z]{3})[a-z]*[-/., ]+(\d{4}|\d{2})(?!\d)/.exec(s); if (!m) return null;
  const b = BULAN.indexOf(m[2]) + 1 || INGGRIS[m[2]]; return b ? jadi(+m[3], b, +m[1]) : null;
}
/** Angka rupiah dalam bentuk apa pun: 25000, "Rp25.000", "25.000,00", "25,000.00", "(25.000)". */
export function nominal(v: Sel): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  let s = teks(v).replace(/^rp\.?/i, '').replace(/^([-−+(])\s*rp\.?/i, '$1').replace(/idr/i, '').replace(/\s/g, '').replace(/[.,]-$/, ''); if (!s || s === '-') return null;
  const minus = /^[-−(]/.test(s) || /-$/.test(s); s = s.replace(/[-−+()]/g, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  // Dua angka atau kurang di belakang tanda terakhir berarti sen, selain itu pemisah ribuan.
  const e = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), sen = e >= 0 && s.length - e - 1 <= 2;
  const n = Number((sen ? s.slice(0, e).replace(/[.,]/g, '') + '.' + s.slice(e + 1) : s.replace(/[.,]/g, '')) || 'x');
  return Number.isFinite(n) ? Math.round(minus ? -n : n) : null;
}

export function olah(rows: Sel[][], kepala: number, peta: Peta): { baris: Baris[]; gagal: { no: number; sebab: string }[] } {
  const baris: Baris[] = [], gagal: { no: number; sebab: string }[] = [], ambil = (r: Sel[], k: Kolom) => (peta[k] === undefined ? null : r[peta[k]!]);
  rows.slice(kepala + 1).forEach((r, i) => {
    if (!r || r.every((x) => teks(x) === '')) return; const no = kepala + i + 2, d = tanggal(ambil(r, 'tanggal'));
    const masuk = Math.abs(nominal(ambil(r, 'masuk')) ?? 0), keluar = Math.abs(nominal(ambil(r, 'keluar')) ?? 0), total = nominal(ambil(r, 'nominal')), jenis = teks(ambil(r, 'jenis')).toLowerCase();
    let a = 0, t: Baris['t'] = 'expense';
    if (masuk || keluar) { t = masuk > keluar ? 'income' : 'expense'; a = Math.abs(masuk - keluar); }
    else if (total) { a = Math.abs(total); t = /masuk|income|kredit|credit|^cr$/.test(jenis) ? 'income' : /keluar|expense|debit|debet|^db$/.test(jenis) ? 'expense' : peta.jenis === undefined && total > 0 && rows.some((x) => (nominal(ambil(x, 'nominal')) ?? 0) < 0) ? 'income' : 'expense'; }
    if (!d) { gagal.push({ no, sebab: 'tanggal tidak terbaca' }); return; }
    if (!a) { gagal.push({ no, sebab: 'nominal kosong' }); return; }
    if (a > 1e12) { gagal.push({ no, sebab: 'nominal terlalu besar' }); return; }
    const b = teks(ambil(r, 'bisnis')).slice(0, 60);
    baris.push({ d, t, a, c: teks(ambil(r, 'kategori')).slice(0, 60) || (t === 'income' ? 'Lainnya' : 'Lain-lain'), b: /^(pribadi|personal|-)$/i.test(b) ? '' : b, n: teks(ambil(r, 'catatan')).replace(/\s+/g, ' ').slice(0, 200), rekening: teks(ambil(r, 'rekening')) });
  });
  return { baris, gagal };
}

export function bacaCsv(isi: string): string[][] {
  const s = isi.replace(/^\uFEFF/, ''), awal = s.split('\n', 1)[0], p = [';', '\t', ','].sort((a, b) => awal.split(b).length - awal.split(a).length)[0];
  const out: string[][] = []; let row: string[] = [], v = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true; else if (c === p) { row.push(v); v = ''; } else if (c === '\n') { row.push(v.replace(/\r$/, '')); out.push(row); row = []; v = ''; } else v += c;
  }
  if (v || row.length) { row.push(v.replace(/\r$/, '')); out.push(row); } return out;
}
export async function bacaBerkas(f: File): Promise<Sel[][]> {
  if (f.size > 5e6) throw new Error('BERKAS_BESAR');
  if (/\.(csv|txt)$/i.test(f.name)) return bacaCsv(await f.text());
  if (!/\.xlsx$/i.test(f.name)) throw new Error('BERKAS_JENIS');
  const { readSheet } = await import('read-excel-file/web-worker'); return (await readSheet(f)) as Sel[][];
}
