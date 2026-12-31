import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAll, supabase } from '../lib/supabase.ts';
import { short } from '../lib/format.ts';
import { addDays, dateText, HARI_PENDEK, monday, shortDate, today, weekday } from '../lib/dates.ts';
import { harian, hariRajin, konsistensi, menitRentang, PEKAN, perKegiatan, selesaiRentang, tugasPekan, type Riwayat } from '../lib/analitik.ts';
import { jamAngka, lamaTeks } from '../lib/fokus.ts';
import type { Routine } from '../lib/routines.ts';
import type { Table } from '../lib/export.ts';
import type { Fokus, Todo } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { loadTransactions, totals, useData, useQuery } from '../state/data.tsx';
import { Bar, Card, Empty, Failed, Loading } from '../ui/kit.tsx';
import { Grid } from '../ui/shell.tsx';

const NAMA = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Ahad'];
type Isi = { routines: Routine[]; x: Riwayat; todos: Todo[]; fokus: Fokus[]; uang: [number, number] };

export function useProduktivitas(aktif: boolean) {
  const d = useData(), hari = today(), awal = addDays(monday(hari), -7 * (PEKAN - 1)), baru = !!d.blok;
  return useQuery(async (): Promise<Isi | null> => {
    if (!aktif) return null;
    const lima = addDays(monday(hari), -28), log = (t: string, libur: boolean) => fetchAll<{ routine_id: string; log_date: string }>((a, b) => { const q = supabase.from(t).select('routine_id,log_date').gte('log_date', awal); return (libur ? q.is('skipped', true) : q).order('routine_id').order('log_date').range(a, b); });
    const [r, logs, libur, todos, fokus, tx] = await Promise.all([
      supabase.from('routines').select('*').eq('is_active', true).order('time', { nullsFirst: false }).order('created_at'), log('routine_logs', false), d.plus ? log('routine_progress', true) : [],
      baru ? fetchAll<Todo>((a, b) => supabase.from('todos').select('*').gte('selesai_pada', `${addDays(lima, -1)}T00:00:00Z`).order('id').range(a, b)) : [],
      baru ? fetchAll<Fokus>((a, b) => supabase.from('fokus').select('id,blok_id,nama,hari,menit').gte('hari', addDays(hari, -30)).order('hari').order('id').range(a, b)) : [],
      loadTransactions(addDays(hari, -13), hari),
    ]);
    if (r.error) throw r.error; const k = (l: { routine_id: string; log_date: string }[]) => new Set(l.map((y) => y.routine_id + y.log_date));
    return { routines: (r.data as Routine[]).filter(harian), x: { logs: k(logs), libur: k(libur) }, todos, fokus, uang: [totals(tx.filter((t) => t.date > addDays(hari, -7))).keluar, totals(tx.filter((t) => t.date <= addDays(hari, -7))).keluar] };
  }, [hari, aktif, baru, d.plus]);
}
/** Isi berkas Excel untuk bagian produktivitas. */
export function tabelProduktivitas(s: Isi): Table[] {
  const hari = today();
  return [
    { name: 'Rutinitas', head: ['Tanggal', 'Rutinitas', 'Hasil'], rows: s.routines.flatMap((r) => konsistensi(r, s.x, hari).sel.filter((y) => y.k !== 'kosong').map((y) => [y.date, r.name, y.k === 'ya' ? 'Selesai' : 'Terlewat'])).sort((a, b) => b[0].localeCompare(a[0])) },
    { name: 'Tugas selesai', head: ['Tugas', 'Tenggat', 'Selesai'], rows: s.todos.map((t) => [t.text, t.due_date, String(t.selesai_pada).slice(0, 10)]) },
    { name: 'Fokus', head: ['Tanggal', 'Kegiatan', 'Menit'], rows: s.fokus.map((f) => [f.hari, f.nama, f.menit]) },
  ];
}

