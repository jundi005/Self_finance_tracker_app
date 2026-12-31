import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchAll, supabase } from '../lib/supabase.ts';
import { addDays, periodOf, today, type Period } from '../lib/dates.ts';
import type { Blok, Budget, Business, Category, Debt, GoalPlan, Penitip, Recurring, Transaction, Wallet } from '../types.ts';
import { useAuth } from './auth.tsx';

interface Data {
  wallets: Wallet[]; open: Wallet[]; categories: Category[]; businesses: Business[]; debts: Debt[]; budgets: Budget[]; recurring: Recurring[]; period: Period;
  /** Salah bila tabel fitur baru belum dipasang di server; menunya disembunyikan, bagian lain tetap jalan. */
  extra: boolean;
  /** Rencana setoran tabungan, tanpa jumlahnya. "plus" salah bila pembaruan tabungan belum dipasang di server. */
  goals: GoalPlan[]; plus: boolean;
  /** Titipan orang lain. Kosong (null) bila belum dipasang di server. "saldo" adalah uang sendiri: isi rekening aktif di luar titipan. */
  penitip: Penitip[] | null; titipan: number; saldo: number;
  /** Blok waktu. Kosong (null) bila pembaruan produktivitas belum dipasang di server. */
  blok: Blok[] | null;
  status: 'memuat' | 'gagal' | 'siap'; rev: number; reload: () => Promise<void>; walletName: (id: string | null) => string;
}
const Ctx = createContext<Data>(null!);
export const useData = () => useContext(Ctx);

const budgetsOf = (p: Period) => supabase.from('monthly_budgets').select('category_id,amount,month,year,calendar_type').eq('month', p.month).eq('year', p.year).eq('calendar_type', p.calendar);

