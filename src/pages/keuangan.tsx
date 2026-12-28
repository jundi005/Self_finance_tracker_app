import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { errorText, fetchAll, rpc, supabase } from '../lib/supabase.ts';
import { digits, rp, signed } from '../lib/format.ts';
import { dateText, dayLabel, diffDays, dueText, periodOf, shiftPeriod, shortDate, today, type Period } from '../lib/dates.ts';
import { APK, apkLama } from '../lib/tanya.ts';
import type { Budget, Debt, Payment, Transaction } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { budgetLines, loadTransactions, sum, totals, useData, useQuery } from '../state/data.tsx';
import { useAlerts } from '../state/alerts.ts';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Check, Empty, Failed, Icon, Loading, Money, MoneyField, Row, Seg, Stat } from '../ui/kit.tsx';
import { Do, Grid, Mobile, Page, Trio, useForm } from '../ui/shell.tsx';
import { KINDS } from '../ui/forms.tsx';
import { useTasks } from './produktivitas.tsx';

const effect = (t: Transaction) => (t.type === 'income' ? t.amount : -t.amount);

export function PeriodPicker({ period, onChange, future }: { period: Period; onChange: (p: Period) => void; future?: boolean }) {
  const now = periodOf(today(), period.calendar), last = period.start >= now.start && !future;
  return <div className="flex min-h-[46px] items-center justify-between rounded-[14px] bg-soft lg:w-fit"><button type="button" aria-label="Bulan sebelumnya" className="grid h-11 w-10 place-items-center" onClick={() => onChange(shiftPeriod(period, -1))}><Icon name="back" size={18} /></button><span className="min-w-[112px] text-center text-sm" aria-live="polite">{period.label}</span><button type="button" aria-label="Bulan berikutnya" disabled={last} className="grid h-11 w-10 place-items-center disabled:opacity-30" onClick={() => onChange(shiftPeriod(period, 1))}><Icon name="next" size={18} /></button></div>;
}

