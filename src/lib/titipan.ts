import { rp } from './format.ts';
import type { Penitip, Titipan } from '../types.ts';

export const JENIS = { terima: 'Terima', pakai: 'Pakai', kembali: 'Kembalikan' } as const;
/** Nama yang sama di kelompok berbeda diberi keterangan kelompoknya. */
export const sebutan = (p: Penitip, semua: Penitip[]) => (p.kelompok && semua.some((x) => x.id !== p.id && x.nama.toLowerCase() === p.nama.toLowerCase()) ? `${p.nama} (${p.kelompok})` : p.nama);
/** Satu nama per baris, atau dipisah koma. Nomor urut di depan dibuang. */
export const pecahNama = (t: string) => { const lihat = new Set<string>(); return t.split(/[\n,;\t]+/).map((x) => x.replace(/^\s*\d+[.)]\s*/, '').trim().slice(0, 60)).filter((x) => { const k = x.toLowerCase(); if (!x || lihat.has(k)) return false; lihat.add(k); return true; }); };
/** Pesan rincian untuk penitip. "catatan" urut dari yang terbaru dan boleh hanya sebagian; sisanya diringkas. */
export function rincian(p: Penitip, catatan: Titipan[], tanggal: (d: string) => string, hariIni: string) {
  const urut = [...catatan].reverse(), jumlah = (j: Titipan['jenis']) => urut.filter((x) => x.jenis === j).reduce((n, x) => n + Number(x.jumlah), 0);
  const bagian = ([['terima', 'Diterima', p.terima], ['pakai', 'Terpakai', p.pakai], ['kembali', 'Dikembalikan', p.kembali]] as const).map(([j, judul, total]) => {
    const lama = Number(total) - jumlah(j), baris = urut.filter((x) => x.jenis === j).map((x) => `${tanggal(x.date)}${x.catatan ? `, ${x.catatan}` : ''}: ${rp(Number(x.jumlah))}`);
    if (lama > 0) baris.unshift(`Sebelumnya: ${rp(lama)}`); return baris.length ? `*${judul}*\n${baris.join('\n')}` : '';
  }).filter(Boolean);
  const s = Number(p.sisa); return [`Assalamu’alaikum. Ini rincian titipan ${p.nama} sampai ${hariIni}.`, ...bagian, s < 0 ? `*Kurang: ${rp(-s)}* (ditalangi dulu)` : `*Sisa: ${rp(s)}*`].join('\n\n');
}
