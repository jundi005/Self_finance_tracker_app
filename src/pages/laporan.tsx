import { useMemo, useState } from 'react';
import { rp, short, signed } from '../lib/format.ts';
import { addDays, dateText, dayNumber, diffDays, periodOf, monthShort, shiftPeriod, shortDate, today, yearStart } from '../lib/dates.ts';
import { toExcel, transactionTable } from '../lib/export.ts';
import { laporanPdf } from '../lib/pdf.ts';
import type { Transaction } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { loadTransactions, totals, useData, useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Empty, Failed, Field, Loading, Pick, Seg, Two } from '../ui/kit.tsx';
import { Do, Grid, Mobile, Page, Trio } from '../ui/shell.tsx';
import { Sheet } from '../ui/forms.tsx';

type Range = 'ini' | 'lalu' | 'tahun' | 'pilih';
const BLANK = { kind: '', type: '', category: '', wallet: '' };

function buckets(rows: Transaction[], start: string, end: string, cal: 'gregorian' | 'hijri') {
  const out: { label: string; from: string; to: string }[] = [], long = diffDays(end, start) > 62;
  for (let a = start; a <= end; ) { const p = periodOf(a, cal), z = long ? (p.end < end ? p.end : end) : addDays(a, 6) < end ? addDays(a, 6) : end; out.push({ from: a, to: z, label: long ? monthShort(a, cal) : `${dayNumber(a, cal)}–${dayNumber(z, cal)} ${monthShort(z, cal)}` }); a = addDays(z, 1); }
  const all = out.map((b) => ({ ...b, ...totals(rows.filter((r) => r.date >= b.from && r.date <= b.to)) }));
  // Bulan kosong sebelum catatan pertama tidak perlu memenuhi grafik.
  const first = all.findIndex((b) => b.masuk || b.keluar); return long && first > 0 ? all.slice(first) : all;
}
const byCategory = (rows: Transaction[]) => { const m = new Map<string, number>(); for (const r of rows) if (r.type === 'expense' && !r.is_debt) { const k = r.kind === 'business' ? 'Bisnis' : r.category; m.set(k, (m.get(k) ?? 0) + Number(r.amount)); } return m; };