export function Beranda() {
  const { profile, settings } = useAuth(), d = useData(), form = useForm(), alerts = useAlerts().filter((a) => a.key !== 'titipan'), tasks = useTasks();
  const q = useQuery(() => loadTransactions(d.period.start, d.period.end), [d.period.start, d.period.end]);
  const latest = useQuery(async () => { const { data, error } = await supabase.from('transactions').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }).limit(5); if (error) throw error; return data as Transaction[]; }, []);
  const rows = q.data ?? [], t = totals(rows), lines = budgetLines(d.categories, d.budgets, rows).filter((l) => l.budget > 0);
  const budget = sum(lines, (l) => l.budget), left = budget - sum(lines, (l) => l.used), over = lines.filter((l) => l.used > l.budget), days = diffDays(d.period.end, today());
  const isNew = latest.data?.length === 0, todo = tasks.today;
  const open = (x: { on: boolean }[]) => x.filter((y) => !y.on).length, rest = [[open(tasks.freeWeek), 'rutinitas pekan ini'], [open(tasks.freeMonth), 'rutinitas bulan ini']].filter((x) => x[0]).map((x) => x.join(' ')).join(' dan ');
  const name = profile?.full_name?.split(' ')[0];
  return (
    <Page title={`Assalamu’alaikum${name ? ', ' + name : ''}`} sub={dateText(today(), settings.calendar, true)}>
      {apkLama() && <Link to="/unduh" className="card block text-ink"><Row title={`Aplikasi Android versi ${APK.nama} tersedia`} sub="Pasang di atas yang lama, lalu masuk sekali lagi. Data tidak hilang" right={<span className="text-link">Perbarui</span>} /></Link>}
      {(q.failed || latest.failed) && <Failed retry={() => { q.retry(); latest.retry(); }} />}
      <Grid>
        <section className="rounded-[20px] bg-hero px-[18px] py-4 lg:p-[22px]">
          <div className="text-sm text-[#ede9fe]">Total saldo dari {d.open.length} rekening</div>
          <div className="text-[34px] font-bold leading-[42px] tracking-tight lg:text-[40px] lg:leading-[50px]">{rp(d.saldo)}</div>
          {d.titipan > 0 && <Link to="/titipan" className="-my-1 inline-flex min-h-[32px] items-center text-[13px] text-[#ded5fb]">Di luar titipan {rp(d.titipan)}</Link>}
          <dl className="mt-2.5 flex flex-wrap gap-x-6 gap-y-2 text-sm"><div><dt className="text-[#ede9fe]">Masuk bulan ini</dt><dd className="font-bold">{q.data ? signed(t.masuk) : '…'}</dd></div><div><dt className="text-[#ede9fe]">Keluar bulan ini</dt><dd className="font-bold">{q.data ? signed(-t.keluar) : '…'}</dd></div></dl>
          {d.open.length > 0 && <dl className="mt-4 hidden flex-wrap gap-x-7 gap-y-2 border-t border-[#8b5cf6] pt-3.5 text-sm lg:flex">{d.open.slice(0, 5).map((w) => <div key={w.id}><dt>{w.name}</dt><dd className="font-bold">{rp(w.balance)}</dd></div>)}</dl>}
        </section>
        {isNew ? (
          <Card title="Siapkan akun Anda">
            <Row title="Buat rekening" sub={d.open.length ? 'Sudah selesai' : 'Tempat uang Anda disimpan'} right={d.open.length ? <span className="text-up">Selesai</span> : <span className="text-link">Buat</span>} onClick={d.open.length ? undefined : () => form.open('rekening')} />
            <Link to="/budget" className="block text-ink"><Row title="Atur budget" sub="Batas belanja per kategori" right={budget ? <span className="text-up">Selesai</span> : <span className="text-link">Atur</span>} /></Link>
            <Row title="Catat transaksi pertama" sub="Cukup nominal dan kategori" right={<span className="text-link">Catat</span>} onClick={() => form.open('transaksi')} />
          </Card>
        ) : budget > 0 ? (
          <Card title={left < 0 ? `Budget lewat ${rp(-left)}` : `Sisa budget ${rp(left)}`} action={<span className="muted">{days === 0 ? 'Hari terakhir' : `${days} hari lagi`}</span>}>
            <div className="lg:hidden"><Bar pct={((budget - left) * 100) / budget} over={left < 0} />{over.length ? <Link to="/budget" className="text-[13px] text-down">{over.map((l) => `${l.name} lewat ${rp(l.used - l.budget)}`).join(', ')}</Link> : <div className="muted">Semua kategori masih dalam budget</div>}</div>
            <div className="hidden flex-col gap-2 lg:flex">{[...lines].sort((a, b) => b.used / b.budget - a.used / a.budget).slice(0, 5).map((l) => <Bar key={l.id} name={l.name} right={l.used > l.budget ? `lewat ${rp(l.used - l.budget)}` : `sisa ${rp(l.budget - l.used)}`} pct={(l.used * 100) / l.budget} over={l.used > l.budget} />)}</div>
          </Card>
        ) : <Card title="Budget bulan ini"><Empty action={<Link to="/budget" className="btn-text">Atur budget</Link>}>Belum ada budget untuk {d.period.label}.</Empty></Card>}
        <div className="lg:order-1"><Card title={todo.length ? `Hari ini, ${todo.filter((x) => x.on).length} dari ${todo.length} selesai` : 'Hari ini'} action={<Link to="/produktivitas" className="py-1.5 text-[13px]">Lihat semua</Link>}>
          {tasks.failed ? <Failed retry={tasks.retry} /> : todo.length ? [...todo].sort((a, b) => Number(a.on) - Number(b.on)).slice(0, 4).map((x) => <Check key={x.key} on={x.on} title={x.title} right={x.right} onToggle={x.toggle} />) : <Empty>Tidak ada rutinitas atau tugas untuk hari ini.</Empty>}
          {rest && <Link to="/produktivitas" className="mt-1 block border-t border-line pt-2.5 text-[13px] text-muted">{rest} belum selesai</Link>}
        </Card></div>
        <Card title="Transaksi terakhir" action={<Link to="/transaksi" className="py-1.5 text-[13px]">Lihat semua</Link>}>
          {latest.data?.length ? latest.data.map((x) => <TrxRow key={x.id} t={x} />) : latest.data ? <Empty>Belum ada transaksi. Tekan tombol Catat transaksi untuk mencatat yang pertama.</Empty> : <Loading />}
        </Card>
        {alerts.length > 0 && <Card title="Yang perlu diperhatikan" className="lg:order-2 lg:col-span-2">{alerts.slice(0, 5).map((a) => <Link key={a.key} to={a.to} className="block text-ink"><Row title={a.title} sub={a.sub} right={<span className="text-muted"><Icon name="next" size={18} /></span>} /></Link>)}</Card>}
      </Grid>
    </Page>
  );
}

