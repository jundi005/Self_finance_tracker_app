import type { jsPDF } from 'jspdf';
import { rp, short, signed } from './format.ts';
import type { Table } from './export.ts';

export interface Laporan {
  file: string; nama: string; rentang: string; saring: string; dibuat: string;
  masuk: number; keluar: number; lalu: { label: string; masuk: number; keluar: number };
  batang: { label: string; masuk: number; keluar: number }[]; kategori: [string, number][]; banding: [string, number, number][]; transaksi: Table;
}
type RGB = [number, number, number];
const UNGU: RGB = [109, 40, 217], HIJAU: RGB = [16, 150, 105], TINTA: RGB = [23, 18, 56], REDUP: RGB = [98, 92, 128], GARIS: RGB = [222, 217, 236], LATAR: RGB = [246, 244, 251];
const KIRI = 14, LEBAR = 182, BAWAH = 280;
// Huruf bawaan PDF hanya mengenal aksara Latin.
const bersih = (s: unknown) => String(s ?? '').replace(/[−–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();
/** Batas atas grafik dibulatkan supaya angkanya enak dibaca. */
const bulat = (n: number) => { const p = 10 ** Math.floor(Math.log10(n)); return ([1, 2, 4, 6, 8, 10].find((k) => k * p >= n) ?? 10) * p; };
const logo = async () => { const b = await (await fetch('/icon-192.png')).blob(); return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b); }); };

