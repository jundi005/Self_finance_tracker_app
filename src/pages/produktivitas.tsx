import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase, errorText, fetchAll, rpc } from '../lib/supabase.ts';
import { newId, rp } from '../lib/format.ts';
import { addDays, clock, dateText, dayNumber, diffDays, dueText, HARI_PENDEK, monday, shortDate, today, weekday } from '../lib/dates.ts';
import { isDue, logDate, scheduleText, type Routine } from '../lib/routines.ts';
import { lalu, pecahIde } from '../lib/ide.ts';
import { blokBerlaku, blokKini, useKini } from '../lib/fokus.ts';
import type { Blok, Idea, Todo } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { useData, useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Centang, Check, Empty, Failed, Icon, Loading, Seg } from '../ui/kit.tsx';
import { Lembar } from '../ui/lembar.tsx';
import { Page, useForm } from '../ui/shell.tsx';
import { KartuKini } from './fokus.tsx';

interface Item { key: string; title: string; right: string; sub: string; on: boolean; late?: boolean; skipped?: boolean; step?: () => void; toggle: () => void; open: () => void }
interface Isi { routines: Routine[]; todos: Todo[]; ideas: Idea[]; logs: Set<string>; part: Map<string, { amount: number; skipped: boolean }> }
const besar = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