function TrxRow({ t, noDate }: { t: Transaction; noDate?: boolean }) {
  const d = useData(), form = useForm(), { settings } = useAuth();
  const label = t.is_debt ? 'Hutang piutang' : t.category;
  return <Row title={t.notes || label} sub={[label, d.walletName(t.wallet_account_id), noDate ? '' : shortDate(t.date, settings.calendar)].filter(Boolean).join(', ')} right={<Money n={effect(t)} />} onClick={() => form.open('transaksi', { id: t.id })} />;
}

export function Transaksi() {
  const d = useData(), form = useForm(), { settings } = useAuth();
  const [period, setPeriod] = useState(d.period), [f, setF] = useState<'semua' | 'personal' | 'business'>('semua'), [s, setS] = useState(''), [show, setShow] = useState(100);
  const q = useQuery(() => loadTransactions(period.start, period.end), [period.start, period.end]);
  const rows = useMemo(() => (q.data ?? []).filter((t) => (f === 'semua' || t.kind === f) && `${t.notes} ${t.category} ${d.walletName(t.wallet_account_id)}`.toLowerCase().includes(s.trim().toLowerCase())), [q.data, f, s, d]);
  const t = totals(rows), page = rows.slice(0, show);
  const days = [...page.reduce((m, r) => m.set(r.date, [...(m.get(r.date) ?? []), r]), new Map<string, Transaction[]>())];
  const more = rows.length > show && <button type="button" className="btn-2" onClick={() => setShow(show + 100)}>Tampilkan lebih banyak</button>;
  return (
    <Page title="Transaksi" side={<div className="lg:hidden"><PeriodPicker period={period} onChange={setPeriod} /></div>} actions={<><PeriodPicker period={period} onChange={setPeriod} />{d.extra && <Link to="/impor" className="btn-2">Impor</Link>}<Link to="/laporan" className="btn-2">Ekspor</Link></>}>
      <div className="flex flex-col gap-3 lg:flex-row-reverse"><input type="search" aria-label="Cari transaksi" placeholder="Cari catatan, kategori, atau rekening" value={s} onChange={(e) => setS(e.target.value)} className="field lg:flex-1" /><div className="lg:w-[360px]"><Seg label="Tampilkan" value={f} onChange={setF} options={[['semua', 'Semua'], ['personal', 'Pribadi'], ['business', 'Bisnis']]} /></div></div>
      <div className="card flex flex-wrap justify-between gap-x-5 gap-y-2 lg:hidden">{([['Masuk', rp(t.masuk), 'text-up'], ['Keluar', rp(t.keluar), 'text-down'], ['Selisih', signed(t.selisih), '']] as const).map(([l, v, c]) => <div key={l}><div className="muted">{l}</div><div className={`text-[15px] font-semibold ${c}`}>{q.data ? v : '…'}</div></div>)}</div>
      <div className="hidden lg:block"><Grid cols={3}><Stat label="Masuk" value={signed(t.masuk)} tone="up" /><Stat label="Keluar" value={signed(-t.keluar)} tone="down" /><Stat label="Selisih" value={signed(t.selisih)} /></Grid></div>
      {f === 'business' && q.data && <Card title="Profit per bisnis">{bizLines(rows).map((b) => <Row key={b.name} title={b.name} sub={`Masuk ${rp(b.masuk)}, keluar ${rp(b.keluar)}`} right={<Money n={b.selisih} />} />)}{!rows.length && <Empty>Belum ada transaksi bisnis di {period.label}.</Empty>}</Card>}
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : !rows.length ? <Card><Empty action={!s && <button type="button" className="btn-text" onClick={() => form.open('transaksi')}>Catat transaksi</button>}>{s ? 'Tidak ada transaksi yang cocok.' : `Belum ada transaksi di ${period.label}.`}</Empty></Card> : <>
        <div className="flex flex-col gap-3 lg:hidden">{days.map(([date, list]) => <section key={date}><div className="flex justify-between px-1 pb-1.5 text-[13px] text-muted"><h2 className="font-normal">{dayLabel(date, settings.calendar)}</h2><span>{signed(sum(list.filter((x) => !x.is_debt), effect))}</span></div><div className="card py-1">{list.map((x) => <TrxRow key={x.id} t={x} noDate />)}</div></section>)}{more}</div>
        <div className="card hidden overflow-x-auto lg:block">
          <table className="t"><thead><tr><th scope="col">Tanggal</th><th scope="col">Catatan</th><th scope="col">Kategori</th><th scope="col">Untuk</th><th scope="col">Rekening</th><th scope="col" className="text-right">Nominal</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>{page.map((x) => <tr key={x.id}><td className="whitespace-nowrap text-muted">{shortDate(x.date, settings.calendar)}</td><td className="font-semibold [overflow-wrap:anywhere]">{x.notes || '–'}</td><td>{x.is_debt ? 'Hutang piutang' : x.kind === 'business' ? (x.type === 'income' ? 'Pemasukan' : 'Pengeluaran') : x.category}</td><td>{x.business ?? 'Pribadi'}</td><td>{d.walletName(x.wallet_account_id)}</td><td className="text-right font-semibold"><Money n={effect(x)} /></td><td className="text-right"><button type="button" aria-label={`Ubah ${x.notes || x.category}`} className="btn-text text-sm" onClick={() => form.open('transaksi', { id: x.id })}>Ubah</button></td></tr>)}</tbody></table>
          <div className="flex flex-col gap-3 pt-3"><span className="text-sm text-muted">{rows.length} transaksi di {period.label}</span>{more}</div>
        </div></>}
    </Page>
  );
}
export function bizLines(rows: Transaction[], names: string[] = []) {
  const all = [...new Set([...names, ...rows.filter((r) => r.kind === 'business').map((r) => r.business!)])];
  return all.map((name) => ({ name, ...totals(rows.filter((r) => r.kind === 'business' && r.business === name)) })).sort((a, b) => b.selisih - a.selisih);
}