export function Laporan() {
  const d = useData(), { settings, profile } = useAuth(), toast = useToast(); const cal = settings.calendar, now = d.period, prev = shiftPeriod(now, -1), year = yearStart(today(), cal);
  const [range, setRange] = useState<Range>('ini'), [custom, setCustom] = useState({ from: now.start, to: today() }), [f, setF] = useState(BLANK), [open, setOpen] = useState(false);
  const [from, to, bFrom, bTo, bLabel] = useMemo((): [string, string, string, string, string] => {
    if (range === 'ini') return [now.start, today(), prev.start, prev.end, 'Bulan lalu'];
    if (range === 'lalu') { const p = shiftPeriod(prev, -1); return [prev.start, prev.end, p.start, p.end, 'Bulan sebelumnya']; }
    if (range === 'tahun') { const end = addDays(year, -1); return [year, today(), yearStart(end, cal), end, 'Tahun lalu']; }
    const n = diffDays(custom.to, custom.from) + 1; return [custom.from, custom.to, addDays(custom.from, -n), addDays(custom.from, -1), 'Periode sebelumnya'];
  }, [range, now.start, custom, year]); // eslint-disable-line
  const q = useQuery(async () => { const [a, b] = await Promise.all([loadTransactions(from, to), loadTransactions(bFrom, bTo)]); return { a, b }; }, [from, to, bFrom, bTo]);
  const pass = (t: Transaction) => (!f.kind || t.kind === f.kind) && (!f.type || t.type === f.type) && (!f.category || t.category === f.category) && (!f.wallet || t.wallet_account_id === f.wallet);
  const rows = (q.data?.a ?? []).filter(pass), old = (q.data?.b ?? []).filter(pass), t = totals(rows), o = totals(old), cats = [...byCategory(rows)].sort((a, b) => b[1] - a[1]), was = byCategory(old), filtered = Object.values(f).some(Boolean);
  const bars = buckets(rows, from, to, cal), top = Math.max(1, ...bars.flatMap((b) => [b.masuk, b.keluar])), label = `${dateText(from, cal)} sampai ${dateText(to, cal)}`, file = `laporan-${from}-${to}`;
  const tanggal = (s: string) => (cal === 'hijri' ? dateText(s, cal) : `${shortDate(s)} ${s.slice(0, 4)}`);
  const names = [...new Set([...cats.map((c) => c[0]), ...was.keys()])];
  const guard = (fn: () => Promise<void>) => async () => { if (!rows.length) { toast('Belum ada transaksi untuk diunduh.', true); return; } try { await fn(); } catch { toast('Berkas gagal dibuat. Coba lagi.', true); } };
  const acts = <><Do className="btn-2" run={guard(() => toExcel(file, [transactionTable(rows, d.walletName), { name: 'Per kategori', head: ['Kategori', 'Keluar'], rows: cats }]))}>Unduh Excel</Do><Do className="btn-2" run={guard(() => laporanPdf({ file, nama: profile?.full_name || profile?.email || '', rentang: label, dibuat: dateText(today(), cal), saring: [f.kind && (f.kind === 'business' ? 'Bisnis' : 'Pribadi'), f.type && (f.type === 'income' ? 'Uang masuk' : 'Uang keluar'), f.category, f.wallet && d.walletName(f.wallet)].filter(Boolean).join(', '), masuk: t.masuk, keluar: t.keluar, lalu: { label: bLabel, masuk: o.masuk, keluar: o.keluar }, batang: bars, kategori: cats, banding: names.map((n) => [n, was.get(n) ?? 0, cats.find((c) => c[0] === n)?.[1] ?? 0]), transaksi: ((x) => ({ ...x, rows: x.rows.map((r) => [tanggal(String(r[0])), ...r.slice(1)]) }))(transactionTable(rows, d.walletName)) }))}>Unduh PDF</Do></>;
  return (
    <Page title="Laporan" sub={label} back="/lainnya" actions={acts}>
      <div className="flex gap-2.5"><div className="min-w-0 flex-1 lg:max-w-[420px]"><Seg label="Rentang" value={range} onChange={(v) => (v === 'pilih' ? setOpen(true) : setRange(v))} options={[['ini', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['tahun', 'Tahun ini'], ...(range === 'pilih' ? [['pilih', 'Pilihan'] as const] : [])]} /></div><button type="button" className="btn-2 px-4 text-[15px]" onClick={() => setOpen(true)}>Filter{filtered && <span className="h-2 w-2 rounded-full bg-accent"><span className="sr-only">aktif</span></span>}</button></div>
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <>
        <Trio main={{ label: 'Selisih', value: signed(t.selisih), tone: t.selisih < 0 ? 'down' : 'up', sub: `${bLabel} ${signed(o.selisih)}` }} a={{ label: 'Masuk', value: rp(t.masuk), tone: 'up', sub: `${bLabel} ${rp(o.masuk)}` }} b={{ label: 'Keluar', value: rp(t.keluar), tone: 'down', sub: `${bLabel} ${rp(o.keluar)}` }} />
        {!rows.length ? <Card><Empty>Belum ada transaksi di rentang ini.</Empty></Card> : <>
          <Grid>
            <Card title="Masuk dan keluar" action={<span className="flex gap-3.5 text-[13px] text-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-up" />Masuk</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#8b5cf6]" />Keluar</span></span>}>
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Grafik masuk dan keluar, bisa digeser"><ul className="mt-3 flex min-w-full gap-2">{bars.map((b) => <li key={b.from} className="min-w-[52px] flex-1 text-center"><div aria-hidden="true" className="flex h-[170px] items-end justify-center gap-1.5 border-b border-edge"><div className="w-6 rounded-t bg-up" style={{ height: `${(b.masuk * 100) / top}%` }} /><div className="w-6 rounded-t bg-[#8b5cf6]" style={{ height: `${(b.keluar * 100) / top}%` }} /></div><div className="pt-2 text-xs leading-[17px] text-muted">{b.label}<br />+{short(b.masuk)}<br />−{short(b.keluar)}</div></li>)}</ul></div>
            </Card>
            <Card title="Ke mana uang keluar">{cats.length ? <div className="flex flex-col gap-3 pt-1">{cats.map(([n, v]) => <Bar key={n} thick name={n} right={<span className="font-semibold text-ink">{rp(v)}</span>} pct={(v * 100) / cats[0][1]} />)}</div> : <Empty>Belum ada pengeluaran.</Empty>}</Card>
          </Grid>
          {names.length > 0 && <Card title={`Dibanding ${bLabel.toLowerCase()}`}><div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tabel perbandingan, bisa digeser"><table className="t mt-3 !min-w-[460px]"><thead><tr><th scope="col">Kategori</th><th scope="col" className="text-right">{bLabel}</th><th scope="col" className="text-right">Sekarang</th><th scope="col" className="text-right">Perubahan</th></tr></thead><tbody>{names.map((n) => { const a = was.get(n) ?? 0, b = cats.find((c) => c[0] === n)?.[1] ?? 0, x = b - a; return <tr key={n} className="[&>td]:py-3"><td className="font-semibold">{n}</td><td className="text-right">{rp(a)}</td><td className="text-right">{rp(b)}</td><td className={`text-right ${x > 0 ? 'text-down' : ''}`}>{x ? `${x > 0 ? 'naik' : 'turun'} ${rp(Math.abs(x))}` : 'tetap'}</td></tr>; })}</tbody></table></div></Card>}</>}
        <p className="muted">Pinjaman, pelunasan, dan pindah saldo tidak dihitung sebagai pemasukan atau pengeluaran.</p><Mobile>{acts}</Mobile></>}
      {open && <FilterSheet f={f} custom={range === 'pilih' ? custom : { from, to }} close={() => setOpen(false)} apply={(nf, c) => { setF(nf); if (c.from !== from || c.to !== to) { setCustom(c); setRange('pilih'); } }} />}
    </Page>
  );
}
function FilterSheet({ f, custom, close, apply }: { f: typeof BLANK; custom: { from: string; to: string }; close: () => void; apply: (f: typeof BLANK, c: { from: string; to: string }) => void }) {
  const d = useData(); const [v, setV] = useState(f), [c, setC] = useState(custom); const all = (t: string): [string, string] => ['', t];
  return <Sheet title="Filter laporan" submit="Terapkan filter" onClose={close} onSubmit={async () => { apply(v, c.from <= c.to ? c : { from: c.to, to: c.from }); }} danger={{ text: 'Hapus filter', ask: 'Hapus semua filter?', run: async () => apply(BLANK, custom) }}>
    <Two><Field label="Dari" type="date" required value={c.from} onChange={(e) => e.target.value && setC({ ...c, from: e.target.value })} /><Field label="Sampai" type="date" required value={c.to} onChange={(e) => e.target.value && setC({ ...c, to: e.target.value })} /></Two>
    <Seg label="Untuk" value={v.kind} onChange={(kind) => setV({ ...v, kind })} options={[all('Semua'), ['personal', 'Pribadi'], ['business', 'Bisnis']]} /><Seg label="Jenis" value={v.type} onChange={(type) => setV({ ...v, type })} options={[all('Semua'), ['income', 'Masuk'], ['expense', 'Keluar']]} />
    <Pick label="Kategori atau bisnis" value={v.category} onChange={(category) => setV({ ...v, category })} options={[all('Semua'), ...d.categories.map((x) => x.name), ...d.businesses.map((x) => x.name)]} /><Pick label="Rekening" value={v.wallet} onChange={(wallet) => setV({ ...v, wallet })} options={[all('Semua rekening'), ...d.wallets.map((w) => [w.id, w.name] as [string, string])]} />
  </Sheet>;
}