const beda = (a: number, b: number, teks: (n: number) => string) => (a === b ? 'sama' : `${a > b ? 'naik' : 'turun'} ${teks(Math.abs(a - b))}`);
export function LaporanProduktivitas({ q }: { q: ReturnType<typeof useProduktivitas> }) {
  const { settings } = useAuth(), cal = settings.calendar, hari = today(), [semua, setSemua] = useState(false);
  if (q.failed) return <Failed retry={q.retry} />; if (!q.data) return <Loading />;
  const s = q.data, dari = addDays(hari, -6), kini = selesaiRentang(s.routines, s.x, dari, hari, hari), lalu = selesaiRentang(s.routines, s.x, addDays(hari, -13), addDays(hari, -7), hari), f7 = menitRentang(s.fokus, dari, hari), f14 = menitRentang(s.fokus, addDays(hari, -13), addDays(hari, -7));
  const kon = s.routines.map((r) => ({ r, ...konsistensi(r, s.x, hari) })), rajin = hariRajin(kon), tugas = tugasPekan(s.todos, hari), puncakT = Math.max(1, ...tugas.map((t) => t.tepat + t.lambat)), minggu = tugas[4];
  const tujuh = Array.from({ length: 7 }, (_, i) => addDays(dari, i)).map((d) => ({ d, n: menitRentang(s.fokus, d, d) })), puncakF = Math.max(60, ...tujuh.map((x) => x.n)), keg = perKegiatan(s.fokus.filter((x) => x.hari >= dari));
  const isiR = (rajin ?? []).filter((n): n is number => n !== null), atas = Math.max(...isiR), bawah = Math.min(...isiR);
  const pekan: [string, string, string][] = [[short(s.uang[0]), 'uang keluar', beda(s.uang[0], s.uang[1], short)], ...(kini.n ? [[`${kini.ya} dari ${kini.n}`, 'rutinitas', lalu.n ? beda(kini.ya, lalu.ya, String) : ''] as [string, string, string]] : []), ...(f7 || f14 ? [[`${jamAngka(f7)} jam`, 'fokus', beda(f7, f14, lamaTeks)] as [string, string, string]] : [])];
  return <>
    <section className="rounded-[18px] bg-hero px-4 py-3.5 lg:p-5"><div className="flex items-baseline justify-between gap-3"><h2 className="h2">Pekan Anda</h2><span className="text-[13px] text-[#ded5fb]">{shortDate(dari, cal)} sampai {shortDate(hari, cal)}</span></div><div className="mt-2 grid grid-cols-3 gap-3">{pekan.map(([a, b, c]) => <div key={b}><div className="text-lg font-bold leading-7">{a}</div><div className="text-[13px] text-[#ded5fb]">{b}</div>{c && <div className="text-[13px] text-[#ded5fb]">{c}</div>}</div>)}</div></section>
    {!s.routines.length && !s.fokus.length && !tugas.some((t) => t.tepat + t.lambat) && <Card><Empty action={<Link to="/produktivitas" className="btn-text">Buka Produktivitas</Link>}>Belum ada yang bisa dihitung. Tambahkan rutinitas atau blok waktu, lalu hasilnya terlihat di sini.</Empty></Card>}
    <Grid>
      <div className="flex flex-col gap-3 lg:gap-5">
        {kon.length > 0 && <Card title="Konsistensi" action={<span className="muted">{PEKAN} pekan terakhir</span>}>{(semua ? kon : kon.slice(0, 3)).map(({ r, sel, beruntun, persen }) => <div key={r.id} className="border-t border-line py-3 first:border-t-0"><div className="flex items-baseline justify-between gap-3"><span className="font-semibold [overflow-wrap:anywhere]">{r.name}</span>{persen !== null && <span className="muted shrink-0">{persen}% dalam 30 hari</span>}</div>
          <div role="img" aria-label={`${r.name}: ${sel.filter((y) => y.k === 'ya').length} hari selesai dalam ${PEKAN} pekan`} className="mt-2 grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${PEKAN}, minmax(0, 1fr))` }}>{sel.map((y) => <span key={y.date} title={`${dateText(y.date, cal)}: ${y.k === 'ya' ? 'selesai' : y.k === 'tidak' ? 'terlewat' : 'tidak dihitung'}`} className={`aspect-square rounded-[4px] ${y.k === 'ya' ? 'bg-accent' : y.k === 'tidak' ? 'bg-line' : 'border border-line/60'}`} />)}</div>
          <div className="muted mt-1.5">{beruntun ? `${beruntun} ${r.days?.length ? 'kali' : 'hari'} beruntun` : 'Belum beruntun'}</div></div>)}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">{kon.length > 3 ? <button type="button" aria-expanded={semua} className="btn-text text-sm" onClick={() => setSemua(!semua)}>{semua ? 'Ringkas' : `Lihat semua (${kon.length})`}</button> : <span />}<span className="flex items-center gap-3 text-[13px] text-muted"><span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-[4px] bg-line" />Terlewat</span><span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-[4px] bg-accent" />Selesai</span></span></div></Card>}
        {rajin && isiR.length > 1 && <Card title="Hari paling rajin">{atas !== bawah && <p className="muted">{NAMA[rajin.indexOf(atas)]} paling rajin, {NAMA[rajin.indexOf(bawah)]} paling sering terlewat.</p>}<div className="mt-2 flex flex-col gap-1.5">{rajin.map((n, i) => <div key={NAMA[i]} className="flex items-center gap-3 text-sm"><span className="w-12 text-muted">{NAMA[i]}</span><div className="h-3 flex-1 rounded bg-track"><div className={`h-3 rounded ${n === atas ? 'bg-accent' : 'bg-[#6d4fc4]'}`} style={{ width: `${n ?? 0}%` }} /></div><span className="w-10 text-right font-semibold">{n === null ? '–' : `${n}%`}</span></div>)}</div></Card>}
      </div>
      <div className="flex flex-col gap-3 lg:gap-5">
        {tugas.some((t) => t.tepat + t.lambat) && <Card title="Tugas selesai" action={<span className="flex gap-3.5 text-[13px] text-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#8b5cf6]" />Tepat waktu</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-warn" />Terlambat</span></span>}><p className="muted">Pekan ini {minggu.tepat + minggu.lambat} selesai{minggu.lambat ? `, ${minggu.lambat} di antaranya terlambat` : ''}.</p>
          <ul className="mt-2 flex">{tugas.map((t) => <li key={t.dari} aria-label={`Pekan ${shortDate(t.dari, cal)}: ${t.tepat} tepat waktu, ${t.lambat} terlambat`} className="flex-1 text-center"><div aria-hidden="true" className="flex h-[136px] flex-col items-center justify-end border-b border-edge"><span className="pb-1 text-[13px] font-semibold">{t.tepat + t.lambat}</span>{t.lambat > 0 && <div className="mb-0.5 w-6 rounded-t bg-warn" style={{ height: (t.lambat * 108) / puncakT }} />}{t.tepat > 0 && <div className={`w-6 bg-[#8b5cf6] ${t.lambat ? '' : 'rounded-t'}`} style={{ height: (t.tepat * 108) / puncakT }} />}</div><div aria-hidden="true" className="pt-2 text-xs text-muted">{shortDate(t.dari, cal)}</div></li>)}</ul></Card>}
        {f7 > 0 && <Card title="Jam fokus" action={<span className="muted">7 hari, {jamAngka(f7)} jam</span>}><ul className="mt-3 flex">{tujuh.map(({ d, n }) => <li key={d} aria-label={`${dateText(d, cal, true)}: ${lamaTeks(n)}`} className="flex-1 text-center"><div aria-hidden="true" className="flex h-[120px] flex-col items-center justify-end border-b border-edge"><span className="pb-1 text-[13px] font-semibold">{jamAngka(n)}</span><div className="w-6 rounded-t bg-[#8b5cf6]" style={{ height: (n * 94) / puncakF }} /></div><div aria-hidden="true" className="pt-2 text-xs text-muted">{HARI_PENDEK[weekday(d)]}</div></li>)}</ul></Card>}
        {keg.length > 0 && <Card title="Fokus per kegiatan" action={<span className="muted">7 hari</span>}><div className="flex flex-col gap-3 pt-1">{keg.map(([n, v]) => <Bar key={n} thick name={n} right={<span className="font-semibold text-ink">{lamaTeks(v)}</span>} pct={(v * 100) / keg[0][1]} />)}</div></Card>}
      </div>
    </Grid>
  </>;
}
