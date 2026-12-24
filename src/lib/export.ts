import { dateText } from './dates.ts';
import { fetchAll, supabase } from './supabase.ts';
import type { Transaction } from '../types.ts';

type Cell = string | number | null;
export interface Table { name: string; head: string[]; rows: Cell[][] }

/** Pustaka Excel dan PDF baru diunduh saat dipakai, supaya aplikasi tetap ringan. */
export async function toExcel(file: string, tables: Table[]) {
  const { default: write } = await import('write-excel-file/universal-single-thread');
  // Versi tanpa pekerja latar: pekerja dari blob ditolak aturan keamanan situs (CSP).
  const berkas = await write(tables.map((t) => ({
    sheet: t.name.slice(0, 31), stickyRowsCount: 1, columns: t.head.map((_, i) => ({ width: Math.min(45, Math.max(12, ...t.rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))) })),
    data: [t.head.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...t.rows.map((r) => r.map((c) => (c === null || c === '' ? null : typeof c === 'number' ? { value: c, type: Number, format: '#,##0' } : { value: c, type: String })))],
  }))).toBlob();
  const a = document.createElement('a'); a.href = URL.createObjectURL(berkas); a.download = file + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function toPdf(file: string, title: string, summary: string[], table: Table, right: number[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF(); const clean = (s: Cell) => String(s ?? '').replace(/−/g, '-').replace(/[’]/g, "'");
  doc.setFontSize(16).text(clean(title), 14, 18); doc.setFontSize(10); summary.forEach((s, i) => doc.text(clean(s), 14, 26 + i * 5));
  autoTable(doc, { head: [table.head], body: table.rows.map((r) => r.map((c) => (typeof c === 'number' ? new Intl.NumberFormat('id-ID').format(c) : clean(c)))), startY: 30 + summary.length * 5, styles: { fontSize: 8 }, headStyles: { fillColor: [109, 40, 217] }, columnStyles: Object.fromEntries(right.map((i) => [i, { halign: 'right' as const }])) });
  doc.save(file + '.pdf');
}
export const transactionTable = (rows: Transaction[], wallet: (id: string | null) => string): Table => ({
  name: 'Transaksi', head: ['Tanggal', 'Catatan', 'Kategori', 'Untuk', 'Rekening', 'Masuk', 'Keluar'],
  rows: rows.map((t) => [t.date, t.notes, t.is_debt ? 'Hutang piutang' : t.category, t.business ?? 'Pribadi', wallet(t.wallet_account_id), t.type === 'income' ? Number(t.amount) : null, t.type === 'expense' ? Number(t.amount) : null]),
});

export async function exportAll() {
  const all = <T,>(t: string, cols = '*') => fetchAll<T>((a, b) => supabase.from(t).select(cols).order('created_at').order('id').range(a, b));
  type R = Record<string, never>;
  // Tabel fitur baru boleh belum ada di server.
  const baru = <T,>(t: string) => all<T>(t).catch(() => [] as T[]);
  const [w, tx, tr, de, pa, ro, to, id, re, go] = await Promise.all([all<R>('wallet_accounts'), all<Transaction>('transactions'), all<R>('wallet_transfers'), all<R>('debts'), all<R>('debt_payments'), all<R>('routines', '*,routine_logs(count)'), all<R>('todos'), all<R>('ideas'), baru<R>('recurring'), baru<R>('goals')]);
  const wn = (x: string | null) => (w.find((y) => y.id === x)?.name as unknown as string) ?? '', pick = (rows: R[], keys: string[]) => rows.map((r) => keys.map((k) => { const v = r[k] as unknown; return typeof v === 'boolean' ? (v ? 'ya' : 'tidak') : Array.isArray(v) ? v.join(' ') : ((v as Cell) ?? null); }));
  await toExcel(`data-keuangan-${dateText(new Date().toISOString()).replace(/ /g, '-')}`, [
    transactionTable(tx, wn),
    { name: 'Rekening', head: ['Nama', 'Saldo', 'Diarsipkan'], rows: pick(w, ['name', 'balance', 'is_archived']) },
    { name: 'Pindah saldo', head: ['Tanggal', 'Dari', 'Ke', 'Jumlah'], rows: tr.map((r) => [(r.date ?? String(r.created_at).slice(0, 10)) as string, wn(r.from_account_id), wn(r.to_account_id), Number(r.amount)]) },
    { name: 'Hutang', head: ['Jenis', 'Nama', 'Jumlah', 'Sisa', 'Jatuh tempo', 'Catatan'], rows: de.map((r) => [(r.type as string) === 'payable' ? 'Hutang' : 'Piutang', r.person_name, Number(r.amount), Number(r.remaining_amount), r.due_date, r.notes]) },
    { name: 'Pembayaran hutang', head: ['Tanggal', 'Nama', 'Jumlah'], rows: pa.map((r) => [r.date, de.find((d) => d.id === r.debt_id)?.person_name ?? '', Number(r.amount)]) },
    { name: 'Rutinitas', head: ['Nama', 'Frekuensi', 'Jam', 'Jumlah centang'], rows: ro.map((r) => [r.name, ({ daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan' } as Record<string, string>)[r.frequency as string], r.time, (r.routine_logs as unknown as { count: number }[])[0]?.count ?? 0]) },
    { name: 'Tugas', head: ['Tugas', 'Tenggat', 'Kelompok', 'Selesai'], rows: pick(to, ['text', 'due_date', 'agenda', 'is_completed']) },
    { name: 'Berulang', head: ['Nama', 'Jenis', 'Jumlah', 'Kategori', 'Untuk', 'Berikutnya', 'Berjalan'], rows: re.map((r) => [r.name, (r.type as string) === 'income' ? 'Masuk' : 'Keluar', Number(r.amount), r.category, r.business ?? 'Pribadi', r.next_date, r.is_active ? 'ya' : 'tidak']) },
    { name: 'Target', head: ['Nama', 'Target', 'Terkumpul', 'Tercapai pada'], rows: go.map((r) => [r.name, Number(r.target), Number(r.saved), r.due_date]) },
    { name: 'Ide', head: ['Judul', 'Keterangan', 'Selesai'], rows: pick(id, ['title', 'description', 'is_checked']) },
  ]);
}
