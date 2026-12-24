import { useMemo, useState } from 'react';
import { supabase, errorText, fetchAll } from '../lib/supabase.ts';
import { addDays, clock, dateText, dayNumber, diffDays, dueText, HARI_PENDEK, monday, shortDate, today, weekday } from '../lib/dates.ts';
import { isDue, logDate, scheduleText, type Routine } from '../lib/routines.ts';
import type { Idea, Todo } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Card, Check, Empty, Failed, Loading, Seg } from '../ui/kit.tsx';
import { Page, useForm } from '../ui/shell.tsx';

interface Item { key: string; title: string; right: string; on: boolean; toggle: () => void; open: () => void }

export function useTasks() {
  const { session, settings } = useAuth(), toast = useToast(), form = useForm(); const day = today(), mon = monday(day);
  const q = useQuery(async () => {
    const from = mon < day.slice(0, 8) + '01' ? mon : day.slice(0, 8) + '01';
    const [r, t, i, logs] = await Promise.all([
      supabase.from('routines').select('*').eq('is_active', true).order('time', { nullsFirst: false }).order('created_at'),
      Promise.all([
        fetchAll<Todo>((a, b) => supabase.from('todos').select('*').not('is_completed', 'is', true).order('due_date', { nullsFirst: false }).order('created_at', { ascending: false }).order('id').range(a, b)),
        supabase.from('todos').select('*').is('is_completed', true).order('due_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(100),
      ]),
      supabase.from('ideas').select('*').order('created_at', { ascending: false }),
      fetchAll<{ routine_id: string; log_date: string }>((a, b) => supabase.from('routine_logs').select('routine_id,log_date').gte('log_date', from).lte('log_date', addDays(mon, 6)).order('routine_id').order('log_date').range(a, b)),
    ]);
    if (r.error || t[1].error || i.error) throw r.error ?? t[1].error ?? i.error;
    return { routines: r.data as Routine[], todos: [...t[0], ...(t[1].data as Todo[])], ideas: i.data as Idea[], logs: new Set(logs.map((l) => l.routine_id + l.log_date)) };
  }, [day]);
  const data = q.data;
  const fail = (e: unknown) => { toast(errorText(e), true); q.retry(); };

  const mark = async (r: Routine, date: string) => {
    if (!data) return; const ld = logDate(r, date), k = r.id + ld, on = data.logs.has(k), logs = new Set(data.logs);
    if (on) logs.delete(k); else logs.add(k); q.set({ ...data, logs });
    const { data: res, error } = on ? await supabase.from('routine_logs').delete().eq('routine_id', r.id).eq('log_date', ld).select() : await supabase.from('routine_logs').upsert({ routine_id: r.id, log_date: ld, user_id: session!.user.id }, { ignoreDuplicates: true }).select();
    if (error || (on && !res?.length)) fail(error ?? { code: '42501' });
  };
  const flip = async (table: 'todos' | 'ideas', x: Todo | Idea) => {
    if (!data) return; const col = table === 'todos' ? 'is_completed' : 'is_checked', now = !(x as unknown as Record<string, unknown>)[col];
    q.set({ ...data, [table]: (data[table] as (Todo | Idea)[]).map((y) => (y.id === x.id ? { ...y, [col]: now } : y)) });
    const { data: res, error } = await supabase.from(table).update({ [col]: now }).eq('id', x.id).select(); if (error || !res?.length) fail(error ?? { code: '42501' });
  };
  const done = (r: Routine, date: string) => !!data?.logs.has(r.id + logDate(r, date));
  const rItem = (r: Routine, right: string, date = day): Item => ({ key: r.id + date, title: r.name, right, on: done(r, date), toggle: () => void mark(r, date), open: () => form.open('rutinitas-ubah', { id: r.id }) });
  const tItem = (t: Todo): Item => ({ key: t.id, title: t.text, right: t.due_date ? (diffDays(t.due_date, day) > 7 ? shortDate(t.due_date, settings.calendar) : dueText(t.due_date).replace(/^./, (c) => c.toUpperCase())) : '', on: !!t.is_completed, toggle: () => void flip('todos', t), open: () => form.open('tugas-ubah', { id: t.id }) });
  const iItem = (i: Idea): Item => ({ key: i.id, title: i.title, right: '', on: !!i.is_checked, toggle: () => void flip('ideas', i), open: () => form.open('ide-ubah', { id: i.id }) });
  const routines = data?.routines ?? [], todos = data?.todos ?? [], ideas = data?.ideas ?? [];
  const fixed = (r: Routine) => r.frequency === 'daily' || !!r.days?.length || !!r.day_of_month;
  const dueR = routines.filter((r) => fixed(r) && isDue(r, day)), dueT = todos.filter((t) => t.due_date && t.due_date <= day && (!t.is_completed || t.due_date === day));
  // Yang tanpa hari tertentu: cukup sekali dalam sepekan atau sebulan.
  const free = (['weekly', 'monthly'] as const).map((k) => routines.filter((r) => !fixed(r) && r.frequency === k).map((r) => rItem(r, '')).sort((a, b) => Number(a.on) - Number(b.on)));
  return { ...q, routines, freeWeek: free[0], freeMonth: free[1], todos, ideas, day, mon, done, mark, rItem, tItem, iItem, dueR, dueT, today: [...dueR.map((r) => rItem(r, clock(r.time))), ...dueT.map(tItem)] };
}

const List = ({ items }: { items: Item[] }) => <>{items.map((x) => <Check key={x.key} on={x.on} title={x.title} right={x.right} onToggle={x.toggle} onOpen={x.open} />)}</>;

/** Rutinitas bebas, dipisah supaya tidak memenuhi daftar hari ini. */
function Free({ title, items }: { title: string; items: Item[] }) {
  const [all, setAll] = useState(false); if (!items.length) return null;
  return <Card title={title} action={<span className="muted">{items.filter((x) => x.on).length} dari {items.length} selesai</span>}><List items={all ? items : items.slice(0, 4)} />{items.length > 4 && <button type="button" aria-expanded={all} aria-label={`${all ? 'Ringkas' : 'Lihat semua'}: ${title}`} className="btn-text text-sm" onClick={() => setAll(!all)}>{all ? 'Ringkas' : `Lihat semua (${items.length})`}</button>}</Card>;
}

export function Produktivitas() {
  const t = useTasks(), form = useForm(), { settings } = useAuth(); const [tab, setTab] = useState<'hari' | 'rutin' | 'tugas'>('hari'), [all, setAll] = useState(false);
  const openTodos = useMemo(() => t.todos.filter((x) => !x.is_completed), [t.todos]), doneTodos = t.todos.filter((x) => x.is_completed), openIdeas = t.ideas.filter((x) => !x.is_checked);
  const groups = [...new Set(openTodos.map((x) => x.agenda || ''))].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)));
  const add = (jenis: string) => form.open('tugas', { jenis });
  const cls = (n: string, extra = '') => `${tab === n ? '' : 'hidden'} lg:block ${extra}`;
  const week = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(t.mon, n)), table = t.routines.filter((r) => r.frequency !== 'monthly' && (r.frequency === 'daily' || r.days?.length));
  const ideaRows = openIdeas.length ? openIdeas.map((x) => <div key={x.id} className="border-t border-line pt-2"><Check on={false} title={x.title} onToggle={t.iItem(x).toggle} onOpen={t.iItem(x).open} /><div className="pl-9">{x.description && <p className="muted pb-0.5 [overflow-wrap:anywhere]">{x.description}</p>}<button type="button" aria-label={`Jadikan tugas: ${x.title}`} className="btn-text text-sm" onClick={() => form.open('tugas', { jenis: 'tugas', arah: x.id })}>Jadikan tugas</button></div></div>) : <Empty>Belum ada ide yang dicatat.</Empty>;
  if (t.failed) return <Page title="Produktivitas"><Failed retry={t.retry} /></Page>;
  if (!t.data) return <Page title="Produktivitas"><Loading /></Page>;
  return (
    <Page title="Produktivitas" sub={dateText(t.day, settings.calendar, true)} actions={<button type="button" className="btn" onClick={() => add('rutinitas')}>Tambah</button>}>
      <div className="lg:hidden"><Seg label="Bagian" value={tab} onChange={setTab} options={[['hari', 'Hari ini'], ['rutin', 'Rutinitas'], ['tugas', 'Tugas']]} /></div>
      <div className="grid items-start gap-3 lg:grid-cols-3 lg:gap-5">
        <div className={cls('hari')}><Card title={<span><span className="lg:hidden">Rutinitas</span><span className="hidden lg:inline">Rutinitas hari ini</span></span>}>{t.dueR.length ? <List items={t.dueR.map((r) => t.rItem(r, clock(r.time)))} /> : <Empty>Tidak ada rutinitas hari ini.</Empty>}</Card></div>
        <div className={cls('hari', 'lg:!hidden')}><Card title="Tugas">{t.dueT.length ? <List items={t.dueT.map(t.tItem)} /> : <Empty>Tidak ada tugas yang jatuh tempo hari ini.</Empty>}</Card></div>
        {tab === 'hari' && <div className="flex flex-col gap-3 lg:hidden"><Free title="Pekan ini" items={t.freeWeek} /><Free title="Bulan ini" items={t.freeMonth} /></div>}
        <div className={cls('tugas', 'flex flex-col gap-3')}>{openTodos.length ? groups.map((g) => <Card key={g} title={g || 'Tugas'} className="mb-3 last:mb-0"><List items={openTodos.filter((x) => (x.agenda || '') === g).map(t.tItem)} /></Card>) : <Card title="Tugas"><Empty>Semua tugas sudah selesai.</Empty></Card>}
          {doneTodos.length > 0 && <button type="button" aria-expanded={all} className="btn-text" onClick={() => setAll(!all)}>{all ? 'Sembunyikan' : 'Lihat'} yang selesai ({doneTodos.length >= 100 ? '100 terakhir' : doneTodos.length})</button>}{all && <Card><List items={doneTodos.slice(0, 100).map(t.tItem)} /></Card>}
          <div className="mt-5 hidden flex-col gap-5 lg:flex"><Free title="Pekan ini" items={t.freeWeek} /><Free title="Bulan ini" items={t.freeMonth} /></div></div>
        <div className={cls('tugas')}><Card title="Ide">{ideaRows}</Card></div>
      </div>
      <div className={cls('rutin')}>
        <div className="flex flex-col gap-3 lg:hidden">{([['Harian', 'daily'], ['Mingguan', 'weekly'], ['Bulanan', 'monthly']] as const).map(([n, k]) => { const list = t.routines.filter((r) => r.frequency === k); return list.length > 0 && <Card key={k} title={n}><List items={list.map((r) => { const it = t.rItem(r, [scheduleText(r) === 'Setiap hari' ? '' : scheduleText(r), clock(r.time)].filter(Boolean).join(', ')); return isDue(r, t.day) ? it : { ...it, on: false, toggle: it.open }; })} /></Card>; })}{!t.routines.length && <Card><Empty>Belum ada rutinitas.</Empty></Card>}</div>
        <Card title="Jadwal pekan ini" className="hidden overflow-x-auto lg:block"><p className="muted mb-3">{shortDate(week[0], settings.calendar)} sampai {dateText(week[6], settings.calendar)}</p>
          {table.length ? <table className="t"><thead><tr><th scope="col">Rutinitas</th><th scope="col">Jam</th>{week.map((d) => <th key={d} scope="col" className={d === t.day ? '!text-link' : ''}>{HARI_PENDEK[weekday(d)]} {dayNumber(d, settings.calendar)}</th>)}</tr></thead>
            <tbody>{table.map((r) => <tr key={r.id}><td className="font-semibold"><button type="button" aria-label={`Ubah ${r.name}`} className="min-h-[36px] text-left [overflow-wrap:anywhere]" onClick={() => form.open('rutinitas-ubah', { id: r.id })}>{r.name}</button></td><td>{clock(r.time) || '–'}</td>{week.map((d) => <td key={d}>{isDue(r, d) ? <button type="button" role="checkbox" aria-checked={t.done(r, d)} disabled={d > t.day} aria-label={`${r.name}, ${dateText(d)}`} onClick={() => void t.mark(r, d)} className="-ml-2 grid h-9 w-9 place-items-center disabled:opacity-40"><span className={`h-5 w-5 rounded-md ${t.done(r, d) ? 'bg-accent' : 'border-2 border-[#8b9bb8]'}`} /></button> : <span className="text-muted">–</span>}</td>)}</tr>)}</tbody></table> : <Empty action={<button type="button" className="btn-text" onClick={() => add('rutinitas')}>Tambah rutinitas</button>}>Belum ada rutinitas harian atau mingguan.</Empty>}</Card>
        {t.routines.some((r) => r.frequency === 'monthly' && r.day_of_month) && <Card title="Bulanan" className="mt-5 hidden lg:block"><List items={t.routines.filter((r) => r.frequency === 'monthly' && r.day_of_month).map((r) => t.rItem(r, scheduleText(r)))} /></Card>}
      </div>
      <button type="button" className="btn-2 lg:hidden" onClick={() => add(tab === 'tugas' ? 'tugas' : 'rutinitas')}>{tab === 'rutin' ? 'Tambah rutinitas' : tab === 'tugas' ? 'Tambah tugas atau ide' : 'Tambah rutinitas atau tugas'}</button>
    </Page>
  );
}