export function DataProvider({ children }: { children: ReactNode }) {
  const { settings, active } = useAuth();
  const [d, setD] = useState<Pick<Data, 'wallets' | 'categories' | 'businesses' | 'debts' | 'budgets' | 'recurring' | 'extra' | 'goals' | 'plus' | 'penitip' | 'blok'>>({ wallets: [], categories: [], businesses: [], debts: [], budgets: [], recurring: [], extra: false, goals: [], plus: false, penitip: null, blok: null });
  const [status, setStatus] = useState<Data['status']>('memuat');
  const [rev, setRev] = useState(0);
  const carried = useRef(''), ran = useRef('');
  const day = today();
  const period = useMemo(() => periodOf(day, settings.calendar), [day, settings.calendar]);

  const reload = useCallback(async () => {
    const r = await Promise.all([
      supabase.from('wallet_accounts').select('id,name,kind,balance,is_archived,created_at').order('created_at'),
      supabase.from('finance_categories').select('id,name').order('name'),
      supabase.from('business_names').select('id,name').order('name'),
      fetchAll<Debt>((a, b) => supabase.from('debts').select('*').order('due_date', { nullsFirst: false }).order('id').range(a, b)).then((data) => ({ data, error: null })),
      budgetsOf(period),
      supabase.from('recurring').select('id,name,type,amount,category,business,wallet_account_id,frequency,next_date,anchor,auto,is_active').order('next_date'),
      supabase.from('goals').select('id,name,auto,auto_amount,auto_percent,auto_next,auto_wallet').order('created_at'),
      supabase.from('penitip').select('id,nama,kelompok,wa,arsip,terima,pakai,kembali,sisa,terakhir').order('nama').limit(1000),
      supabase.from('blok_waktu').select('id,nama,mulai,selesai,hari,tanggal,ingat_mulai,ingat_selesai').or(`tanggal.is.null,tanggal.gte.${addDays(today(), -1)}`).order('mulai'),
    ]).catch(() => null);
    if (!r || r.slice(0, 5).some((x) => x.error)) { setStatus((s) => (s === 'siap' ? s : 'gagal')); return; }
    setD({ wallets: r[0].data as Wallet[], categories: r[1].data as Category[], businesses: r[2].data as Business[], debts: r[3].data as Debt[], budgets: r[4].data as Budget[], recurring: (r[5].data ?? []) as Recurring[], extra: !r[5].error, goals: (r[6].data ?? []) as GoalPlan[], plus: !r[6].error, penitip: r[7].error ? null : (r[7].data as Penitip[]), blok: r[8].error ? null : (r[8].data as Blok[]) });
    setStatus('siap'); setRev((n) => n + 1);
  }, [period]);
  useEffect(() => { void reload(); }, [reload]);
  // Bulan baru tanpa budget mengikuti bulan sebelumnya. Dicoba sekali per bulan, dan boleh gagal.
  const month = `${period.calendar} ${period.year}-${period.month}`, empty = status === 'siap' && !d.budgets.length;
  useEffect(() => {
    if (!active || !empty || carried.current === month) return; carried.current = month;
    supabase.rpc('carry_budgets', { p_month: period.month, p_year: period.year, p_calendar: period.calendar }).then(({ data }) => { if (data) void reload(); }, () => { carried.current = ''; });
  }, [active, empty, month, period, reload]);
  // Transaksi berulang yang otomatis dicatat saat aplikasi dibuka, tidak menunggu jadwal server.
  const due = active && d.recurring.some((r) => r.auto && r.is_active && r.next_date <= day) || active && d.goals.some((g) => g.auto && g.auto !== 'salary' && g.auto_next && g.auto_next <= day);
  useEffect(() => {
    if (!due || ran.current === day) return; ran.current = day;
    supabase.rpc('run_recurring').then(({ data }) => { if (data) void reload(); }, () => { ran.current = ''; });
  }, [due, day, reload]);
  // Muat ulang saat aplikasi dibuka kembali, supaya perubahan dari perangkat lain atau Telegram terlihat.
  useEffect(() => {
    let last = Date.now();
    const f = () => { if (document.visibilityState === 'visible' && Date.now() - last > 30000) { last = Date.now(); void reload(); } };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, [reload]);

  const value = useMemo<Data>(() => { const open = d.wallets.filter((w) => !w.is_archived), titipan = sum(d.penitip ?? [], (p) => Math.max(0, Number(p.sisa))); return ({ ...d, open, titipan, saldo: sum(open, (w) => Number(w.balance)) - titipan, period, status, rev, reload, walletName: (id) => d.wallets.find((w) => w.id === id)?.name ?? 'Tanpa rekening' }); }, [d, period, status, rev, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Mengambil data halaman; dimuat ulang otomatis setiap ada perubahan data. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]) {
  const { rev } = useData();
  const key = JSON.stringify(deps); // data milik rentang lain tidak boleh tampil di bawah judul rentang ini
  const [s, setS] = useState<{ key: string; data: T | null; failed: boolean }>({ key, data: null, failed: false });
  const [again, setAgain] = useState(0);
  const turn = useRef(0);
  useEffect(() => {
    const my = ++turn.current;
    fn().then((data) => { if (my === turn.current) setS({ key, data, failed: false }); }, () => { if (my === turn.current) setS((o) => ({ key, data: o.key === key ? o.data : null, failed: true })); });
  }, [...deps, rev, again]);
  const cur = s.key === key ? s : { data: null, failed: false };
  return { data: cur.data, failed: cur.failed, retry: () => { setS((o) => ({ ...o, failed: false })); setAgain((n) => n + 1); }, set: (data: T) => setS({ key, data, failed: false }) };
}

export const loadTransactions = (start: string, end: string) =>
  fetchAll<Transaction>((a, b) => supabase.from('transactions').select('*').gte('date', start).lte('date', end).order('date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(a, b));

export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);
/** Pinjaman dan pelunasan lama (is_debt) tidak dihitung sebagai pemasukan atau pengeluaran. */
export function totals(rows: Transaction[]) {
  const r = rows.filter((t) => !t.is_debt);
  const masuk = sum(r.filter((t) => t.type === 'income'), (t) => t.amount), keluar = sum(r.filter((t) => t.type === 'expense'), (t) => t.amount);
  return { masuk, keluar, selisih: masuk - keluar };
}
export interface BudgetLine { id: string; name: string; budget: number; used: number }
export const budgetLines = (cats: Category[], budgets: Budget[], rows: Transaction[]): BudgetLine[] =>
  cats.map((c) => ({ id: c.id, name: c.name, budget: Number(budgets.find((b) => b.category_id === c.id)?.amount ?? 0), used: sum(rows.filter((t) => t.kind === 'personal' && t.type === 'expense' && t.category === c.name), (t) => t.amount) }));