export function Rekening() {
  const d = useData(), form = useForm(), { settings } = useAuth(), [nm, setNm] = useState(10);
  const moves = useQuery(async () => { const { data, error } = await supabase.from('wallet_transfers').select('*').order('created_at', { ascending: false }).limit(nm + 1); if (error) throw error; return data as { id: string; from_account_id: string; to_account_id: string; amount: number; date: string | null; created_at: string }[]; }, [nm]);
  const total = d.saldo, debt = (t: Debt['type']) => sum(d.debts.filter((x) => x.type === t), (x) => Number(x.remaining_amount)), archived = d.wallets.filter((w) => w.is_archived);
  const acts = <><button type="button" className="btn" onClick={() => form.open('pindah')}>Pindah saldo</button><button type="button" className="btn-2" onClick={() => form.open('rekening')}>Tambah rekening</button></>;
  const toast = useToast();
  return (
    <Page title="Rekening" sub={`Total saldo ${rp(total)}${d.titipan > 0 ? `, di luar titipan ${rp(d.titipan)}` : ''}`} back="/lainnya" actions={acts}>
      {!d.open.length && <Card><Empty>Belum ada rekening. Tambahkan tempat uang Anda disimpan, misalnya Tunai atau Bank.</Empty></Card>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">{d.open.map((w) => <Link key={w.id} to={`/rekening/${w.id}`} className="card flex items-center justify-between gap-3 text-ink lg:block"><div><div className="font-semibold [overflow-wrap:anywhere]">{w.name}</div><div className="muted">{KINDS.find((k) => k[0] === w.kind)?.[1] ?? 'Rekening'}</div></div><div className={`whitespace-nowrap text-lg font-bold lg:mt-3 lg:text-[25px] lg:leading-8 ${w.balance < 0 ? 'text-down' : ''}`}>{rp(w.balance)}</div></Link>)}</div>
      <Mobile>{acts}</Mobile>
      <Grid>
        <Card title={`Kekayaan bersih ${rp(total + debt('receivable') - debt('payable'))}`}><Row title="Total saldo" sub={d.titipan > 0 ? 'Semua rekening aktif, di luar titipan' : 'Semua rekening aktif'} right={rp(total)} /><Row title="Piutang" sub="Akan diterima" right={<Money n={debt('receivable')} />} /><Row title="Hutang" sub="Harus dibayar" right={<Money n={-debt('payable')} />} /></Card>
        <Card title="Riwayat pindah saldo">{moves.failed ? <Failed retry={moves.retry} /> : !moves.data ? <Loading /> : moves.data.length ? <>{moves.data.slice(0, nm).map((m) => <Row key={m.id} title={`${d.walletName(m.from_account_id)} ke ${d.walletName(m.to_account_id)}`} sub={dateText(m.date ?? m.created_at, settings.calendar)} right={<span className="flex items-center gap-3">{rp(m.amount)}<Do className="btn-text text-sm font-normal text-down" confirm="Batalkan pindah saldo ini? Saldo kedua rekening dikembalikan." run={async () => { try { await rpc('delete_transfer', { p_id: m.id }); await d.reload(); toast('Pindah saldo dibatalkan.'); } catch (e) { toast(errorText(e), true); } }}>Batalkan</Do></span>} />)}{moves.data.length > nm && <button type="button" className="btn-2 mt-2 w-full" onClick={() => setNm(nm + 50)}>Tampilkan lebih banyak</button>}</> : <Empty>Belum ada.</Empty>}</Card>
      </Grid>
      {archived.length > 0 && <Card title="Rekening diarsipkan">{archived.map((w) => <Link key={w.id} to={`/rekening/${w.id}`} className="block text-ink"><Row title={w.name} right={rp(w.balance)} /></Link>)}</Card>}
    </Page>
  );
}

interface Mutation { id: string; title: string; detail: string; amount: number; date: string; source: string; created_at: string }
export function DetailRekening() {
  const { id } = useParams(), d = useData(), form = useForm(), toast = useToast(), nav = useNavigate(), { settings } = useAuth();
  const w = d.wallets.find((x) => x.id === id); const [n, setN] = useState(50);
  const q = useQuery(async () => { const { data, error } = await supabase.from('wallet_mutations').select('*').eq('wallet_account_id', id).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(n + 1); if (error) throw error; return data as Mutation[]; }, [id, n]);
  const month = useQuery(() => fetchAll<{ amount: number }>((a, b) => supabase.from('wallet_mutations').select('amount').eq('wallet_account_id', id).neq('source', 'tabungan').gte('date', d.period.start).lte('date', d.period.end).order('id').range(a, b)), [id, d.period.start]);
  if (!w) return <Page title="Rekening" back="/rekening"><Card><Empty action={<Link to="/rekening" className="btn-text">Lihat semua rekening</Link>}>Rekening tidak ditemukan.</Empty></Card></Page>;
  const archive = async () => { const { error } = await supabase.from('wallet_accounts').update({ is_archived: !w.is_archived }).eq('id', w.id).select().single(); if (error) { toast(errorText(error), true); return; } await d.reload(); toast(w.is_archived ? 'Rekening aktif lagi.' : 'Rekening diarsipkan.'); if (!w.is_archived) nav('/rekening'); };
  const ask = w.is_archived ? undefined : `Arsipkan ${w.name}? ${w.balance ? `Saldonya ${rp(w.balance)} tidak lagi masuk total. ` : ''}Riwayatnya tetap tersimpan.`;
  const acts = <><button type="button" className="btn" onClick={() => form.open('pindah', { id: w.id })}>Pindah saldo</button><button type="button" className="btn-2" onClick={() => form.open('rekening', { id: w.id })}>Ubah rekening</button></>;
  const list = q.data?.slice(0, n) ?? [];
  return (
    <Page title={w.name} sub={w.is_archived ? 'Diarsipkan' : KINDS.find((k) => k[0] === w.kind)?.[1]} back="/rekening" actions={<>{!w.is_archived && acts}<Do className="btn-2" run={archive} confirm={ask}>{w.is_archived ? 'Aktifkan lagi' : 'Arsipkan'}</Do></>}>
      <Trio main={{ label: 'Saldo', value: rp(w.balance) }} a={{ label: 'Masuk bulan ini', value: month.data ? rp(sum(month.data.filter((x) => x.amount > 0), (x) => Number(x.amount))) : '…', tone: 'up' }} b={{ label: 'Keluar bulan ini', value: month.data ? rp(-sum(month.data.filter((x) => x.amount < 0), (x) => Number(x.amount))) : '…', tone: 'down' }} />
      {!w.is_archived && <Mobile>{acts}</Mobile>}
      <Card title="Mutasi terakhir">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : list.length ? list.map((m) => <Row key={m.id + m.amount} title={m.title} sub={[dayLabel(m.date, settings.calendar), ['transaksi', 'titipan'].includes(m.source) && m.detail !== m.title ? (m.detail === 'Debt' ? 'Hutang piutang' : m.detail) : ''].filter(Boolean).join(', ')} right={m.source === 'tabungan' ? <span className="text-muted"><span aria-hidden="true">•••</span><span className="sr-only">Jumlah disembunyikan</span></span> : <Money n={Number(m.amount)} />} onClick={m.source === 'tabungan' ? () => nav('/tabungan') : m.source === 'transaksi' ? () => form.open('transaksi', { id: m.id }) : m.source === 'titipan' ? () => form.open('titipan-ubah', { id: m.id }) : undefined} />) : <Empty>Belum ada mutasi.</Empty>}
        {(q.data?.length ?? 0) > n && <button type="button" className="btn-2 mt-2 w-full" onClick={() => setN(n + 50)}>Tampilkan lebih banyak</button>}</Card>
      <Do className="btn-danger lg:hidden" run={archive} confirm={ask}>{w.is_archived ? 'Aktifkan lagi' : 'Arsipkan rekening'}</Do>
    </Page>
  );
}