export function useTasks() {
  const { session, settings } = useAuth(), { plus } = useData(), toast = useToast(), form = useForm(); const day = today(), mon = monday(day), from = [mon, day.slice(0, 8) + '01', addDays(day, -30)].sort()[0];
  const q = useQuery(async (): Promise<Isi> => {
    const [r, t, i, logs, part] = await Promise.all([
      supabase.from('routines').select('*').eq('is_active', true).order('time', { nullsFirst: false }).order('created_at'),
      Promise.all([
        fetchAll<Todo>((a, b) => supabase.from('todos').select('*').not('is_completed', 'is', true).order('due_date', { nullsFirst: false }).order('created_at', { ascending: false }).order('id').range(a, b)),
        supabase.from('todos').select('*').is('is_completed', true).order('due_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(100),
      ]),
      supabase.from('ideas').select('*').order('created_at', { ascending: false }),
      fetchAll<{ routine_id: string; log_date: string }>((a, b) => supabase.from('routine_logs').select('routine_id,log_date').gte('log_date', from).lte('log_date', addDays(mon, 6)).order('routine_id').order('log_date').range(a, b)),
      plus ? fetchAll<{ routine_id: string; log_date: string; amount: number; skipped: boolean }>((a, b) => supabase.from('routine_progress').select('routine_id,log_date,amount,skipped').gte('log_date', from).order('routine_id').order('log_date').range(a, b)) : [],
    ]);
    if (r.error || t[1].error || i.error) throw r.error ?? t[1].error ?? i.error;
    return { routines: r.data as Routine[], todos: [...t[0], ...(t[1].data as Todo[])], ideas: i.data as Idea[], logs: new Set(logs.map((l) => l.routine_id + l.log_date)), part: new Map(part.map((p) => [p.routine_id + p.log_date, p])) };
  }, [day, plus]);
  // Tombol Urungkan ditekan beberapa detik kemudian, jadi harus memakai data terbaru.
  const cur = useRef(q.data); cur.current = q.data; const put = (x: Isi) => { cur.current = x; q.set(x); };
  // Tugas yang baru dicentang tetap terlihat di tempatnya sampai halaman ini ditinggalkan.
  const [baru, setBaru] = useState<string[]>([]);
  const data = q.data;
  const fail = (e: unknown) => { toast(errorText(e), true); q.retry(); };

  const mark = async (r: Routine, date: string) => {
    const now = cur.current; if (!now) return; const ld = logDate(r, date), k = r.id + ld, on = now.logs.has(k), logs = new Set(now.logs), part = new Map(now.part);
    if (on) logs.delete(k); else logs.add(k); part.delete(k); put({ ...now, logs, part });
    const { data: res, error } = on ? await supabase.from('routine_logs').delete().eq('routine_id', r.id).eq('log_date', ld).select() : await supabase.from('routine_logs').upsert({ routine_id: r.id, log_date: ld, user_id: session!.user.id }, { ignoreDuplicates: true }).select();
    if (error || (on && !res?.length)) fail(error ?? { code: '42501' });
  };
  const step = async (r: Routine, date: string) => {
    const now = cur.current; if (!now || !r.target) return; const ld = logDate(r, date), k = r.id + ld, n = (now.part.get(k)?.amount ?? 0) + 1, logs = new Set(now.logs), part = new Map(now.part);
    if (n >= r.target) { logs.add(k); part.delete(k); } else part.set(k, { amount: n, skipped: false });
    put({ ...now, logs, part }); try { await rpc('routine_step', { p_id: r.id, p_date: ld, p_delta: 1 }); } catch (e) { fail(e); }
  };
  const flip = async (table: 'todos' | 'ideas', id: string, to: boolean) => {
    const now = cur.current; if (!now) return; const col = table === 'todos' ? 'is_completed' : 'is_checked';
    put({ ...now, [table]: (now[table] as (Todo | Idea)[]).map((y) => (y.id === id ? { ...y, [col]: to } : y)) }); if (to) setBaru((b) => [...b, id]);
    const { data: res, error } = await supabase.from(table).update({ [col]: to }).eq('id', id).select(); if (error || !res?.length) { fail(error ?? { code: '42501' }); return; }
    const t = table === 'todos' && to ? now.todos.find((x) => x.id === id) : undefined;
    if (t?.amount) form.open('catat-tugas', { id }); else if (to) toast('Selesai', false, { text: 'Urungkan', run: () => void flip(table, id, false) });
  };
  /** Tampil dulu, lalu dikirim. Bila gagal, barisnya ditarik kembali dan teksnya dikembalikan ke kotak. */
  const catatIde = async (judul: string[]) => {
    const now = cur.current; if (!now || !judul.length) return false; const t0 = Date.now(), rows = judul.map((title, i) => ({ id: newId(), title, description: null, is_checked: false, created_at: new Date(t0 + i).toISOString() }));
    put({ ...now, ideas: [...[...rows].reverse(), ...now.ideas] });
    const { error } = await supabase.from('ideas').insert(rows.map((x) => ({ ...x, user_id: session!.user.id })));
    if (error) { const c = cur.current!; put({ ...c, ideas: c.ideas.filter((x) => !rows.some((y) => y.id === x.id)) }); toast(errorText(error), true); return false; }
    return true;
  };
  const kembalikanIde = async (i: Idea) => { const { error } = await supabase.from('ideas').insert({ ...i, user_id: session!.user.id }); if (error) toast(errorText(error), true); q.retry(); };
  const hapusIde = async (i: Idea) => {
    const now = cur.current; if (!now) return; put({ ...now, ideas: now.ideas.filter((x) => x.id !== i.id) });
    const { data: res, error } = await supabase.from('ideas').delete().eq('id', i.id).select(); if (error || !res?.length) { fail(error ?? { code: '42501' }); return; }
    toast('Ide dihapus', false, { text: 'Urungkan', run: () => void kembalikanIde(res[0] as Idea) });
  };
  const jadikanTugas = async (i: Idea, date: string | null) => {
    const id = newId(), { error } = await supabase.from('todos').insert({ id, text: i.title, due_date: date, user_id: session!.user.id }); if (error) { toast(errorText(error), true); return false; }
    await supabase.from('ideas').update({ is_checked: true }).eq('id', i.id); q.retry();
    toast(`Masuk ke Tugas, ${date ? (diffDays(date, day) > 7 ? shortDate(date, settings.calendar) : dueText(date)) : 'belum dijadwalkan'}`, false, { text: 'Urungkan', run: () => void (async () => { await supabase.from('todos').delete().eq('id', id); await supabase.from('ideas').update({ is_checked: false }).eq('id', i.id); q.retry(); })() });
    return true;
  };
  const done = (r: Routine, date: string) => !!data?.logs.has(r.id + logDate(r, date)), skipped = (r: Routine, date: string) => !!data?.part.get(r.id + logDate(r, date))?.skipped, amount = (r: Routine, date: string) => data?.part.get(r.id + logDate(r, date))?.amount ?? 0;
  const jumlah = (r: Routine, date: string) => (r.target ? `${done(r, date) ? r.target : amount(r, date)} dari ${r.target}${r.unit ? ` ${r.unit}` : ''}` : '');
  const rItem = (r: Routine, right: string, date = day): Item => ({ key: r.id + date, title: r.name, right: skipped(r, date) ? 'Libur' : jumlah(r, date) || right, sub: [right, skipped(r, date) ? 'libur hari ini' : jumlah(r, date)].filter(Boolean).join(', ').replace(/^l/, 'L'), on: done(r, date), skipped: skipped(r, date), step: r.target && !done(r, date) && !skipped(r, date) ? () => void step(r, date) : undefined, toggle: () => void mark(r, date), open: () => form.open('rutinitas-ubah', { id: r.id }) });
  const due = (t: Todo) => (t.due_date ? (diffDays(t.due_date, day) > 1 ? dateText(t.due_date, settings.calendar, true).replace(/ \d{4}( H)?$/, '') : besar(dueText(t.due_date))) : 'Belum dijadwalkan');
  const tItem = (t: Todo): Item => ({ key: t.id, title: t.text, late: !t.is_completed && !!t.due_date && t.due_date < day, right: t.due_date ? (diffDays(t.due_date, day) > 7 ? shortDate(t.due_date, settings.calendar) : besar(dueText(t.due_date))) : '', sub: [due(t), t.amount && rp(t.amount), t.agenda].filter(Boolean).join(', '), on: !!t.is_completed, toggle: () => void flip('todos', t.id, !t.is_completed), open: () => form.open('tugas-ubah', { id: t.id }) });
  const iItem = (i: Idea): Item => ({ key: i.id, title: i.title, right: '', sub: i.description ?? '', on: !!i.is_checked, toggle: () => void flip('ideas', i.id, !i.is_checked), open: () => form.open('ide-ubah', { id: i.id }) });
  const routines = data?.routines ?? [], todos = data?.todos ?? [], ideas = data?.ideas ?? [], fresh = (id: string) => baru.includes(id);
  const fixed = (r: Routine) => r.frequency === 'daily' || !!r.days?.length || !!r.day_of_month;
  const dueR = routines.filter((r) => fixed(r) && isDue(r, day)), dueT = todos.filter((t) => t.due_date && t.due_date <= day && (!t.is_completed || t.due_date === day || fresh(t.id)));
  // Yang tanpa hari tertentu: cukup sekali dalam sepekan atau sebulan.
  const free = (['weekly', 'monthly'] as const).map((k) => routines.filter((r) => !fixed(r) && r.frequency === k).map((r) => rItem(r, '')).sort((a, b) => Number(a.on) - Number(b.on)));
  /** Berapa kali terlaksana dalam 30 hari terakhir. Hari libur dan hari ini yang belum dicentang tidak dihitung. */
  const bulan = (r: Routine) => {
    let ok = 0, n = 0; const born = r.created_at ? iso10(r.created_at) : '';
    for (let i = 0; i < 30; i++) { const d = addDays(day, -i); if (!isDue(r, d)) continue; if (done(r, d)) { ok++; n++; } else if (i && !skipped(r, d) && d >= born) n++; }
    return n ? `${ok} dari ${n}` : '';
  };
  const tunda = async (ids: string[], date: string) => { const { data: res, error } = await supabase.from('todos').update({ due_date: date }).in('id', ids).select(); if (error || !res?.length) { fail(error ?? { code: '42501' }); return false; } q.retry(); toast(`Dipindah ke ${diffDays(date, day) > 1 ? shortDate(date, settings.calendar) : dueText(date)}.`); return true; };
  return { ...q, catatIde, hapusIde, jadikanTugas, flip, routines, freeWeek: free[0], freeMonth: free[1], todos, ideas, fresh, day, mon, done, skipped, mark, tunda, bulan, rItem, tItem, iItem, dueR, dueT, today: [...dueR.filter((r) => !skipped(r, day)).map((r) => rItem(r, clock(r.time))), ...dueT.map(tItem)] };
}
const iso10 = (s: string) => { const d = new Date(s); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function useLebar() {
  const [w, set] = useState(() => matchMedia('(min-width: 1024px)').matches);
  useEffect(() => { const m = matchMedia('(min-width: 1024px)'), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
}

/** Baris dua tingkat untuk HP: nama di atas, waktu dan jumlah di bawahnya. */
function Baris({ x, tunda, children }: { x: Item; tunda?: [string, () => void]; children?: ReactNode }) {
  return (
    <div className="flex min-h-[64px] items-center gap-1 border-t border-line py-1.5 first:border-t-0">
      {!x.step && !x.skipped && <Centang on={x.on} title={x.title} onToggle={x.toggle} />}
      <div className="min-w-0 flex-1"><button type="button" onClick={x.open} aria-label={`Ubah ${x.title}`} className="block min-h-[44px] w-full text-left"><span className={`block [overflow-wrap:anywhere] ${x.on ? 'text-muted line-through' : ''}`}>{x.title}</span>{x.sub && <span className={`block text-sm [overflow-wrap:anywhere] ${x.late ? 'text-warn' : 'text-muted'}`}>{x.sub}</span>}</button>{children}</div>
      {x.step && <button type="button" aria-label={`Tambah satu: ${x.title}`} onClick={x.step} className="grid h-11 w-[52px] shrink-0 place-items-center rounded-xl bg-line text-ink"><Icon name="plus" size={20} /></button>}
      {tunda && !x.on && <button type="button" aria-label={`${tunda[0]} ${x.title}`} onClick={tunda[1]} className="min-h-[44px] shrink-0 rounded-xl bg-line px-4 text-sm font-semibold">{tunda[0]}</button>}
    </div>
  );
}
const Kartu = ({ children }: { children: ReactNode }) => <section className="card !py-1">{children}</section>;
const Judul = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mt-3 flex min-h-[32px] items-center justify-between gap-3 px-0.5"><h2 className="text-base">{children}</h2>{typeof right === 'string' ? <span className="muted">{right}</span> : right}</div>;
/** Bagian yang bisa dilipat. Saat dibuka tampil sama seperti bagian lain. */
function Lipat({ title, sub, right, open: awal = false, children }: { title: string; sub: string; right?: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(awal);
  if (!open) return <section className="card !py-1"><button type="button" aria-expanded={false} aria-label={`Buka ${title}`} onClick={() => setOpen(true)} className="flex min-h-[64px] w-full items-center justify-between gap-3 text-left"><span><span className="block font-semibold">{title}</span><span className="muted block">{sub}</span></span><span className="text-muted"><Icon name="down" size={20} /></span></button></section>;
  return <div className="flex flex-col gap-2.5"><Judul right={<button type="button" aria-expanded aria-label={`Lipat ${title}`} onClick={() => setOpen(false)} className="muted flex min-h-[44px] items-center gap-1.5">{right ?? sub}<span className="rotate-180"><Icon name="down" size={16} /></span></button>}>{title}</Judul><Kartu>{children}</Kartu></div>;
}
const HURUF = ['S', 'S', 'R', 'K', 'J', 'S', 'A'];
const List = ({ items }: { items: Item[] }) => <>{items.map((x) => <Check key={x.key} on={x.on} title={x.title} right={x.step ? <span className="flex items-center gap-1.5">{x.right}<button type="button" aria-label={`Tambah satu: ${x.title}`} onClick={x.step} className="grid h-9 w-9 place-items-center rounded-lg bg-line text-ink"><Icon name="plus" size={16} /></button></span> : x.right} onToggle={x.toggle} onOpen={x.open} />)}</>;

/** Rutinitas bebas, dipisah supaya tidak memenuhi daftar hari ini. */
function Free({ title, items }: { title: string; items: Item[] }) {
  const [all, setAll] = useState(false); if (!items.length) return null;
  return <Card title={title} action={<span className="muted">{items.filter((x) => x.on).length} dari {items.length} selesai</span>}><List items={all ? items : items.slice(0, 4)} />{items.length > 4 && <button type="button" aria-expanded={all} aria-label={`${all ? 'Ringkas' : 'Lihat semua'}: ${title}`} className="btn-text text-sm" onClick={() => setAll(!all)}>{all ? 'Ringkas' : `Lihat semua (${items.length})`}</button>}</Card>;
}

/** Blok waktu di dalam jadwal. Garis ungu berarti sedang berjalan. */
function BarisBlok({ b, kini, buka }: { b: Blok; kini: Date; buka: () => void }) {
  const hm = `${String(kini.getHours()).padStart(2, '0')}:${String(kini.getMinutes()).padStart(2, '0')}`, lewat = b.selesai.slice(0, 5) <= hm, jalan = !lewat && b.mulai.slice(0, 5) <= hm;
  return <div className="flex min-h-[64px] items-center border-t border-line py-1.5 first:border-t-0 lg:min-h-[52px]"><span aria-hidden="true" className={`mr-3.5 h-10 w-1 shrink-0 rounded-full ${jalan ? 'bg-accent' : 'bg-edge'}`} /><button type="button" aria-label={`Ubah ${b.nama}`} onClick={buka} className="min-h-[44px] min-w-0 flex-1 text-left"><span className={`block [overflow-wrap:anywhere] ${lewat ? 'text-muted' : ''}`}>{b.nama}</span><span className="block text-sm text-muted">{clock(b.mulai)}–{clock(b.selesai)}, blok waktu</span></button>{jalan && <span className="ml-2 rounded-lg bg-active px-2.5 py-1 text-[13px] font-semibold text-link">Berjalan</span>}{lewat && <span className="muted ml-2">Lewat</span>}</div>;
}
/** Checklist pekan atau bulan: hitungannya selalu terlihat, isinya bisa dilipat. */
function Hitungan({ title, items }: { title: string; items: Item[] }) {
  const [open, setOpen] = useState(true), ok = items.filter((x) => x.on).length; if (!items.length) return null;
  return <div className="flex flex-col gap-2.5"><Judul right={<button type="button" aria-expanded={open} aria-label={`${open ? 'Lipat' : 'Buka'} ${title}`} onClick={() => setOpen(!open)} className="muted flex min-h-[44px] items-center gap-1.5">{ok} dari {items.length}<span className={open ? 'rotate-180' : ''}><Icon name="down" size={16} /></span></button>}>{title}</Judul><Kartu><div className="py-2"><Bar thick pct={(ok * 100) / items.length} /></div>{open && items.map((x) => <Baris key={x.key} x={x} />)}</Kartu></div>;
}
/** Tempat tercepat mencatat ide: ketik, Enter, langsung kosong lagi. Beberapa baris menjadi beberapa ide. */
function KotakIde({ simpan }: { simpan: (judul: string[]) => Promise<boolean> }) {
  const [t, setT] = useState(''), ref = useRef<HTMLTextAreaElement>(null), daftar = pecahIde(t), banyak = t.includes('\n');
  useEffect(() => { const e = ref.current; if (e) { e.style.height = '0'; e.style.height = `${Math.min(240, e.scrollHeight)}px`; } }, [t]);
  const kirim = async () => { if (!daftar.length) return; const lama = t; setT(''); ref.current?.focus(); if (!(await simpan(daftar))) setT((x) => (x ? `${lama}\n${x}` : lama)); };
  return <form onSubmit={(e) => { e.preventDefault(); void kirim(); }}><div className={`rounded-[18px] border-2 border-edge bg-card p-1.5 focus-within:border-accent ${banyak ? '' : 'flex items-end gap-2'}`}>
    <textarea ref={ref} rows={1} aria-label="Tulis ide" placeholder="Tulis ide…" enterKeyHint={banyak ? 'enter' : 'done'} value={t} maxLength={20000} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !banyak && !e.nativeEvent.isComposing) { e.preventDefault(); void kirim(); } }} className="block min-h-[46px] w-full min-w-0 flex-1 resize-none bg-transparent px-2.5 py-[11px] text-base leading-6 text-ink outline-none placeholder:text-muted" />
    <button type="submit" disabled={!daftar.length} className={`btn min-h-[46px] shrink-0 px-4 text-[15px] ${banyak ? 'ml-auto flex' : ''}`}>{daftar.length > 1 ? `Simpan ${daftar.length} ide` : 'Simpan'}</button></div>
    <p className="muted mt-1.5 px-0.5">{banyak ? 'Satu baris menjadi satu ide.' : 'Tekan Enter untuk menyimpan, lalu langsung tulis ide berikutnya.'}</p></form>;
}
const BarisIde = ({ x, sub, tekan, pilih, jadikan }: { x: Idea; sub: string; tekan: () => void; pilih: () => void; jadikan: () => void }) => (
  <div className="flex min-h-[64px] items-center gap-1 border-t border-line py-1.5 first:border-t-0"><Centang on={!!x.is_checked} title={x.title} onToggle={tekan} />
    <div className="min-w-0 flex-1"><button type="button" aria-label={`Pilihan untuk ${x.title}`} onClick={pilih} className={`block min-h-[30px] w-full text-left [overflow-wrap:anywhere] ${x.is_checked ? 'text-muted line-through' : ''}`}>{x.title}{x.description && <span className="muted block">{x.description}</span>}</button><div className="flex min-h-[26px] items-center justify-between gap-3"><span className="muted">{sub}</span>{!x.is_checked && <button type="button" aria-label={`Jadikan tugas: ${x.title}`} onClick={jadikan} className="-my-1.5 min-h-[40px] px-1 text-sm font-semibold text-link">Jadikan tugas</button>}</div></div></div>
);
/** Pilihan untuk satu ide, lalu kapan dikerjakan bila dijadikan tugas. */
function PilihIde({ ide, kapan: awal, t, onClose }: { ide: Idea; kapan: boolean; t: ReturnType<typeof useTasks>; onClose: () => void }) {
  const { settings } = useAuth(), form = useForm(), [kapan, setKapan] = useState(awal), [pick, setPick] = useState(false), [date, setDate] = useState(addDays(t.day, 2)), [busy, setBusy] = useState(false), besok = addDays(t.day, 1);
  const jadi = async (d: string | null) => { setBusy(true); if (await t.jadikanTugas(ide, d)) onClose(); else setBusy(false); };
  return <Lembar title={ide.title} sub={kapan ? 'Kapan mau dikerjakan?' : `Dicatat ${lalu(ide.created_at, settings.calendar).replace(/^[BKH]/, (c) => c.toLowerCase())}`} onClose={onClose}>
    {!kapan ? <>{!ide.is_checked && <button type="button" className="btn" onClick={() => setKapan(true)}>Jadikan tugas</button>}<button type="button" className="btn-2" onClick={() => { onClose(); form.open('ide-ubah', { id: ide.id }); }}>Ubah</button><button type="button" className="btn-2" onClick={() => { void t.flip('ideas', ide.id, !ide.is_checked); onClose(); }}>{ide.is_checked ? 'Kembalikan ke daftar' : 'Tandai selesai'}</button><button type="button" className="btn-danger" onClick={() => { void t.hapusIde(ide); onClose(); }}>Hapus</button></>
      : pick ? <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (date) void jadi(date); }}><input type="date" aria-label="Tanggal tugas" autoFocus className="field" min={t.day} value={date} onChange={(e) => setDate(e.target.value)} /><button type="submit" disabled={busy || !date} className="btn">Jadikan tugas</button></form>
      : <><button type="button" disabled={busy} className="btn" onClick={() => void jadi(t.day)}>Hari ini</button><button type="button" disabled={busy} className="btn-2" onClick={() => void jadi(besok)}>Besok, {dateText(besok, settings.calendar, true).replace(/ \d{4}( H)?$/, '').replace(',', '')}</button><button type="button" disabled={busy} className="btn-2" onClick={() => setPick(true)}>Pilih tanggal</button><button type="button" disabled={busy} className="btn-2" onClick={() => void jadi(null)}>Belum tahu, masukkan ke tugas dulu</button></>}
  </Lembar>;
}