export async function laporanPdf(x: Laporan) {
  const [{ jsPDF: Pdf }, { default: autoTable }, gambar] = await Promise.all([import('jspdf'), import('jspdf-autotable'), logo().catch(() => '')]);
  const doc = new Pdf(); let y = 14;
  const teks = (s: string, a: number, b: number, o: { size?: number; bold?: boolean; color?: RGB; align?: 'left' | 'right' | 'center' } = {}) => { doc.setFont('helvetica', o.bold ? 'bold' : 'normal').setFontSize(o.size ?? 10).setTextColor(...(o.color ?? TINTA)).text(bersih(s), a, b, { align: o.align ?? 'left' }); };
  const kotak = (a: number, b: number, w: number, h: number, c: RGB, r = 0) => { if (w > 0 && h > 0) doc.setFillColor(...c).roundedRect(a, b, w, h, Math.min(r, w / 2, h / 2), Math.min(r, w / 2, h / 2), 'F'); };
  const potong = (d: jsPDF, s: string, w: number) => { let t = bersih(s); if (d.getTextWidth(t) <= w) return t; while (t && d.getTextWidth(t + '...') > w) t = t.slice(0, -1); return t + '...'; };
  const judul = (s: string, butuh: number) => { if (y + butuh > BAWAH) { doc.addPage(); y = 20; } teks(s, KIRI, y, { size: 12, bold: true }); y += 6; };

  // Kepala: logo, nama aplikasi, pemilik, rentang.
  if (gambar) doc.addImage(gambar, 'PNG', KIRI, y, 13, 13);
  teks('Kashari', KIRI + (gambar ? 17 : 0), y + 8.8, { size: 18, bold: true });
  teks('Laporan keuangan', KIRI + LEBAR, y + 5, { size: 12, bold: true, align: 'right' }); teks(x.rentang, KIRI + LEBAR, y + 11, { color: REDUP, align: 'right' });
  y += 18; doc.setDrawColor(...GARIS).setLineWidth(0.3).line(KIRI, y, KIRI + LEBAR, y); y += 7;
  teks('Atas nama', KIRI, y, { size: 9, color: REDUP }); teks(x.nama, KIRI, y + 5.5, { size: 11, bold: true });
  if (x.saring) { teks('Disaring', KIRI + LEBAR, y, { size: 9, color: REDUP, align: 'right' }); teks(potong(doc, x.saring, 105), KIRI + LEBAR, y + 5.5, { align: 'right' }); }
  y += 12;

  // Ringkasan.
  const w3 = (LEBAR - 8) / 3;
  ([['Masuk', rp(x.masuk), rp(x.lalu.masuk), HIJAU], ['Keluar', rp(x.keluar), rp(x.lalu.keluar), UNGU], ['Selisih', signed(x.masuk - x.keluar), signed(x.lalu.masuk - x.lalu.keluar), TINTA]] as [string, string, string, RGB][]).forEach(([n, v, l, c], i) => {
    const a = KIRI + i * (w3 + 4); kotak(a, y, w3, 24, LATAR, 3); teks(n, a + 5, y + 7, { size: 9, color: REDUP }); teks(v, a + 5, y + 14, { size: v.length > 16 ? 11 : 13, bold: true, color: c }); teks(`${x.lalu.label} ${l}`, a + 5, y + 20, { size: 7.5, color: REDUP });
  });
  y += 35;

  // Grafik masuk dan keluar.
  judul('Masuk dan keluar', 62);
  { const a = KIRI + LEBAR; teks('Keluar', a, y - 6, { size: 8.5, color: REDUP, align: 'right' }); kotak(a - 14, y - 8.6, 3, 3, UNGU, 0.6); teks('Masuk', a - 18, y - 6, { size: 8.5, color: REDUP, align: 'right' }); kotak(a - 31.5, y - 8.6, 3, 3, HIJAU, 0.6); }
  const T = 40, dasar = y + T, max = bulat(Math.max(1, ...x.batang.flatMap((b) => [b.masuk, b.keluar]))), slot = (LEBAR - 16) / x.batang.length, bw = Math.min(9, slot * 0.32);
  for (const p of [0, 0.5, 1]) { const g = dasar - p * (T - 2); doc.setDrawColor(...GARIS).setLineWidth(p ? 0.15 : 0.35).line(KIRI + 14, g, KIRI + LEBAR, g); teks(p ? short(max * p) : '0', KIRI + 12, g + 1, { size: 7, color: REDUP, align: 'right' }); }
  x.batang.forEach((b, i) => { const m = KIRI + 16 + slot * (i + 0.5); ([[b.masuk, m - bw - 0.4, HIJAU], [b.keluar, m + 0.4, UNGU]] as [number, number, RGB][]).forEach(([v, a, c]) => kotak(a, dasar - (v / max) * (T - 2), bw, (v / max) * (T - 2), c, 0.8)); teks(b.label, m, dasar + 5, { size: x.batang.length > 8 ? 7 : 8, color: REDUP, align: 'center' }); });
  y = dasar + 15;

  // Pengeluaran per kategori.
  if (x.kategori.length) {
    const isi = x.kategori.slice(0, 10), sisa = x.kategori.slice(10).reduce((n, k) => n + k[1], 0); if (sisa) isi.push(['Kategori lainnya', sisa]);
    judul('Ke mana uang keluar', Math.min(40, isi.length * 8)); const top = Math.max(...isi.map((k) => k[1]));
    for (const [n, v] of isi) {
      if (y + 8 > BAWAH) { doc.addPage(); y = 20; }
      doc.setFont('helvetica', 'normal').setFontSize(9.5); teks(potong(doc, n, 42), KIRI, y + 3.4, { size: 9.5 }); kotak(KIRI + 46, y, 78, 4.6, [234, 229, 246], 1); kotak(KIRI + 46, y, Math.max(1, (v / top) * 78), 4.6, UNGU, 1);
      teks(`${x.keluar ? Math.round((v * 100) / x.keluar) : 0}%`, KIRI + 138, y + 3.6, { size: 9, color: REDUP, align: 'right' }); teks(rp(v), KIRI + LEBAR, y + 3.6, { size: 9.5, bold: true, align: 'right' }); y += 8;
    }
    y += 7;
  }

  const gaya = { theme: 'plain' as const, margin: { left: KIRI, right: KIRI, top: 20, bottom: 20 }, styles: { font: 'helvetica', fontSize: 8.5, textColor: TINTA, cellPadding: { top: 2, bottom: 2, left: 2, right: 2 }, lineColor: GARIS, lineWidth: { bottom: 0.15 } }, headStyles: { fillColor: UNGU, textColor: [255, 255, 255] as RGB, fontStyle: 'bold' as const }, footStyles: { fillColor: LATAR, textColor: TINTA, fontStyle: 'bold' as const } };
  const kanan = (cols: number[]) => ({ columnStyles: Object.fromEntries(cols.map((i) => [i, { halign: 'right' as const }])), didParseCell: (c: { section: string; column: { index: number }; cell: { styles: { halign: string } } }) => { if (c.section !== 'body' && cols.includes(c.column.index)) c.cell.styles.halign = 'right'; } });
  const akhir = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  if (x.banding.length) {
    judul(`Dibanding ${x.lalu.label.toLowerCase()}`, 30);
    autoTable(doc, { ...gaya, ...kanan([1, 2, 3]), startY: y - 2, head: [['Kategori', x.lalu.label, 'Sekarang', 'Perubahan']], body: x.banding.map(([n, a, b]) => [bersih(n), rp(a), rp(b), a === b ? 'tetap' : `${b > a ? 'naik' : 'turun'} ${rp(Math.abs(b - a))}`]) } as never);
    y = akhir() + 13;
  }
  judul('Daftar transaksi', 35); const angka = (n: unknown) => (typeof n === 'number' ? new Intl.NumberFormat('id-ID').format(n) : '');
  autoTable(doc, { ...gaya, ...kanan([5, 6]), startY: y - 2, head: [x.transaksi.head], body: x.transaksi.rows.map((r) => r.map((c) => (typeof c === 'number' ? angka(c) : bersih(c)))), foot: [['Total', '', '', '', '', ...[5, 6].map((i) => angka(x.transaksi.rows.reduce((n, r) => n + Number(r[i] ?? 0), 0)))]], showFoot: 'lastPage', rowPageBreak: 'avoid' } as never);

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setDrawColor(...GARIS).setLineWidth(0.2).line(KIRI, 285, KIRI + LEBAR, 285); teks(`Dibuat dengan Kashari, ${x.dibuat}`, KIRI, 290, { size: 8, color: REDUP }); teks(`Halaman ${i} dari ${n}`, KIRI + LEBAR, 290, { size: 8, color: REDUP, align: 'right' }); }
  doc.setProperties({ title: `Laporan keuangan ${bersih(x.rentang)}`, creator: 'Kashari' }); doc.save(x.file + '.pdf');
}