export function Hutang() {
  const d = useData(), form = useForm(), toast = useToast(), { settings } = useAuth(); const [done, setDone] = useState(false), [np, setNp] = useState(50);
  const q = useQuery(async () => { const { data, error } = await supabase.from('debt_payments').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }).limit(np + 1); if (error) throw error; return data as Payment[]; }, [np]);
  const live = d.debts.filter((x) => x.remaining_amount > 0), paid = d.debts.filter((x) => x.remaining_amount <= 0);
  const tot = (t: Debt['type']) => sum(live.filter((x) => x.type === t), (x) => Number(x.remaining_amount)), ppl = (t: Debt['type']) => new Set(live.filter((x) => x.type === t).map((x) => x.person_name)).size;
  const add = <button type="button" className="btn" onClick={() => form.open('hutang')}><span>Tambah<span className="lg:sr-only"> hutang atau piutang</span></span></button>;
  const item = (x: Debt) => { const n = x.due_date ? diffDays(x.due_date, today()) : 99, mine = x.type === 'payable', pct = Math.round(((x.amount - x.remaining_amount) * 100) / x.amount);
    return <section key={x.id} className="card flex flex-col gap-2.5"><div className="flex justify-between gap-3"><div className="min-w-0"><h2 className="text-base [overflow-wrap:anywhere]">{x.person_name}</h2><div className="muted [overflow-wrap:anywhere]">{mine ? 'Hutang saya' : 'Piutang saya'}{x.notes ? `, ${x.notes}` : ''}</div></div><div className="shrink-0 text-right"><div className="text-base font-semibold">{x.remaining_amount > 0 ? rp(x.remaining_amount) : 'Lunas'}</div><div className="muted">dari {rp(x.amount)}</div></div></div>
      <Bar pct={pct} /><div className="flex flex-wrap items-center justify-between gap-x-3"><span className={`text-sm ${x.remaining_amount <= 0 ? 'text-up' : n < 0 ? 'text-down' : n <= 3 ? 'text-warn' : 'text-body'}`}>{x.remaining_amount <= 0 ? `Terbayar ${rp(x.amount)}` : x.due_date ? `Jatuh tempo ${shortDate(x.due_date, settings.calendar)}, ${dueText(x.due_date)}` : 'Tanpa jatuh tempo'}</span>
        <span className="ml-auto flex gap-2"><button type="button" aria-label={`Ubah ${x.person_name}`} className="btn-text px-2" onClick={() => form.open('hutang', { id: x.id })}>Ubah</button>{x.remaining_amount > 0 && <button type="button" aria-label={`${mine ? 'Bayar ke' : 'Terima dari'} ${x.person_name}`} className="btn min-h-[44px] px-4 text-[15px]" onClick={() => form.open('bayar', { id: x.id })}>{mine ? 'Bayar' : 'Terima'}</button>}</span></div></section>; };
  return (
    <Page title="Hutang dan piutang" sub="Diurutkan dari jatuh tempo terdekat" back="/lainnya" actions={add}>
      <div className="grid grid-cols-2 gap-2.5 lg:gap-5"><Stat label="Harus dibayar" value={rp(tot('payable'))} tone="down" sub={`${ppl('payable')} orang`} /><Stat label="Akan diterima" value={rp(tot('receivable'))} tone="up" sub={`${ppl('receivable')} orang`} /></div>
      {live.length ? <Grid>{live.map(item)}</Grid> : <Card><Empty>Tidak ada hutang atau piutang yang berjalan.</Empty></Card>}
      <Mobile>{add}</Mobile>
      <Card title="Riwayat pembayaran">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : q.data.length ? <>{q.data.slice(0, np).map((p) => { const x = d.debts.find((y) => y.id === p.debt_id); return <Row key={p.id} title={x?.person_name ?? 'Tidak diketahui'} sub={`${dateText(p.date, settings.calendar)}${p.wallet_account_id ? ', ' + d.walletName(p.wallet_account_id) : ''}`} right={<span className="flex items-center gap-3"><Money n={x?.type === 'receivable' ? p.amount : -p.amount} /><Do className="btn-text text-sm font-normal text-down" confirm="Batalkan pembayaran ini? Sisa hutang dan saldo dikembalikan." run={async () => { try { await rpc('delete_debt_payment', { p_id: p.id }); await d.reload(); toast('Pembayaran dibatalkan.'); } catch (e) { toast(errorText(e), true); } }}>Batalkan</Do></span>} />; })}{q.data.length > np && <button type="button" className="btn-2 mt-2 w-full" onClick={() => setNp(np + 50)}>Tampilkan lebih banyak</button>}</> : <Empty>Belum ada pembayaran tercatat.</Empty>}</Card>
      {paid.length > 0 && <><button type="button" aria-expanded={done} className="btn-text self-start" onClick={() => setDone(!done)}>{done ? 'Sembunyikan' : 'Lihat'} yang sudah lunas ({paid.length})</button>{done && <Grid>{paid.map(item)}</Grid>}</>}
    </Page>
  );
}

