import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorText, rpc, supabase } from '../lib/supabase.ts';
import { rp } from '../lib/format.ts';
import { dateText, dayLabel, diffDays, shortDate, toDate, today } from '../lib/dates.ts';
import { isLocked } from '../lib/tabungan.ts';
import type { Goal, GoalMove } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { sum, useData, useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Empty, Failed, Icon, Loading, Money, Row } from '../ui/kit.tsx';
import { Do, Grid, Mobile, Page, useForm } from '../ui/shell.tsx';

const Rahasia = () => <><span aria-hidden="true" className="tracking-widest">Rp•••••</span><span className="sr-only">Jumlah disembunyikan</span></>;
const Mata = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => <button type="button" aria-pressed={on} aria-label={on ? 'Sembunyikan jumlah' : 'Tampilkan jumlah'} onClick={() => set(!on)} className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-white/10 text-ink"><Icon name={on ? 'close' : 'eye'} size={20} /></button>;
const Belum = () => <Page title="Tabungan" back="/lainnya"><Card><Empty>Fitur ini sedang disiapkan. Coba lagi nanti.</Empty></Card></Page>;
/** Kalimat kunci dan setoran otomatis, tanpa menyebut jumlah. */
function useKet() {
  const { settings } = useAuth(), d = useData();
  return (g: Goal) => [isLocked(g) && (g.lock_target ? 'Terkunci sampai target tercapai' : `Terkunci sampai ${dateText(g.locked_until!, settings.calendar)}`),
    g.auto === 'salary' ? `Otomatis ${g.auto_percent}% dari gaji` : g.auto && g.auto_next && (g.auto_next < today() ? `Setoran tertunda, saldo ${d.walletName(g.auto_wallet)} kurang` : `Setoran otomatis ${shortDate(g.auto_next, settings.calendar)}`)].filter(Boolean) as string[];
}
const perBulan = (g: Goal) => { if (!g.due_date || !g.target) return 0; const a = toDate(today()), b = toDate(g.due_date), n = Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()); return Math.ceil((g.target - g.saved) / n / 1000) * 1000; };
const Tombol = ({ g }: { g: Goal }) => { const form = useForm(), lock = isLocked(g); return <><button type="button" aria-label={`Ambil dari ${g.name}`} disabled={lock || !g.saved} className="btn-2 min-h-[46px] px-5 text-[15px]" onClick={() => form.open('tabungan-isi', { id: g.id, arah: 'ambil' })}>{lock ? 'Terkunci' : 'Ambil'}</button><button type="button" aria-label={`Setor ke ${g.name}`} className="btn min-h-[46px] px-5 text-[15px]" onClick={() => form.open('tabungan-isi', { id: g.id, arah: 'setor' })}>Setor</button></>; };

export function Tabungan() {
  const d = useData(), form = useForm(), ket = useKet(); const [show, setShow] = useState(false);
  const q = useQuery(async () => { const { data, error } = await supabase.from('goals').select('*').order('created_at'); if (error) throw error; return data as Goal[]; }, []);
  if (!d.plus) return <Belum />;
  const add = <button type="button" className="btn" onClick={() => form.open('tabungan')}>Tambah tabungan</button>, list = q.data ?? [];
  return (
    <Page title="Tabungan" back="/lainnya" actions={add}>
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <>
        {list.length > 0 && <section className="flex items-center justify-between gap-4 rounded-[22px] bg-deep p-5 lg:p-7"><div className="min-w-0"><div className="text-sm text-[#e4dcff]">Total tabungan</div><div className="text-[28px] font-bold leading-10">{show ? rp(sum(list, (g) => Number(g.saved))) : <Rahasia />}</div><div className="mt-1 text-sm text-[#e4dcff]">Tidak ikut dihitung di Beranda, laporan, bot, dan widget</div></div><Mata on={show} set={setShow} /></section>}
        {list.length ? <Grid>{list.map((g) => { const pct = g.target ? Math.min(100, Math.floor((g.saved * 100) / g.target)) : null;
          return <section key={g.id} className="card flex flex-col gap-3 !p-5"><Link to={`/tabungan/${g.id}`} aria-label={`Buka ${g.name}`} className="flex items-center justify-between gap-3 text-ink"><h2 className="min-w-0 text-[17px] leading-6 [overflow-wrap:anywhere]">{g.name}</h2><span className="flex shrink-0 items-center gap-1 font-semibold">{pct !== null && `${pct}%`}<span className="text-muted"><Icon name="next" size={18} /></span></span></Link>
            {pct !== null && <Bar thick pct={pct} />}
            <p className="text-[15px] text-body">{show ? <><strong className="text-ink">{rp(g.saved)}</strong>{g.target ? ` dari ${rp(g.target)}` : ''}</> : <Rahasia />}</p>
            {ket(g).map((t) => <p key={t} className={`muted ${t.startsWith('Setoran tertunda') ? '!text-warn' : ''}`}>{t}</p>)}
            <div className="mt-1 grid grid-cols-2 gap-2.5"><Tombol g={g} /></div></section>; })}</Grid>
          : <Card><Empty>Belum ada tabungan. Buat satu, misalnya dana darurat, umrah, atau laptop baru. Uangnya dipisahkan dari saldo, jadi tidak ikut terpakai.</Empty></Card>}
        <Mobile>{add}</Mobile></>}
    </Page>
  );
}

