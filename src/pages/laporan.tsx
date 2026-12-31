import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { rp, short, signed } from '../lib/format.ts';
import { addDays, dateText, dayNumber, diffDays, HARI_PENDEK, periodOf, monthShort, shiftPeriod, shortDate, today, weekday, yearStart, type Period } from '../lib/dates.ts';
import { fetchAll, rpc, supabase } from '../lib/supabase.ts';
import { lajuBudget, perHari, terbesar } from '../lib/analitik.ts';
import { toExcel, transactionTable } from '../lib/export.ts';
import { laporanPdf } from '../lib/pdf.ts';
import type { Transaction } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { budgetLines, loadTransactions, sum, totals, useData, useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Empty, Failed, Field, Loading, Pick, Row, Seg, Two } from '../ui/kit.tsx';
import { Do, Grid, Mobile, Page, Trio, useForm } from '../ui/shell.tsx';
import { LaporanProduktivitas, tabelProduktivitas, useProduktivitas } from './laporan-produktivitas.tsx';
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

type Ringkas = Pick<Transaction, 'date' | 'type' | 'amount' | 'is_debt' | 'kind' | 'category' | 'wallet_account_id'>;
const UNGU = ['#24304b', '#3b2a75', '#5b3bb0', '#8b5cf6', '#c4b5fd'];

/** Budget dibanding hari yang sudah lewat. Hanya untuk bulan berjalan dan tanpa filter. */
function Laju({ rows }: { rows: Transaction[] }) {
  const d = useData(), l = budgetLines(d.categories, d.budgets, rows).filter((x) => x.budget > 0), budget = sum(l, (x) => x.budget), pakai = sum(l, (x) => x.used), x = lajuBudget(budget, pakai, d.period, today()); if (!x) return null;
  const [ket, warna, isi] = x.status === 'lewat' ? ['Lewat', 'text-down', 'bg-down'] : x.status === 'cepat' ? ['Terlalu cepat', 'text-warn', 'bg-warn'] : ['Aman', 'text-up', 'bg-accent'];
  return <Card title="Laju budget" action={<span className={`text-[13px] font-semibold ${warna}`}>{ket}</span>}><div className="mt-1 flex justify-between gap-3 text-sm"><span>Terpakai <b>{x.pct}%</b></span><span className="text-right text-muted">{rp(pakai)} dari {rp(budget)}</span></div>
    <div className="relative mb-6 mt-2 h-3 rounded bg-track"><div className={`h-3 rounded ${isi}`} style={{ width: `${Math.min(100, x.pct)}%` }} /><span aria-hidden="true" className="absolute -top-1 h-5 w-0.5 rounded bg-white" style={{ left: `${Math.min(99.5, x.jalan)}%` }} /><span className="absolute top-[18px] whitespace-nowrap text-xs text-muted" style={x.jalan < 20 ? { left: 0 } : x.jalan > 80 ? { right: 0 } : { left: `${x.jalan}%`, transform: 'translateX(-50%)' }}>Bulan berjalan {x.jalan}%</span></div>
    <p className="mt-7">{x.sisa < 0 ? <>Sudah lewat <b>{rp(-x.sisa)}</b> dari budget.</> : !x.sisaHari ? <>Hari terakhir. Sisa <b>{rp(x.sisa)}</b>.</> : <>Sisa {rp(x.sisa)} untuk {x.sisaHari} hari{x.perHari > 0 && <>, sekitar <b>{rp(x.perHari)}</b> per hari</>}.</>}</p></Card>;
}
/** Makin terang, makin banyak uang keluar. */
function KalenderUang({ rows, p, dari, sampai }: { rows: Transaction[]; p: Period; dari: string; sampai: string }) {
  const h = perHari(rows, p.start, p.end), puncak = [...h.hari.values()].sort((a, b) => b.n - a.n)[0], [pilih, setPilih] = useState<string | null>(null), hari = pilih && h.hari.has(pilih) ? pilih : puncak?.date; if (!hari) return null;
  const n = diffDays(p.end, p.start) + 1, x = h.hari.get(hari)!, kosong = (weekday(p.start) + 6) % 7;
  return <Card title="Pengeluaran per hari" action={<span className="muted">{p.label.replace(/ \d{4}( H)?$/, '')}</span>}><div className="mt-2 grid grid-cols-7 gap-1.5 text-center">{[1, 2, 3, 4, 5, 6, 0].map((k) => <span key={k} className="text-xs text-muted">{HARI_PENDEK[k]}</span>)}{Array.from({ length: kosong }, (_, i) => <span key={'k' + i} />)}
    {Array.from({ length: n }, (_, i) => addDays(p.start, i)).map((d) => { const t = h.tingkat(d), ada = h.hari.get(d), no = dayNumber(d, p.calendar); return ada ? <button key={d} type="button" aria-pressed={d === hari} aria-label={`${dateText(d, p.calendar)}, ${rp(ada.n)}`} onClick={() => setPilih(d)} className={`grid h-10 place-items-center rounded-[10px] text-sm font-semibold ${t === 4 ? 'text-bg' : 'text-white'} ${d === hari ? 'ring-2 ring-white ring-offset-2 ring-offset-card' : ''}`} style={{ background: UNGU[t] }}>{no}</button> : <span key={d} className={`grid h-10 place-items-center rounded-[10px] text-sm text-muted ${d < dari || d > sampai || d > today() ? 'opacity-60' : 'bg-line'}`}>{no}</span>; })}</div>
    <div aria-hidden="true" className="mt-3 flex items-center justify-end gap-1.5 text-[13px] text-muted">Tidak ada{UNGU.map((w) => <i key={w} className="h-3.5 w-3.5 rounded-[4px]" style={{ background: w }} />)}Banyak</div>
    <div aria-live="polite" className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-inset px-3.5 py-2.5"><span className="min-w-0 [overflow-wrap:anywhere]">{dateText(hari, p.calendar, true).replace(/ \d{4}( H)?$/, '')}<span className="muted block">{x.banyak} transaksi{x.besar && `, terbesar ${x.besar}`}</span></span><span className="shrink-0 font-semibold">{rp(x.n)}</span></div></Card>;
}
const Terbesar = ({ rows }: { rows: Transaction[] }) => { const f = useForm(), { settings } = useAuth(), l = terbesar(rows); return l.length < 2 ? null : <Card title="Pengeluaran terbesar">{l.map((x) => <Row key={x.id} label={`Ubah ${x.notes || x.category}`} onClick={() => f.open('transaksi', { id: x.id })} title={x.notes || x.category} sub={[shortDate(x.date, settings.calendar), x.kind === 'business' ? x.business ?? 'Bisnis' : x.category].join(', ')} right={rp(Number(x.amount))} />)}</Card>; };