/** Isian budget yang belum disimpan tetap ada saat pindah halaman sebentar. */
let draf = { uid: '', key: '', v: {} as Record<string, string> };
export function BudgetPage() {
  const d = useData(), form = useForm(), toast = useToast(), { active, session } = useAuth(), uid = session?.user.id ?? ''; const [period, setPeriod] = useState(d.period);
  const q = useQuery(async () => {
    const prev = shiftPeriod(period, -1);
    const get = async (p: Period) => { const { data, error } = await supabase.from('monthly_budgets').select('category_id,amount,month,year,calendar_type').eq('month', p.month).eq('year', p.year).eq('calendar_type', p.calendar); if (error) throw error; return data as Budget[]; };
    const [now, before, rows] = await Promise.all([get(period), get(prev), loadTransactions(period.start, period.end)]);
    return { now, before, rows, prev };
  }, [period.start, period.calendar]);
  const [edit, simpanDraf] = useState<{ key: string; v: Record<string, string> }>(draf.uid === uid ? draf : { key: '', v: {} });
  const setEdit = (x: { key: string; v: Record<string, string> }) => { draf = { uid, ...x }; simpanDraf(x); };
  const key = period.label, draft = edit.key === key ? edit.v : {};
  const put = (v: Record<string, string>) => setEdit({ key, v: { ...draft, ...v } });
  const lines = budgetLines(d.categories, q.data?.now ?? [], q.data?.rows ?? []).map((l) => ({ ...l, text: draft[l.id] ?? (l.budget ? String(l.budget) : ''), budget: Number(digits(draft[l.id] ?? String(l.budget))) }));
  const withB = lines.filter((l) => l.budget > 0), total = sum(withB, (l) => l.budget), used = sum(withB, (l) => l.used), changed = Object.keys(draft).length > 0;
  const save = async () => { try { await rpc('save_budgets', { p_items: Object.entries(draft).map(([category_id, v]) => ({ category_id, amount: Number(v || 0) })), p_month: period.month, p_year: period.year, p_calendar: period.calendar }); await d.reload(); setEdit({ key: '', v: {} }); toast('Budget tersimpan.'); } catch (e) { toast(errorText(e), true); } };
  const copy = <button type="button" className="btn-2" disabled={!q.data?.before.length || !active} onClick={() => { put(Object.fromEntries(q.data!.before.filter((b) => d.categories.some((c) => c.id === b.category_id)).map((b) => [b.category_id, String(b.amount)]))); toast('Sudah disalin. Periksa, lalu tekan Simpan semua.'); }}>Salin budget {q.data?.prev.label ?? 'bulan lalu'}</button>;
  const note = (l: (typeof lines)[0]) => (l.budget ? (l.used > l.budget ? `lewat ${rp(l.used - l.budget)}` : `sisa ${rp(l.budget - l.used)}`) : 'tanpa budget');
  const saver = changed ? <Do run={save} className="btn">Simpan semua</Do> : <button type="button" disabled className="btn">Simpan semua</button>;
  return (
    <Page title="Budget dan kategori" back="/lainnya" actions={copy}>
      <PeriodPicker period={period} onChange={setPeriod} future />
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <>
        <Card><div className="text-[26px] font-bold leading-9">{total ? (used > total ? `Lewat ${rp(used - total)}` : `${rp(total - used)} tersisa`) : 'Belum ada budget'}</div><Bar name={`Terpakai ${rp(used)}`} right={`dari ${rp(total)}`} pct={total ? (used * 100) / total : 0} over={used > total && total > 0} /></Card>
        <Card>
          <div className="hidden grid-cols-[1.1fr_170px_1fr_1.4fr_90px] gap-4 pb-2 text-[13px] text-muted lg:grid"><span>Kategori</span><span>Budget per bulan</span><span>Terpakai</span><span>Sisa</span><span /></div>
          {lines.map((l) => <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_124px] items-end gap-x-3 border-line py-2.5 lg:grid-cols-[1.1fr_170px_1fr_1.4fr_90px] lg:items-center lg:gap-4 lg:border-t">
            <span className="hidden font-semibold [overflow-wrap:anywhere] lg:block">{l.name}</span>
            <div className="lg:hidden"><button type="button" aria-label={`Ubah nama ${l.name}`} onClick={() => form.open('kategori', { id: l.id })} className="flex min-h-[30px] w-full flex-wrap justify-between gap-x-2 text-left"><span className="underline decoration-line2 underline-offset-4 [overflow-wrap:anywhere]">{l.name}</span><span className={`text-sm ${l.budget && l.used > l.budget ? 'text-down' : 'text-body'}`}>{note(l)}</span></button><Bar pct={l.budget ? (l.used * 100) / l.budget : 0} over={!!l.budget && l.used > l.budget} below={`Terpakai ${rp(l.used)}`} /></div>
            <MoneyField label={`Budget ${l.name}`} hideLabel value={l.text} onChange={(v) => put({ [l.id]: v })} />
            <span className="hidden lg:block">{rp(l.used)}</span><div className="hidden lg:block"><Bar name={note(l)} pct={l.budget ? (l.used * 100) / l.budget : 0} over={!!l.budget && l.used > l.budget} /></div>
            <button type="button" aria-label={`Ubah nama ${l.name}`} className="btn-text hidden text-sm lg:inline-flex" onClick={() => form.open('kategori', { id: l.id })}>Ubah nama</button>
          </div>)}
          {!lines.length && <Empty>Belum ada kategori.</Empty>}
          <div className="flex flex-col gap-2.5 pt-3 lg:flex-row">{saver}<button type="button" className="btn-2" onClick={() => form.open('kategori')}>Tambah kategori</button><div className="contents lg:hidden">{copy}</div></div>
        </Card>
        <p className="muted">Budget bulan baru otomatis mengikuti bulan sebelumnya. Mengganti nama kategori ikut mengubah transaksi lamanya. Kategori tanpa budget tetap bisa dipakai.</p></>}
    </Page>
  );
}