const ASAL = { manual: '', otomatis: 'Otomatis', gaji: 'Dari gaji', telegram: 'Lewat Telegram', tutup: '' };
export function DetailTabungan() {
  const { id } = useParams(), d = useData(), form = useForm(), toast = useToast(), ket = useKet(), { settings } = useAuth(); const [show, setShow] = useState(false), [n, setN] = useState(30);
  const q = useQuery(async () => { const [g, m] = await Promise.all([supabase.from('goals').select('*').eq('id', id).maybeSingle(), supabase.from('goal_moves').select('*').eq('goal_id', id).order('created_at', { ascending: false }).limit(n + 1)]); if (g.error || m.error) throw g.error ?? m.error; return { g: g.data as Goal | null, m: m.data as GoalMove[] }; }, [id, n]);
  if (!d.plus) return <Belum />;
  if (q.failed) return <Page title="Tabungan" back="/tabungan"><Failed retry={q.retry} /></Page>;
  if (!q.data) return <Page title="Tabungan" back="/tabungan"><Loading /></Page>;
  const g = q.data.g, m = q.data.m;
  if (!g) return <Page title="Tabungan" back="/tabungan"><Card><Empty action={<Link to="/tabungan" className="btn-text">Lihat semua tabungan</Link>}>Tabungan ini sudah ditutup.</Empty></Card></Page>;
  const left = g.target ? g.target - g.saved : 0, late = !!g.due_date && diffDays(g.due_date, today()) < 0, fresh = (x: GoalMove) => Date.now() - Date.parse(x.created_at) < 86400000;
  return (
    <Page title={g.name} sub={ket(g).join('. ') || undefined} back="/tabungan" actions={<button type="button" className="btn-2" onClick={() => form.open('tabungan', { id: g.id })}>Ubah</button>}>
      <section className="flex flex-col gap-3 rounded-[22px] bg-deep p-5 lg:p-7"><div className="flex items-center justify-between gap-4"><div className="min-w-0"><div className="text-sm text-[#e4dcff]">Terkumpul</div><div className="text-[28px] font-bold leading-10">{show ? rp(g.saved) : <Rahasia />}</div></div><Mata on={show} set={setShow} /></div>
        {!!g.target && <><Bar thick pct={(g.saved * 100) / g.target} /><p className="text-sm text-[#e4dcff]">{left <= 0 ? 'Target tercapai, alhamdulillah.' : !show ? `${Math.floor((g.saved * 100) / g.target)}% dari target` : `Kurang ${rp(left)} dari ${rp(g.target)}${!g.due_date ? '' : late ? `, lewat dari ${dateText(g.due_date, settings.calendar)}` : `. Sisihkan ${rp(perBulan(g))} per bulan sampai ${dateText(g.due_date, settings.calendar)}`}`}</p></>}</section>
      <div className="grid grid-cols-2 gap-2.5 lg:flex"><Tombol g={g} /></div>
      <Card title="Riwayat">{m.length ? <>{m.slice(0, n).map((x) => <Row key={x.id} title={x.amount > 0 ? `Setor dari ${d.walletName(x.wallet_account_id)}` : `Diambil ke ${d.walletName(x.wallet_account_id)}`} sub={[dayLabel(x.date, settings.calendar), ASAL[x.source]].filter(Boolean).join(', ')} right={<span className="flex items-center gap-2">{show ? <Money n={Number(x.amount)} /> : <span aria-hidden="true" className="text-muted">•••</span>}{fresh(x) && <Do className="btn-text px-1 text-sm" confirm="Batalkan catatan ini? Saldo rekening dikembalikan." run={async () => { try { await rpc('cancel_goal_move', { p_id: x.id }); await d.reload(); toast('Dibatalkan.'); } catch (e) { toast(errorText(e), true); } }}>Batalkan</Do>}</span>} />)}{m.length > n && <button type="button" className="btn-2 mt-2 w-full" onClick={() => setN(n + 50)}>Tampilkan lebih banyak</button>}</> : <Empty>Belum ada setoran.</Empty>}</Card>
      <Mobile><button type="button" className="btn-2" onClick={() => form.open('tabungan', { id: g.id })}>Ubah tabungan</button></Mobile>
    </Page>
  );
}