function Tunda({ title, onPick, onClose }: { title: string; onPick: (d: string) => Promise<boolean>; onClose: () => void }) {
  const { settings } = useAuth(), [pick, setPick] = useState(false), [date, setDate] = useState(addDays(today(), 2)), [busy, setBusy] = useState(false), day = today();
  const go = async (d: string) => { setBusy(true); if (await onPick(d)) onClose(); else setBusy(false); };
  const nama = (d: string) => dateText(d, settings.calendar, true).replace(/ \d{4}( H)?$/, '').replace(',', '');
  return (
    <Lembar title={title} onClose={onClose}>
      {pick ? <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (date) void go(date); }}><input type="date" aria-label="Tanggal baru" autoFocus className="field" min={day} value={date} onChange={(e) => setDate(e.target.value)} /><button type="submit" disabled={busy || !date} className="btn">Pindahkan</button></form>
        : <>{([['Hari ini', day], [`Besok, ${nama(addDays(day, 1))}`, addDays(day, 1)], [`Pekan depan, ${nama(addDays(day, 7))}`, addDays(day, 7)]] as const).map(([t, d]) => <button key={t} type="button" disabled={busy} className="btn-2" onClick={() => void go(d)}>{t}</button>)}<button type="button" className="btn-2" onClick={() => setPick(true)}>Pilih tanggal</button></>}
    </Lembar>
  );
}

