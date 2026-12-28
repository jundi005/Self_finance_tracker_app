import { useEffect, useMemo, useState } from 'react';
import { diffDays, dueText, today } from '../lib/dates.ts';
import { rp } from '../lib/format.ts';
import { supabase } from '../lib/supabase.ts';
import { isDue, logDate, type Routine } from '../lib/routines.ts';
import { pushOn } from '../lib/push.ts';
import { useAuth } from './auth.tsx';
import { budgetLines, loadTransactions, useData } from './data.tsx';

export interface Alert { key: string; title: string; sub: string; to: string }
let cache: { uid: string; rev: number; lines: ReturnType<typeof budgetLines> } | null = null;

/** Hal yang perlu diperhatikan, dihitung dari data terbaru (tidak disimpan). */
export function useAlerts(): Alert[] {
  const d = useData(), { settings, endsAt, active, profile, session } = useAuth(), uid = session?.user.id ?? '';
  const [lines, setLines] = useState(cache?.uid === uid ? cache.lines : []);
  useEffect(() => {
    if (d.status !== 'siap') return;
    if (cache?.uid === uid && cache.rev === d.rev) { setLines(cache.lines); return; }
    const rev = d.rev;
    loadTransactions(d.period.start, d.period.end).then((rows) => { cache = { uid, rev, lines: budgetLines(d.categories, d.budgets, rows) }; setLines(cache.lines); }, () => {});
  }, [d, uid]);
  return useMemo(() => {
    const out: Alert[] = [];
    if (active && endsAt && profile?.role !== 'admin') { const n = Math.ceil((new Date(endsAt).getTime() - Date.now()) / 864e5); if (n <= 7) out.push({ key: 'masa', title: `Masa aktif sisa ${n} hari`, sub: 'Pilih paket supaya tetap bisa mencatat', to: '/langganan' }); }
    for (const x of d.recurring) if (x.is_active && x.next_date <= today() && (!x.auto || x.next_date < today()))
      out.push({ key: 'r' + x.id, title: `${x.name}, ${rp(x.amount)}`, sub: x.auto ? 'Belum tercatat, periksa rekeningnya' : 'Waktunya dicatat', to: '/berulang' });
    for (const g of d.goals) if (g.auto && g.auto !== 'salary' && g.auto_next && g.auto_next < today()) out.push({ key: 'g' + g.id, title: `Setoran ${g.name} tertunda`, sub: `Saldo ${d.walletName(g.auto_wallet)} belum cukup`, to: '/tabungan' });
    if (d.titipan > 0 && d.saldo < 0) out.push({ key: 'titipan', title: `Titipan terpakai ${rp(-d.saldo)}`, sub: 'Isi rekening lebih kecil dari titipan orang lain', to: '/titipan' });
    if (settings.remind_debt) for (const x of d.debts) if (x.remind !== false && x.remaining_amount > 0 && x.due_date && diffDays(x.due_date, today()) <= 3)
      out.push({ key: x.id, title: `${x.type === 'payable' ? 'Hutang ke' : 'Piutang dari'} ${x.person_name}, ${rp(x.remaining_amount)}`, sub: `Jatuh tempo ${dueText(x.due_date)}`, to: '/hutang' });
    if (settings.remind_budget) for (const l of lines) if (l.budget > 0 && l.used >= l.budget * 0.8)
      out.push({ key: 'b' + l.id, title: l.used > l.budget ? `Budget ${l.name} lewat ${rp(l.used - l.budget)}` : `Budget ${l.name} terpakai ${Math.floor((l.used * 100) / l.budget)}%`, sub: `${rp(l.used)} dari ${rp(l.budget)}`, to: '/budget' });
    return out;
  }, [d.debts, d.recurring, d.goals, d.titipan, d.saldo, lines, settings, endsAt, active, profile]);
}

export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
export async function notify(title: string, body: string) {
  if (!canNotify() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: '/icon-192.png' }); else new Notification(title, { body, icon: '/icon-192.png' });
  } catch { /* sebagian browser ponsel menolak; pengingat tetap terkirim lewat Telegram */ }
}
/** Cadangan selama aplikasi terbuka, untuk perangkat yang belum menyalakan notifikasi. */
export function useLocalReminders() {
  const { settings, active } = useAuth();
  useEffect(() => {
    if (!settings.remind_routine || !active) return;
    const sent = new Set<string>();
    const tick = async () => {
      if (pushOn() || !canNotify() || Notification.permission !== 'granted') return; // yang sudah menyalakan notifikasi diingatkan oleh server
      const now = new Date(), hm = now.toTimeString().slice(0, 5), day = today();
      const { data } = await supabase.from('routines').select('*').eq('is_active', true).eq('remind', true).gte('time', hm + ':00').lte('time', hm + ':59');
      for (const r of (data ?? []) as Routine[]) {
        const key = r.id + day;
        if (!isDue(r, day) || sent.has(key)) continue;
        sent.add(key);
        const libur = await supabase.from('routine_progress').select('*', { count: 'exact', head: true }).eq('routine_id', r.id).eq('log_date', logDate(r, day)).is('skipped', true); if (libur.count) continue;
        const { count } = await supabase.from('routine_logs').select('*', { count: 'exact', head: true }).eq('routine_id', r.id).eq('log_date', logDate(r, day));
        if (!count) void notify('Waktunya rutinitas', r.name);
      }
    };
    const t = setInterval(() => void tick(), 60000);
    return () => clearInterval(t);
  }, [settings.remind_routine, active]);
}
