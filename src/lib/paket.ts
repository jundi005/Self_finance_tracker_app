import { hargaOf } from './harga.ts';
import { rp } from './format.ts';
import type { AppSettings, Paket } from '../types.ts';

/** Paket Bulanan dan Tahunan dari pengaturan, dipakai selama daftar paket belum termuat. */
export const paketDari = (a: AppSettings): Paket[] => [
  { id: 'month', nama: 'Bulanan', lama: 1, satuan: 'bulan', harga: Number(a.monthly_price), harga_promo: a.promo_monthly ?? null, keterangan: 'Bisa berhenti kapan saja', tampil: true, paling_hemat: false },
  { id: 'year', nama: 'Tahunan', lama: 12, satuan: 'bulan', harga: Number(a.yearly_price), harga_promo: a.promo_yearly ?? null, keterangan: '', tampil: true, paling_hemat: false },
];
export const lamaHari = (p: Pick<Paket, 'lama' | 'satuan'>) => (p.satuan === 'bulan' ? p.lama * 30 : p.lama);
/** Dari yang paling pendek. */
export const urutPaket = (p: Paket[]) => [...p].sort((a, b) => lamaHari(a) - lamaHari(b) || a.harga - b.harga);
export const per = (p: Pick<Paket, 'lama' | 'satuan'>) => (p.satuan === 'bulan' && p.lama % 12 === 0 ? (p.lama === 12 ? 'per tahun' : `per ${p.lama / 12} tahun`) : `per ${p.lama === 1 ? '' : `${p.lama} `}${p.satuan}`);
export const promoAktif = (a: AppSettings) => hargaOf(a).promo;
/** Harga umum hari ini, belum termasuk harga khusus satu pengguna. */
export const hargaKini = (p: Paket, promo: boolean) => (promo && p.harga_promo != null ? Number(p.harga_promo) : Number(p.harga));
/** Selisih dengan membayar paket satu bulan sebanyak lamanya. */
export function hemat(p: Paket, semua: Paket[], harga: (x: Paket) => number) {
  const satu = semua.find((x) => x.satuan === 'bulan' && x.lama === 1); return satu && p.satuan === 'bulan' && p.lama > 1 ? Math.max(0, harga(satu) * p.lama - harga(p)) : 0;
}
/** "Rp17.500 per bulan atau Rp150.000 per tahun" */
export function sebutHarga(semua: Paket[], harga: (x: Paket) => number) {
  const t = urutPaket(semua.filter((p) => p.tampil)).map((p) => `${rp(harga(p))} ${per(p)}`); return t.length > 2 ? `${t.slice(0, -1).join(', ')}, atau ${t[t.length - 1]}` : t.join(' atau ');
}