/** Enam bulan terakhir: masuk, keluar, dan kekayaan bersih di akhir tiap bulan. */
function EnamBulan({ pass, tren, kaya }: { pass: (t: Ringkas) => boolean; tren: boolean; kaya: boolean }) {
  const { period } = useData(), bulan = useMemo(() => { const l = [period]; while (l.length < 6) l.unshift(shiftPeriod(l[0], -1)); return l; }, [period]);
  const q = useQuery(async () => {
    const [t, k] = await Promise.all([fetchAll<Ringkas>((a, b) => supabase.from('transactions').select('date,type,amount,is_debt,kind,category,wallet_account_id').gte('date', bulan[0].start).lte('date', bulan[5].end).order('date').order('id').range(a, b)),
      rpc<{ tanggal: string; jumlah: number }[]>('laporan_kekayaan', { p_tanggal: [...bulan.slice(0, 5).map((b) => b.end), '2100-12-31'] }).catch(() => [])]); // belum terpasang di server lama
    return { t, k };
  }, [bulan[0].start]);
  if (!q.data) return null;
  const b = bulan.map((p) => ({ p, ...totals(q.data!.t.filter((t) => t.date >= p.start && t.date <= p.end && pass(t)) as Transaction[]) })), awal = b.findIndex((x) => x.masuk || x.keluar), isi = awal < 0 ? [] : b.slice(awal), top = Math.max(1, ...isi.flatMap((x) => [x.masuk, x.keluar]));
  const w = bulan.map((p, i) => ({ p, n: q.data!.k.find((x) => x.tanggal === (i < 5 ? p.end : '2100-12-31'))?.jumlah })).filter((x): x is { p: Period; n: number } => x.n !== undefined).map((x) => ({ ...x, n: Number(x.n) }));
  const lo = Math.min(0, ...w.map((x) => x.n)) < 0 ? Math.min(...w.map((x) => x.n)) : Math.min(...w.map((x) => x.n)) * 0.8, hi = Math.max(...w.map((x) => x.n)), X = (i: number) => 18 + (i * 281) / Math.max(1, w.length - 1), Y = (n: number) => 100 - (hi === lo ? 0.5 : (n - lo) / (hi - lo)) * 84, akhir = w.at(-1)?.n ?? 0, selisih = akhir - (w[0]?.n ?? 0);
  return <>
    {tren && isi.length > 1 && <Card title={isi.length === 6 ? 'Enam bulan terakhir' : `${isi.length} bulan terakhir`} action={<span className="flex gap-3.5 text-[13px] text-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-up" />Masuk</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#8b5cf6]" />Keluar</span></span>}><ul className="mt-3 flex">{isi.map((x) => <li key={x.p.start} aria-label={`${x.p.label}: masuk ${rp(x.masuk)}, keluar ${rp(x.keluar)}`} className="min-w-0 flex-1 text-center"><div aria-hidden="true" className="flex h-[130px] items-end justify-center gap-0.5 border-b border-edge"><div className="w-[15px] rounded-t bg-up" style={{ height: `${(x.masuk * 100) / top}%` }} /><div className="w-[15px] rounded-t bg-[#8b5cf6]" style={{ height: `${(x.keluar * 100) / top}%` }} /></div><div aria-hidden="true" className="pt-2 text-[11px] leading-[16px] text-muted"><span className="text-xs font-semibold text-ink">{monthShort(x.p.start, x.p.calendar)}</span><br />+{short(x.masuk)}<br />−{short(x.keluar)}</div></li>)}</ul></Card>}
    {kaya && w.length > 1 && <Card title="Kekayaan bersih"><div className="text-xl font-bold leading-8">{rp(akhir)}</div><div className="muted">{selisih ? `${selisih > 0 ? 'Naik' : 'Turun'} ${rp(Math.abs(selisih))}` : 'Tidak berubah'} sejak akhir {w[0].p.label}</div>
      <svg viewBox="0 0 317 106" className="mt-2 max-h-[190px] w-full" role="img" aria-label={`Kekayaan bersih: ${w.map((x) => `${monthShort(x.p.start, x.p.calendar)} ${rp(x.n)}`).join(', ')}`}><path d={`M${X(0)},104 ${w.map((x, i) => `L${X(i)},${Y(x.n)}`).join(' ')} L${X(w.length - 1)},104Z`} fill="#a78bfa" opacity=".12" /><line x1="6" x2="311" y1="104" y2="104" stroke="#3a4867" /><polyline points={w.map((x, i) => `${X(i)},${Y(x.n)}`).join(' ')} fill="none" stroke="#a78bfa" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />{w.map((x, i) => <circle key={x.p.start} cx={X(i)} cy={Y(x.n)} r={i === w.length - 1 ? 5 : 3.5} fill="#a78bfa" stroke="#151e33" strokeWidth="2" />)}</svg>
      <div aria-hidden="true" className="flex justify-between text-center text-[11px] leading-4 text-muted">{w.map((x) => <span key={x.p.start}><span className="text-xs">{monthShort(x.p.start, x.p.calendar)}</span><br />{x.n < 0 ? '−' : ''}{short(Math.abs(x.n))}</span>)}</div><p className="muted mt-2">Isi rekening ditambah piutang, dikurangi hutang.</p></Card>}
  </>;
}

export function Laporan() {
  const [params, setParams] = useSearchParams(), prod = params.get('bagian') === 'produktivitas', q = useProduktivitas(prod), { settings } = useAuth(), toast = useToast(), hari = today();
  const seg = <div className="lg:max-w-[420px]"><Seg label="Bagian laporan" value={prod ? 'prod' : 'uang'} onChange={(v) => setParams(v === 'prod' ? { bagian: 'produktivitas' } : {}, { replace: true })} options={[['uang', 'Keuangan'], ['prod', 'Produktivitas']]} /></div>;
  if (!prod) return <LaporanUang seg={seg} />;
  const unduh = <Do className="btn-2" run={async () => { if (!q.data) return; const t = tabelProduktivitas(q.data).filter((x) => x.rows.length); if (!t.length) { toast('Belum ada data untuk diunduh.', true); return; } try { await toExcel(`produktivitas-${hari}`, t); } catch { toast('Berkas gagal dibuat. Coba lagi.', true); } }}>Unduh Excel</Do>;
  return <Page title="Laporan" sub={dateText(hari, settings.calendar, true)} back="/lainnya" actions={unduh}>{seg}<LaporanProduktivitas q={q} /><Mobile>{unduh}</Mobile></Page>;
}
const persen = (t: { masuk: number; selisih: number }) => `${Math.round((t.selisih * 100) / t.masuk)}%`.replace('-', '−');
const bulatkan = (n: number) => Math.round(n / 100) * 100, hariN = (a: string, b: string) => Math.max(1, diffDays(b, a) + 1);
const Angka = ({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'down' }) => <section className="card"><div className="text-sm text-muted">{label}</div><div className={`text-xl font-bold leading-8 ${tone ? 'text-down' : ''}`}>{value}</div><div className="muted">{sub}</div></section>;
function LaporanUang({ seg }: { seg: ReactNode }) {
  const d = useData(), { settings, profile } = useAuth(), toast = useToast(); const cal = settings.calendar, now = d.period, prev = shiftPeriod(now, -1), year = yearStart(today(), cal);
  const [range, setRange] = useState<Range>('ini'), [custom, setCustom] = useState({ from: now.start, to: today() }), [f, setF] = useState(BLANK), [open, setOpen] = useState(false);
  const [from, to, bFrom, bTo, bLabel] = useMemo((): [string, string, string, string, string] => {
    if (range === 'ini') return [now.start, today(), prev.start, prev.end, 'Bulan lalu'];
    if (range === 'lalu') { const p = shiftPeriod(prev, -1); return [prev.start, prev.end, p.start, p.end, 'Bulan sebelumnya']; }
    if (range === 'tahun') { const end = addDays(year, -1); return [year, today(), yearStart(end, cal), end, 'Tahun lalu']; }
    const n = diffDays(custom.to, custom.from) + 1; return [custom.from, custom.to, addDays(custom.from, -n), addDays(custom.from, -1), 'Periode sebelumnya'];
  }, [range, now.start, custom, year]); // eslint-disable-line
  const q = useQuery(async () => { const [a, b] = await Promise.all([loadTransactions(from, to), loadTransactions(bFrom, bTo)]); return { a, b }; }, [from, to, bFrom, bTo]);
  const pass = (t: Ringkas) => (!f.kind || t.kind === f.kind) && (!f.type || t.type === f.type) && (!f.category || t.category === f.category) && (!f.wallet || t.wallet_account_id === f.wallet);
  const rows = (q.data?.a ?? []).filter(pass), old = (q.data?.b ?? []).filter(pass), t = totals(rows), o = totals(old), cats = [...byCategory(rows)].sort((a, b) => b[1] - a[1]), was = byCategory(old), filtered = Object.values(f).some(Boolean);
  const bars = buckets(rows, from, to, cal), top = Math.max(1, ...bars.flatMap((b) => [b.masuk, b.keluar])), label = `${dateText(from, cal)} sampai ${dateText(to, cal)}`, file = `laporan-${from}-${to}`;
  const tanggal = (s: string) => (cal === 'hijri' ? dateText(s, cal) : `${shortDate(s)} ${s.slice(0, 4)}`);
  const names = [...new Set([...cats.map((c) => c[0]), ...was.keys()])];
  const guard = (fn: () => Promise<void>) => async () => { if (!rows.length) { toast('Belum ada transaksi untuk diunduh.', true); return; } try { await fn(); } catch { toast('Berkas gagal dibuat. Coba lagi.', true); } };
  const acts = <><Do className="btn-2" run={guard(() => toExcel(file, [transactionTable(rows, d.walletName), { name: 'Per kategori', head: ['Kategori', 'Keluar'], rows: cats }]))}>Unduh Excel</Do><Do className="btn-2" run={guard(() => laporanPdf({ file, nama: profile?.full_name || profile?.email || '', rentang: label, dibuat: dateText(today(), cal), saring: [f.kind && (f.kind === 'business' ? 'Bisnis' : 'Pribadi'), f.type && (f.type === 'income' ? 'Uang masuk' : 'Uang keluar'), f.category, f.wallet && d.walletName(f.wallet)].filter(Boolean).join(', '), masuk: t.masuk, keluar: t.keluar, lalu: { label: bLabel, masuk: o.masuk, keluar: o.keluar }, batang: bars, kategori: cats, banding: names.map((n) => [n, was.get(n) ?? 0, cats.find((c) => c[0] === n)?.[1] ?? 0]), transaksi: ((x) => ({ ...x, rows: x.rows.map((r) => [tanggal(String(r[0])), ...r.slice(1)]) }))(transactionTable(rows, d.walletName)) }))}>Unduh PDF</Do></>;
  return (
    <Page title="Laporan" sub={label} back="/lainnya" actions={acts}>
      {seg}
      <div className="flex gap-2.5"><div className="min-w-0 flex-1 lg:max-w-[420px]"><Seg label="Rentang" value={range} onChange={(v) => (v === 'pilih' ? setOpen(true) : setRange(v))} options={[['ini', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['tahun', 'Tahun ini'], ...(range === 'pilih' ? [['pilih', 'Pilihan'] as const] : [])]} /></div><button type="button" className="btn-2 px-4 text-[15px]" onClick={() => setOpen(true)}>Filter{filtered && <span className="h-2 w-2 rounded-full bg-accent"><span className="sr-only">aktif</span></span>}</button></div>
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <>
        <Trio main={{ label: 'Selisih', value: signed(t.selisih), tone: t.selisih < 0 ? 'down' : 'up', sub: `${bLabel} ${signed(o.selisih)}` }} a={{ label: 'Masuk', value: rp(t.masuk), tone: 'up', sub: `${bLabel} ${rp(o.masuk)}` }} b={{ label: 'Keluar', value: rp(t.keluar), tone: 'down', sub: `${bLabel} ${rp(o.keluar)}` }} />
        {!rows.length ? <Card><Empty>Belum ada transaksi di rentang ini.</Empty></Card> : <>
          {range === 'ini' && !filtered && <Laju rows={rows} />}
          {t.keluar > 0 && <div className="grid grid-cols-2 gap-2.5 lg:gap-5">{t.masuk > 0 && <Angka label="Tersisa" value={persen(t)} tone={t.selisih < 0 ? 'down' : undefined} sub={`dari uang masuk${o.masuk > 0 ? `, ${bLabel.toLowerCase()} ${persen(o)}` : ''}`} />}<Angka label="Rata-rata per hari" value={rp(bulatkan(t.keluar / hariN(from, to)))} sub={o.keluar > 0 ? `${bLabel.toLowerCase()} ${rp(bulatkan(o.keluar / hariN(bFrom, bTo)))}` : 'uang keluar'} /></div>}
          <Grid>
            <KalenderUang key={from + to} rows={rows} p={periodOf(to, cal)} dari={from} sampai={to} />
            <div className="flex flex-col gap-3 lg:gap-5"><Terbesar rows={rows} />
            <Card title="Ke mana uang keluar">{cats.length ? <div className="flex flex-col gap-3 pt-1">{cats.map(([n, v]) => <Bar key={n} thick name={n} right={<span className="font-semibold text-ink">{rp(v)}</span>} pct={(v * 100) / cats[0][1]} />)}</div> : <Empty>Belum ada pengeluaran.</Empty>}</Card></div>
          </Grid>
          <Grid>
            <Card title="Masuk dan keluar" action={<span className="flex gap-3.5 text-[13px] text-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-up" />Masuk</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#8b5cf6]" />Keluar</span></span>}>
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Grafik masuk dan keluar, bisa digeser"><ul className="mt-3 flex min-w-full gap-2">{bars.map((b) => <li key={b.from} className="min-w-[52px] flex-1 text-center"><div aria-hidden="true" className="flex h-[170px] items-end justify-center gap-1.5 border-b border-edge"><div className="w-6 rounded-t bg-up" style={{ height: `${(b.masuk * 100) / top}%` }} /><div className="w-6 rounded-t bg-[#8b5cf6]" style={{ height: `${(b.keluar * 100) / top}%` }} /></div><div className="pt-2 text-xs leading-[17px] text-muted">{b.label}<br />+{short(b.masuk)}<br />−{short(b.keluar)}</div></li>)}</ul></div>
            </Card>
            <div className="flex flex-col gap-3 lg:gap-5"><EnamBulan pass={pass} tren={range !== 'tahun'} kaya={!filtered} /></div>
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