export function Bisnis() {
  const d = useData(), form = useForm(); const [period, setPeriod] = useState(d.period);
  const q = useQuery(() => loadTransactions(period.start, period.end), [period.start, period.end]);
  const rows = (q.data ?? []).filter((t) => t.kind === 'business'), t = totals(rows), lines = bizLines(rows, d.businesses.map((b) => b.name)); const idOf = (n: string) => d.businesses.find((b) => b.name === n)?.id;
  const add = <button type="button" className="btn" onClick={() => form.open('bisnis')}>Tambah bisnis</button>;
  return (
    <Page title="Bisnis" back="/lainnya" actions={add}>
      <PeriodPicker period={period} onChange={setPeriod} />
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <>
        <Trio main={{ label: 'Profit semua bisnis', value: signed(t.selisih), tone: t.selisih < 0 ? 'down' : 'up' }} a={{ label: 'Masuk', value: rp(t.masuk), tone: 'up' }} b={{ label: 'Keluar', value: rp(t.keluar), tone: 'down' }} />
        {lines.length ? <Grid>{lines.map((b) => <Card key={b.name} title={b.name} action={idOf(b.name) && <button type="button" aria-label={`Ubah ${b.name}`} className="btn-text text-sm" onClick={() => form.open('bisnis', { id: idOf(b.name)! })}>Ubah</button>}><Row title="Masuk" right={<Money n={b.masuk} />} /><Row title="Keluar" right={<Money n={-b.keluar} />} /><div className="border-t border-line"><Row title="Profit" sub="Masuk dikurangi keluar" right={<Money n={b.selisih} />} /></div></Card>)}</Grid> : <Card><Empty>Belum ada bisnis. Tambahkan supaya uang usaha terpisah dari uang pribadi.</Empty></Card>}
        <Mobile>{add}</Mobile>
        {rows.length > 0 && <Card title="Transaksi bisnis terakhir">{rows.slice(0, 10).map((x) => <TrxRow key={x.id} t={x} />)}</Card>}</>}
    </Page>
  );
}