type Tab = 'hari' | 'rutin' | 'tugas' | 'ide';
export function Produktivitas() {
  const t = useTasks(), d = useData(), form = useForm(), lebar = useLebar(), { settings } = useAuth(), [params, setParams] = useSearchParams(), kini = new Date(useKini(30000)); const [all, setAll] = useState(false), [allIde, setAllIde] = useState(false), [pindah, setPindah] = useState<{ ids: string[]; title: string } | null>(null), [ide, setIde] = useState<{ x: Idea; kapan: boolean } | null>(null);
  const minta = params.get('tab'), tab: Tab = minta === 'rutin' || minta === 'tugas' || minta === 'ide' ? minta : 'hari', setTab = (v: Tab) => setParams(v === 'hari' ? {} : { tab: v }, { replace: true });
  if (t.failed) return <Page title="Produktivitas"><Failed retry={t.retry} /></Page>;
  if (!t.data) return <Page title="Produktivitas"><Loading /></Page>;
  const openTodos = t.todos.filter((x) => !x.is_completed || t.fresh(x.id)), doneTodos = t.todos.filter((x) => x.is_completed && !t.fresh(x.id)), openIdeas = t.ideas.filter((x) => !x.is_checked || t.fresh(x.id)), doneIdeas = t.ideas.filter((x) => x.is_checked && !t.fresh(x.id));
  const add = (jenis: string) => form.open('tugas', { jenis }), blok = (d.blok ?? []).filter((b) => blokBerlaku(b, t.day)), sekarang = blokKini(blok, t.day, kini);
  const week = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(t.mon, n));
  const tundaBtn = (x: Todo, text = 'Tunda'): [string, () => void] => [text, () => setPindah({ ids: [x.id], title: `${text} ${x.text}` })];
  const barisIde = (x: Idea) => <BarisIde key={x.id} x={x} sub={lalu(x.created_at, settings.calendar)} tekan={() => void t.flip('ideas', x.id, !x.is_checked)} pilih={() => setIde({ x, kapan: false })} jadikan={() => setIde({ x, kapan: true })} />;
  const lihat = (n: number, on: boolean, set: (v: boolean) => void, apa: string) => n > 0 && <button type="button" aria-expanded={on} aria-label={`${on ? 'Sembunyikan' : 'Lihat'} ${apa} yang selesai`} className="btn-text self-start" onClick={() => set(!on)}>{on ? 'Sembunyikan' : 'Lihat'} yang selesai ({n >= 100 ? '100 terakhir' : n})</button>;
  const kosong = <Card><Empty>Belum ada rutinitas atau tugas untuk hari ini.</Empty></Card>;

  /** Rutinitas dan blok waktu urut jam, lalu yang tanpa jam. */
  const jadwal = () => {
    const urut = [...t.dueR.map((r) => ({ jam: r.time?.slice(0, 5) ?? '99', el: <Baris key={r.id} x={t.rItem(r, clock(r.time))} /> })), ...blok.map((b) => ({ jam: b.mulai.slice(0, 5), el: <BarisBlok key={b.id} b={b} kini={kini} buka={() => form.open('blok-ubah', { id: b.id })} /> }))];
    return urut.sort((a, b) => a.jam.localeCompare(b.jam)).map((x) => x.el);
  };
  const hariIni = () => {
    const n = t.today.length, ok = t.today.filter((x) => x.on).length, undated = t.todos.filter((x) => !x.due_date && (!x.is_completed || t.fresh(x.id))), ada = n > 0 || blok.length > 0 || t.dueR.length > 0;
    return <>
      <KartuKini blok={sekarang} />
      {ada ? <><Judul right={n ? `${ok} dari ${n} selesai` : undefined}>Jadwal hari ini</Judul><Kartu>{jadwal()}{t.dueT.map((x) => { const it = t.tItem(x); return <Baris key={x.id} x={it.late ? it : { ...it, sub: ['Tugas hari ini', x.amount && rp(x.amount), x.agenda].filter(Boolean).join(', ') }} tunda={it.late ? tundaBtn(x) : undefined} />; })}</Kartu></> : !undated.length && !t.freeWeek.length && !t.freeMonth.length && kosong}
      <Hitungan title="Pekan ini" items={t.freeWeek} /><Hitungan title="Bulan ini" items={t.freeMonth} />
      {undated.length > 0 && <Lipat title="Belum dijadwalkan" sub={`${undated.length} tugas`}>{undated.map((x) => <Baris key={x.id} x={{ ...t.tItem(x), sub: t.tItem(x).sub.replace(/^Belum dijadwalkan(, )?/, '') }} tunda={tundaBtn(x, 'Jadwalkan')} />)}</Lipat>}
      <button type="button" className="btn-2 mt-1" onClick={() => add('rutinitas')}>Tambah</button>
    </>;
  };
  const rutinitas = () => <>
    {([['Harian', 'daily'], ['Mingguan', 'weekly'], ['Bulanan', 'monthly']] as const).map(([name, k], no) => { const list = t.routines.filter((r) => r.frequency === k); return list.length > 0 && <div key={k} className="flex flex-col gap-2.5"><Judul right={!no || k === 'weekly' && !t.routines.some((r) => r.frequency === 'daily') ? '30 hari terakhir' : undefined}>{name}</Judul><Kartu>{list.map((r) => {
      const sub = [scheduleText(r) === 'Setiap hari' ? '' : scheduleText(r), clock(r.time), r.target ? `${r.target}${r.unit ? ` ${r.unit}` : ' kali'}` : ''].filter(Boolean).join(', ');
      if (k === 'monthly' || (k === 'weekly' && !r.days?.length)) { const it = { ...t.rItem(r, ''), sub }; return <Baris key={r.id} x={isDue(r, t.day) ? it : { ...it, on: false, step: undefined, toggle: it.open }} />; }
      return <div key={r.id} className="border-t border-line py-3 first:border-t-0"><button type="button" aria-label={`Ubah ${r.name}`} onClick={() => form.open('rutinitas-ubah', { id: r.id })} className="flex min-h-[44px] w-full items-start justify-between gap-3 text-left"><span className="min-w-0"><span className="block [overflow-wrap:anywhere]">{r.name}</span>{sub && <span className="muted block">{sub}</span>}</span><span className="shrink-0 text-[15px] font-semibold">{t.bulan(r)}</span></button>
        <div className="-mx-1 mt-1 flex">{week.map((d, i) => { const on = t.done(r, d), off = t.skipped(r, d), need = isDue(r, d); return <button key={d} type="button" role="checkbox" aria-checked={on} aria-label={`${r.name}, ${dateText(d)}${off ? ', libur' : ''}`} disabled={!need || off || d > t.day} onClick={() => void t.mark(r, d)} className="grid h-11 w-9 place-items-center"><span className={`grid h-7 w-7 place-items-center rounded-lg text-xs ${on ? 'bg-accent font-bold text-bg' : off ? 'border border-dashed border-edge text-muted' : need ? `border text-muted ${d === t.day ? 'border-link text-ink' : 'border-edge'}` : 'text-muted opacity-50'}`}>{off ? 'L' : HURUF[i]}</span></button>; })}</div></div>;
    })}</Kartu></div>; })}
    {!t.routines.length && <Card><Empty>Belum ada rutinitas.</Empty></Card>}
    {t.routines.length > 0 && <p className="muted px-0.5">L berarti libur. Hari libur tidak mengurangi hasil.</p>}
    <button type="button" className="btn-2 mt-1" onClick={() => add('rutinitas')}>Tambah rutinitas</button>
  </>;
  const tugas = () => {
    const late = openTodos.filter((x) => x.due_date && x.due_date < t.day), now = t.todos.filter((x) => x.due_date === t.day), later = [...openTodos.filter((x) => x.due_date && x.due_date > t.day), ...openTodos.filter((x) => !x.due_date)], tua = doneTodos.filter((x) => x.due_date !== t.day), telat = late.filter((x) => !x.is_completed);
    return <>
      {!late.length && !now.length && !later.length && <Card title="Tugas"><Empty>Semua tugas sudah selesai.</Empty></Card>}
      {late.length > 0 && <><Judul right={telat.length > 1 ? <button type="button" className="btn-text" onClick={() => setPindah({ ids: telat.map((x) => x.id), title: `Pindahkan ${telat.length} tugas` })}>Pindahkan semua</button> : undefined}>Terlambat</Judul><Kartu>{late.map((x) => <Baris key={x.id} x={t.tItem(x)} tunda={tundaBtn(x)} />)}</Kartu></>}
      {now.length > 0 && <><Judul>Hari ini</Judul><Kartu>{now.map((x) => <Baris key={x.id} x={{ ...t.tItem(x), sub: t.tItem(x).sub.replace(/^Hari ini(, )?/, '') }} />)}</Kartu></>}
      {later.length > 0 && <><Judul>Nanti</Judul><Kartu>{later.map((x) => <Baris key={x.id} x={t.tItem(x)} />)}</Kartu></>}
      {lihat(tua.length, all, setAll, 'tugas')}{all && tua.length > 0 && <Kartu>{tua.map((x) => <Baris key={x.id} x={t.tItem(x)} />)}</Kartu>}
      <button type="button" className="btn-2 mt-1" onClick={() => add('tugas')}>Tambah tugas</button>
    </>;
  };
  const daftarIde = () => <>
    <KotakIde simpan={t.catatIde} />
    {openIdeas.length ? <><Judul right={`${openIdeas.filter((x) => !x.is_checked).length} ide`}>Belum diolah</Judul><Kartu>{openIdeas.map(barisIde)}</Kartu></> : <Card><Empty>Belum ada ide yang dicatat. Bisa juga dari Telegram: kirim “ide” lalu isinya.</Empty></Card>}
    {lihat(doneIdeas.length, allIde, setAllIde, 'ide')}{allIde && doneIdeas.length > 0 && <Kartu>{doneIdeas.map(barisIde)}</Kartu>}
  </>;
  const laptop = () => {
    const groups = [...new Set(openTodos.map((x) => x.agenda || ''))].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b))), table = t.routines.filter((r) => r.frequency !== 'monthly' && (r.frequency === 'daily' || r.days?.length)), telat = openTodos.filter((x) => !x.is_completed && x.due_date && x.due_date < t.day);
    const baris = (list: Todo[]) => list.map((x) => { const it = t.tItem(x); return <Check key={x.id} on={it.on} title={it.title} right={<span className="flex items-center gap-2">{[x.amount && rp(x.amount), it.right].filter(Boolean).join(', ')}{it.late && <button type="button" aria-label={`Tunda ${x.text}`} className="btn-text text-sm" onClick={tundaBtn(x)[1]}>Tunda</button>}</span>} onToggle={it.toggle} onOpen={it.open} />; });
    return <>
      <KartuKini blok={sekarang} />
      <div className="grid grid-cols-3 items-start gap-5">
        <Card title={d.blok ? 'Jadwal hari ini' : 'Rutinitas hari ini'}>{t.dueR.length || blok.length ? jadwal() : <Empty>Tidak ada jadwal hari ini.</Empty>}</Card>
        <div className="flex flex-col gap-3">{openTodos.length ? groups.map((g, i) => <Card key={g} title={g || 'Tugas'} action={!i && telat.length > 1 ? <button type="button" className="btn-text text-sm" onClick={() => setPindah({ ids: telat.map((x) => x.id), title: `Pindahkan ${telat.length} tugas` })}>Pindahkan {telat.length} yang terlambat</button> : undefined}>{baris(openTodos.filter((x) => (x.agenda || '') === g))}</Card>) : <Card title="Tugas"><Empty>Semua tugas sudah selesai.</Empty></Card>}
          {lihat(doneTodos.length, all, setAll, 'tugas')}{all && doneTodos.length > 0 && <Card>{baris(doneTodos)}</Card>}
          <div className="mt-2 flex flex-col gap-5"><Free title="Pekan ini" items={t.freeWeek} /><Free title="Bulan ini" items={t.freeMonth} /></div></div>
        <div className="flex flex-col gap-2.5"><h2 className="h2">Ide</h2>{daftarIde()}</div>
      </div>
      <Card title="Jadwal pekan ini" className="overflow-x-auto"><p className="muted mb-3">{shortDate(week[0], settings.calendar)} sampai {dateText(week[6], settings.calendar)}</p>
        {table.length ? <table className="t"><thead><tr><th scope="col">Rutinitas</th><th scope="col">Jam</th>{week.map((d) => <th key={d} scope="col" className={d === t.day ? '!text-link' : ''}>{HARI_PENDEK[weekday(d)]} {dayNumber(d, settings.calendar)}</th>)}<th scope="col">30 hari</th></tr></thead>
          <tbody>{table.map((r) => <tr key={r.id}><td className="font-semibold"><button type="button" aria-label={`Ubah ${r.name}`} className="min-h-[36px] text-left [overflow-wrap:anywhere]" onClick={() => form.open('rutinitas-ubah', { id: r.id })}>{r.name}</button></td><td>{clock(r.time) || '–'}</td>{week.map((d) => <td key={d}>{t.skipped(r, d) ? <span className="text-muted">Libur</span> : isDue(r, d) ? <button type="button" role="checkbox" aria-checked={t.done(r, d)} disabled={d > t.day} aria-label={`${r.name}, ${dateText(d)}`} onClick={() => void t.mark(r, d)} className="-ml-2 grid h-9 w-9 place-items-center disabled:opacity-40"><span className={`h-5 w-5 rounded-md ${t.done(r, d) ? 'bg-accent' : 'border-2 border-[#8b9bb8]'}`} /></button> : <span className="text-muted">–</span>}</td>)}<td className="whitespace-nowrap">{t.bulan(r) || '–'}</td></tr>)}</tbody></table> : <Empty action={<button type="button" className="btn-text" onClick={() => add('rutinitas')}>Tambah rutinitas</button>}>Belum ada rutinitas harian atau mingguan.</Empty>}</Card>
      {t.routines.some((r) => r.frequency === 'monthly' && r.day_of_month) && <Card title="Bulanan"><List items={t.routines.filter((r) => r.frequency === 'monthly' && r.day_of_month).map((r) => { const it = t.rItem(r, ''); return { ...it, right: scheduleText(r), step: undefined }; })} /></Card>}
    </>;
  };
  return (
    <Page title="Produktivitas" sub={dateText(t.day, settings.calendar, true)} actions={<button type="button" className="btn" onClick={() => add('rutinitas')}>Tambah</button>}>
      {lebar ? laptop() : <><Seg label="Bagian" value={tab} onChange={setTab} options={[['hari', 'Hari ini'], ['rutin', 'Rutinitas'], ['tugas', 'Tugas'], ['ide', 'Ide']]} /><div key={tab} className="flex flex-col gap-2.5">{tab === 'hari' ? hariIni() : tab === 'rutin' ? rutinitas() : tab === 'tugas' ? tugas() : daftarIde()}</div></>}
      {ide && <PilihIde key={ide.x.id + ide.kapan} ide={ide.x} kapan={ide.kapan} t={t} onClose={() => setIde(null)} />}
      {pindah && <Tunda title={pindah.title} onPick={(d) => t.tunda(pindah.ids, d)} onClose={() => setPindah(null)} />}
    </Page>
  );
}
