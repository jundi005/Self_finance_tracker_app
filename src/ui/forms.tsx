import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { errorText, fetchAll, rpc, supabase } from '../lib/supabase.ts';
import { newId, rp } from '../lib/format.ts';
import { clock, today } from '../lib/dates.ts';
import { jamBerikut, lamaTeks, menitAntara } from '../lib/fokus.ts';
import { isLocked } from '../lib/tabungan.ts';
import { isDue, logDate, type Routine } from '../lib/routines.ts';
import { kirimFoto, lihatFoto } from '../lib/gambar.ts';
import type { Blok, Debt, Goal, Idea, Recurring, Todo, Transaction } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { useData } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Amount, Field, Icon, Loading, MoneyField, Pick, Row, Seg, Toggle, Two } from './kit.tsx';
import { Lembar } from './lembar.tsx';
import { useForm } from './shell.tsx';
import { FokusLayar } from '../pages/fokus.tsx';

export function Sheet({ title, submit, onSubmit, onClose, danger, children }: { title: string; submit: string; onSubmit: () => Promise<string | void>; onClose: () => void; danger?: { text: string; ask: string; run: () => Promise<string | void> }; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const toast = useToast();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('[data-fokus]')?.focus(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  const run = async (f: () => Promise<string | void>) => {
    if (busy) return; setBusy(true); setError('');
    try { const msg = await f(); onClose(); if (msg) toast(msg); } catch (e) { setError(e instanceof FormError ? e.message : errorText(e)); setBusy(false); }
  };
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-bg p-0 text-ink backdrop:bg-[#040814]/80 lg:m-auto lg:h-fit lg:max-h-[92vh] lg:max-w-[520px] lg:rounded-[22px] lg:border lg:border-line2 lg:bg-card">
      <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void run(onSubmit); }} className="flex min-h-full flex-col gap-3.5 p-4 lg:p-6">
        <div className="flex items-center gap-2 lg:flex-row-reverse"><button type="button" aria-label="Tutup" onClick={onClose} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center lg:-mr-2.5 lg:ml-0"><span className="lg:hidden"><Icon name="back" /></span><span className="hidden lg:block"><Icon name="close" size={20} /></span></button><h2 className="flex-1 text-[22px] leading-7">{title}</h2></div>
        {children}
        <div className="flex-1" />
        {error && <p role="alert" className="rounded-xl bg-[#3b1a2b] px-3.5 py-2.5 text-down">{error}</p>}
        <button type="submit" disabled={busy} className="btn">{busy ? 'Menyimpan…' : submit}</button>
        {danger && <button type="button" disabled={busy} className="btn-danger" onClick={() => { if (window.confirm(danger.ask)) void run(danger.run); }}>{danger.text}</button>}
      </form>
    </dialog>
  );
}
export class FormError extends Error {}
export const need = (ok: unknown, msg: string) => { if (!ok) throw new FormError(msg); };
const Note = ({ children }: { children: ReactNode }) => <p className="muted">{children}</p>;
const NoWallet = () => <div className="rounded-2xl bg-inset px-4 py-3"><p className="mb-1">Anda belum punya rekening. Buat dulu tempat uang Anda disimpan, misalnya Tunai.</p><OpenLink form="rekening">Buat rekening</OpenLink></div>;
const OpenLink = ({ form, children }: { form: string; children: ReactNode }) => { const f = useForm(); return <button type="button" className="btn-text" onClick={() => f.open(form)}>{children}</button>; };
/** Pilihan yang sudah diarsipkan atau dihapus tetap tampil saat mengubah data lama. */
const withCurrent = (list: string[], cur?: string | null) => (cur && !list.includes(cur) ? [cur, ...list] : list);

const FormTitipan = lazy(() => import('../pages/titipan.tsx').then((m) => ({ default: m.FormTitipan })));
export function Forms() {
  const f = useForm();
  if (!f.name) return null;
  const k = f.name + (f.id ?? '');
  switch (f.name) {
    case 'transaksi': return f.id ? <Load key={k} id={f.id} table="transactions" render={(t: Transaction) => <TransactionForm old={t} />} /> : <TransactionForm key={k} />;
    case 'pindah': return <MoveForm key={k} />;
    case 'rekening': return <WalletForm key={k} />;
    case 'berulang': return <RecurringForm key={k} />;
    case 'tabungan': return f.id ? <Load key={k} id={f.id} table="goals" render={(g: Goal) => <GoalForm old={g} />} /> : <GoalForm key={k} />;
    case 'tabungan-isi': return <Load key={k} id={f.id!} table="goals" render={(g: Goal) => <GoalFill goal={g} />} />;
    case 'titipan': case 'titipan-ubah': case 'titipan-banyak': case 'penitip': case 'penitip-banyak': return <Suspense fallback={null}><FormTitipan key={k} /></Suspense>;
    case 'fokus': return <FokusLayar key={k} />;
    case 'blok-ubah': return <Load key={k} id={f.id!} table="blok_waktu" render={(b: Blok) => <TaskForm blok={b} />} />;
    case 'hutang': return <DebtForm key={k} />;
    case 'bayar': return <PayForm key={k} />;
    case 'tugas': return f.get('arah') ? <Load key={k + f.get('arah')} id={f.get('arah')!} table="ideas" render={(i: Idea) => <TaskForm dari={i} />} /> : <TaskForm key={k} />;
    case 'catat-tugas': return <Load key={k} id={f.id!} table="todos" render={(t: Todo) => <CatatTugas todo={t} />} />;
    case 'rutinitas-ubah': return <Load key={k} id={f.id!} table="routines" render={(r: Routine) => <TaskForm routine={r} />} />;
    case 'tugas-ubah': return <Load key={k} id={f.id!} table="todos" render={(t: Todo) => <TaskForm todo={t} />} />;
    case 'ide-ubah': return <Load key={k} id={f.id!} table="ideas" render={(t: Idea) => <TaskForm idea={t} />} />;
    case 'kategori': return <NameForm key={k} kind="kategori" />;
    case 'bisnis': return <NameForm key={k} kind="bisnis" />;
    default: return null;
  }
}
function Load<T>({ id, table, render }: { id: string; table: string; render: (r: T) => ReactNode }) {
  const [r, setR] = useState<T | null>(null); const f = useForm(); const toast = useToast();
  useEffect(() => { supabase.from(table).select('*').eq('id', id).maybeSingle().then(({ data, error }) => { if (data) setR(data as T); else { toast(error ? errorText(error) : 'Data ini sudah dihapus.', true); f.close(); } }, (e) => { toast(errorText(e), true); f.close(); }); }, [id, table]); // eslint-disable-line
  return r ? <>{render(r)}</> : <div className="fixed inset-0 z-40 bg-bg/80"><Loading /></div>;
}

/** Foto struk: dipilih sekarang, diunggah setelah transaksinya tersimpan. */
function Struk({ file, setFile, path, onDrop }: { file: File | null; setFile: (f: File | null) => void; path: string | null; onDrop: () => void }) {
  const pick = useRef<HTMLInputElement>(null), toast = useToast(), [url, setUrl] = useState('');
  useEffect(() => { if (!file) { setUrl(''); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  useEffect(() => { let on = true; if (path && !file) lihatFoto('struk', path).then((u) => { if (on) setUrl(u); }, () => { if (on) toast('Foto struk belum bisa dibuka.', true); }); return () => { on = false; }; }, [path, file]); // eslint-disable-line
  return (
    <div>
      <input ref={pick} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Pilih foto struk" onChange={(e) => { const x = e.target.files?.[0]; if (x) setFile(x); e.target.value = ''; }} />
      {file || path ? <div className="flex items-center gap-3 rounded-2xl bg-inset px-3 py-2.5">{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={url} alt="Foto struk" className="h-14 w-14 rounded-xl object-cover" /></a> : <span className="h-14 w-14 shrink-0 rounded-xl bg-line" />}<span className="flex-1 text-sm">Foto struk</span><button type="button" className="btn-text px-2 text-sm" onClick={() => pick.current?.click()}>Ganti</button><button type="button" className="btn-text px-2 text-sm text-down" onClick={() => { setFile(null); onDrop(); }}>Hapus</button></div>
        : <button type="button" className="btn-2 w-full text-[15px]" onClick={() => pick.current?.click()}>Tambah foto struk</button>}
    </div>
  );
}

function TransactionForm({ old }: { old?: Transaction }) {
  const f = useForm(), d = useData(), { settings, session } = useAuth(), toast = useToast();
  const [photo, setPhoto] = useState<File | null>(null), [saved, setSaved] = useState<string | null>(null), [drop, setDrop] = useState(false);
  useEffect(() => { if (old && d.extra) supabase.from('receipts').select('path').eq('transaction_id', old.id).maybeSingle().then(({ data }) => { if (data) setSaved(data.path as string); }); }, [old, d.extra]);
  const [id] = useState(() => old?.id ?? newId());
  const [type, setType] = useState(old?.type ?? 'expense');
  const [amount, setAmount] = useState(old ? String(old.amount) : '');
  const [category, setCategory] = useState(old?.kind === 'personal' ? old.category : '');
  const [business, setBusiness] = useState(old?.business ?? '');
  const lastWallet = localStorage.getItem('sft_rekening');
  const [wallet, setWallet] = useState(old?.wallet_account_id ?? d.open.find((w) => w.id === lastWallet)?.id ?? d.open[0]?.id ?? '');
  const [date, setDate] = useState(old?.date ?? today());
  const [notes, setNotes] = useState(old?.notes ?? '');
  const [used, setUsed] = useState<number | null>(null);
  const cats = type === 'income' ? withCurrent(['Gaji', 'Hadiah', 'Lainnya'], old?.type === 'income' && old.kind === 'personal' ? old.category : null) : withCurrent(d.categories.map((c) => c.name), old?.type === 'expense' && old.kind === 'personal' ? old.category : null);
  const budget = d.budgets.find((b) => b.category_id === d.categories.find((c) => c.name === category)?.id)?.amount;
  useEffect(() => {
    setUsed(null); if (!budget || business || type !== 'expense') return;
    let on = true;
    fetchAll<{ amount: number }>((a, b) => supabase.from('transactions').select('amount').eq('kind', 'personal').eq('type', 'expense').eq('category', category).gte('date', d.period.start).lte('date', d.period.end).neq('id', id).order('id').range(a, b)).then((data) => { if (on) setUsed(data.reduce((n, r) => n + Number(r.amount), 0)); }, () => {});
    return () => { on = false; };
  }, [category, business, type, budget, d.period, id]);
  const left = used === null || !budget ? null : budget - used - Number(amount || 0);
  const wallets = d.wallets.filter((w) => !w.is_archived || w.id === old?.wallet_account_id);
  return (
    <Sheet title={old ? 'Ubah transaksi' : 'Catat transaksi'} submit={old ? 'Simpan perubahan' : 'Simpan'} onClose={f.close}
      danger={old && { text: 'Hapus transaksi', ask: 'Hapus transaksi ini? Saldo rekening akan dikembalikan.', run: async () => { await rpc('delete_transaction', { p_id: old.id }); if (saved) void supabase.storage.from('struk').remove([saved]); await d.reload(); return 'Transaksi dihapus.'; } }}
      onSubmit={async () => {
        need(Number(amount) > 0, 'Isi nominal lebih dulu.'); need(wallet, 'Pilih rekening lebih dulu.'); need(business || category, 'Pilih kategori lebih dulu.'); need(date, 'Isi tanggal lebih dulu.');
        await rpc('save_transaction', { p_id: id, p_date: date, p_type: type, p_amount: Number(amount), p_wallet: wallet, p_category: business ? null : category, p_business: business || null, p_notes: notes, p_edit: !!old });
        localStorage.setItem('sft_rekening', wallet);
        // Foto gagal tidak membatalkan transaksi yang sudah tersimpan.
        try {
          if (photo) { const path = await kirimFoto('struk', session!.user.id, photo); await rpc('save_receipt', { p_id: id, p_path: path }); }
          else if (drop && saved) { const { error } = await supabase.from('receipts').delete().eq('transaction_id', id); if (error) throw error; }
          if ((photo || drop) && saved) void supabase.storage.from('struk').remove([saved]);
        } catch (e) { await d.reload(); toast(`Transaksi tersimpan, tetapi fotonya belum. ${errorText(e)}`, true); return; }
        await d.reload();
        return old ? 'Perubahan tersimpan.' : 'Transaksi tersimpan.';
      }}>
      <Seg label="Jenis transaksi" value={type} onChange={(v) => { setType(v); setCategory(''); }} options={[['expense', 'Pengeluaran'], ['income', 'Pemasukan']]} />
      <Amount label="Nominal" value={amount} onChange={setAmount} autoFocus={!old} />
      {!business && <fieldset><legend className="mb-2 text-sm font-semibold">Kategori</legend><div className="flex flex-wrap gap-2">
        {cats.map((c) => <button key={c} type="button" aria-pressed={c === category} onClick={() => setCategory(c)} className={`min-h-[44px] rounded-[14px] border px-4 ${c === category ? 'border-accent bg-active' : 'border-line2 bg-card'}`}>{c}</button>)}
        {!cats.length && <Note>Belum ada kategori. Tambahkan di menu Budget dan kategori.</Note>}
      </div></fieldset>}
      {!wallets.length && <NoWallet />}
      <Two>
        <Pick label="Untuk" value={business} onChange={setBusiness} options={[['', 'Pribadi'], ...withCurrent(d.businesses.map((b) => b.name), old?.business).map((b) => [b, b] as [string, string])]} />
        <Pick label="Rekening" value={wallet} onChange={setWallet} options={wallets.map((w) => [w.id, w.name])} />
      </Two>
      <Two><Field label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} /><Field label="Catatan" value={notes} maxLength={200} placeholder="Opsional" onChange={(e) => setNotes(e.target.value)} /></Two>
      {d.extra && <Struk file={photo} setFile={(x) => { setPhoto(x); }} path={drop ? null : saved} onDrop={() => setDrop(true)} />}
      {left !== null && <p role="status" className={`text-sm ${left < 0 ? 'text-down' : 'text-body'}`}>{left < 0 ? `Budget ${category} ${settings.calendar === 'hijri' ? d.period.label : 'bulan ini'} akan lewat ${rp(-left)}` : `Sisa budget ${category} setelah ini: ${rp(left)}`}</p>}
    </Sheet>
  );
}

function RecurringForm() {
  const f = useForm(), d = useData(), { session, settings } = useAuth(); const old = d.recurring.find((x) => x.id === f.id);
  const [type, setType] = useState<Recurring['type']>(old?.type ?? 'expense'), [amount, setAmount] = useState(old ? String(old.amount) : ''), [name, setName] = useState(old?.name ?? ''), [category, setCategory] = useState(old?.category ?? ''), [business, setBusiness] = useState(old?.business ?? '');
  const [wallet, setWallet] = useState(d.wallets.find((w) => w.id === old?.wallet_account_id)?.id ?? d.open[0]?.id ?? ''), [freq, setFreq] = useState<Recurring['frequency']>(old?.frequency ?? 'monthly'), [date, setDate] = useState(old?.next_date ?? today()), [auto, setAuto] = useState(old?.auto ?? false), [on, setOn] = useState(old?.is_active ?? true);
  const cats = type === 'income' ? withCurrent(['Gaji', 'Hadiah', 'Lainnya'], old?.type === 'income' ? old.category : null) : withCurrent(d.categories.map((c) => c.name), old?.type === 'expense' ? old.category : null), wallets = d.wallets.filter((w) => !w.is_archived || w.id === old?.wallet_account_id);
  return (
    <Sheet title={old ? 'Ubah transaksi berulang' : 'Tambah transaksi berulang'} submit="Simpan" onClose={f.close}
      danger={old && { text: 'Hapus transaksi berulang', ask: `Hapus ${old.name}? Transaksi yang sudah tercatat tetap ada.`, run: async () => { const { error } = await supabase.from('recurring').delete().eq('id', old.id); if (error) throw error; await d.reload(); return 'Dihapus.'; } }}
      onSubmit={async () => {
        need(Number(amount) > 0, 'Isi nominal lebih dulu.'); need(name.trim(), 'Isi nama lebih dulu.'); need(business || category, 'Pilih kategori lebih dulu.'); need(wallet, 'Pilih rekening lebih dulu.'); need(date, 'Isi tanggal lebih dulu.');
        const row = { name: name.trim(), type, amount: Number(amount), category: business ? null : category, business: business || null, wallet_account_id: wallet, frequency: freq, next_date: date, anchor: old && old.next_date === date ? old.anchor : Number(date.slice(8)), auto, is_active: on };
        const { error } = old ? await supabase.from('recurring').update(row).eq('id', old.id).select().single() : await supabase.from('recurring').insert({ ...row, user_id: session!.user.id }); if (error) throw error;
        await d.reload(); return 'Tersimpan.';
      }}>
      <Seg label="Jenis transaksi" value={type} onChange={(v) => { setType(v); setCategory(''); }} options={[['expense', 'Pengeluaran'], ['income', 'Pemasukan']]} />
      <Amount label="Nominal" value={amount} onChange={setAmount} autoFocus={!old} />
      <Field label="Nama" value={name} maxLength={80} placeholder={type === 'income' ? 'Contoh: Gaji' : 'Contoh: Kos'} onChange={(e) => setName(e.target.value)} />
      <Two>{!business && <Pick label="Kategori" value={category} onChange={setCategory} options={[['', 'Pilih'], ...cats.map((c) => [c, c] as [string, string])]} />}<Pick label="Untuk" value={business} onChange={setBusiness} options={[['', 'Pribadi'], ...withCurrent(d.businesses.map((b) => b.name), old?.business).map((b) => [b, b] as [string, string])]} /></Two>
      {!wallets.length && <NoWallet />}
      <Two><Pick label="Rekening" value={wallet} onChange={setWallet} options={wallets.map((w) => [w.id, w.name])} /><Field label={old ? 'Tanggal berikutnya' : 'Mulai tanggal'} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Two>
      <Seg label="Seberapa sering" value={freq} onChange={setFreq} options={[['weekly', 'Mingguan'], ['monthly', 'Bulanan'], ['yearly', 'Tahunan']]} />
      <div><Toggle title="Catat otomatis" sub={auto ? 'Langsung masuk ke transaksi pada tanggalnya' : 'Anda diingatkan, lalu menekan Catat'} on={auto} onChange={setAuto} />{old && <Toggle title="Masih berjalan" sub="Matikan untuk berhenti sementara" on={on} onChange={setOn} />}</div>
      {settings.calendar === 'hijri' && <Note>Pengulangan memakai bulan Masehi, mengikuti tanggal gajian dan tagihan.</Note>}
    </Sheet>
  );
}

function GoalForm({ old }: { old?: Goal }) {
  const f = useForm(), d = useData(), { session } = useAuth(); const wallets = d.wallets.filter((w) => !w.is_archived || w.id === old?.auto_wallet);
  const [name, setName] = useState(old?.name ?? ''), [target, setTarget] = useState(old?.target ? String(old.target) : ''), [saved, setSaved] = useState(''), [due, setDue] = useState(old?.due_date ?? '');
  const [lock, setLock] = useState<'' | 'tanggal' | 'target'>(old?.lock_target ? 'target' : old?.locked_until && old.locked_until > today() ? 'tanggal' : ''), [until, setUntil] = useState(old?.locked_until ?? '');
  const [auto, setAuto] = useState<'' | 'weekly' | 'monthly' | 'salary'>(old?.auto ?? ''), [amount, setAmount] = useState(old?.auto_amount ? String(old.auto_amount) : ''), [percent, setPercent] = useState(String(old?.auto_percent ?? 10)), [next, setNext] = useState(old?.auto_next ?? today()), [wallet, setWallet] = useState(old?.auto_wallet ?? d.open[0]?.id ?? '');
  const locked = !!old && isLocked(old), back = d.open.find((w) => w.id === old?.auto_wallet) ?? d.open[0];
  return (
    <Sheet title={old ? 'Ubah tabungan' : 'Tambah tabungan'} submit="Simpan" onClose={f.close}
      danger={old && !locked ? { text: 'Tutup tabungan', ask: old.saved > 0 ? `Tutup ${old.name}? Uangnya kembali ke rekening ${back?.name}.` : `Hapus tabungan ${old.name}?`, run: async () => { await rpc('delete_goal', { p_id: old.id, p_wallet: back?.id ?? null }); await d.reload(); return 'Tabungan ditutup.'; } } : undefined}
      onSubmit={async () => {
        need(name.trim(), 'Isi nama lebih dulu.'); need(lock !== 'target' || Number(target) > 0, 'Isi jumlah target supaya bisa dikunci sampai tercapai.'); need(lock !== 'tanggal' || until > today(), 'Pilih tanggal buka kunci setelah hari ini.');
        need(!auto || auto === 'salary' || Number(amount) > 0, 'Isi jumlah setoran otomatis.'); need(!auto || auto === 'salary' || (next && wallet), 'Pilih tanggal dan rekening setoran.'); need(auto !== 'salary' || (Number(percent) >= 1 && Number(percent) <= 100), 'Isi persentase 1 sampai 100.');
        const row = { name: name.trim(), target: Number(target) || null, due_date: due || null, lock_target: lock === 'target', locked_until: lock === 'tanggal' ? until : null, auto: auto || null, auto_amount: auto && auto !== 'salary' ? Number(amount) : null, auto_percent: auto === 'salary' ? Number(percent) : null, auto_next: auto && auto !== 'salary' ? next : null, auto_anchor: old && old.auto_next === next ? old.auto_anchor : Number(next.slice(8)) || 1, auto_wallet: auto && auto !== 'salary' ? wallet : null };
        if (locked && !isLocked({ ...old, ...row })) need(window.confirm(`Buka kunci ${old.name} sebelum waktunya?`), 'Kunci tidak jadi dibuka.');
        const { error } = old ? await supabase.from('goals').update(row).eq('id', old.id).select().single() : await supabase.from('goals').insert({ ...row, saved: Number(saved || 0), user_id: session!.user.id }); if (error) throw error;
        if (row.auto_next && row.auto_next <= today()) await rpc('run_recurring', {}).catch(() => {});
        await d.reload(); return 'Tersimpan.';
      }}>
      <Field label="Untuk apa" value={name} maxLength={80} placeholder="Contoh: Dana darurat" autoFocus={!old} onChange={(e) => setName(e.target.value)} />
      <Amount label="Target, boleh dikosongkan" value={target} onChange={setTarget} />
      {Number(target) > 0 && <Field label="Ingin tercapai pada" type="date" value={due} hint="Boleh dikosongkan" onChange={(e) => setDue(e.target.value)} />}
      {!old && <div className="flex flex-col gap-1.5"><Amount label="Sudah terkumpul di tempat lain" value={saved} onChange={setSaved} /><Note>Isi hanya bila uangnya belum termasuk saldo rekening Anda. Selain itu, simpan dulu lalu tekan Setor.</Note></div>}
      <Seg label="Setor otomatis" value={auto} onChange={setAuto} options={[['', 'Tidak'], ['weekly', 'Pekanan'], ['monthly', 'Bulanan'], ['salary', 'Dari gaji']]} title="Setor otomatis" />
      {auto === 'salary' && <Field label="Persen dari setiap gaji" type="number" min={1} max={100} value={percent} hint="Disisihkan saat Anda mencatat pemasukan berkategori Gaji" onChange={(e) => setPercent(e.target.value)} />}
      {(auto === 'weekly' || auto === 'monthly') && <><Amount label="Jumlah setoran" value={amount} onChange={setAmount} /><Two><Pick label="Dari rekening" value={wallet} onChange={setWallet} options={wallets.map((w) => [w.id, w.name])} /><Field label={old?.auto_next ? 'Berikutnya' : 'Mulai'} type="date" value={next} onChange={(e) => setNext(e.target.value)} /></Two></>}
      <Seg label="Kunci tabungan" value={lock} onChange={setLock} options={[['', 'Tidak'], ['tanggal', 'Sampai tanggal'], ['target', 'Sampai target']]} title="Kunci" />
      {lock === 'tanggal' && <Field label="Terkunci sampai" type="date" value={until} min={today()} onChange={(e) => setUntil(e.target.value)} />}
      {lock && <Note>Selama terkunci, tabungan bisa diisi tetapi tidak bisa diambil.</Note>}
    </Sheet>
  );
}
function GoalFill({ goal }: { goal: Goal }) {
  const f = useForm(), d = useData(); const ambil = f.get('arah') === 'ambil', [id] = useState(newId);
  const last = localStorage.getItem('sft_rekening'), [amount, setAmount] = useState(''), [wallet, setWallet] = useState(d.open.find((w) => w.id === last)?.id ?? d.open[0]?.id ?? ''); const w = d.open.find((x) => x.id === wallet), n = Number(amount || 0), after = (w?.balance ?? 0) + (ambil ? n : -n);
  return (
    <Sheet title={`${ambil ? 'Ambil dari' : 'Setor ke'} ${goal.name}`} submit={ambil ? 'Ambil' : 'Setor'} onClose={f.close} onSubmit={async () => {
      need(n > 0, 'Isi nominal lebih dulu.'); need(w, 'Pilih rekening lebih dulu.'); need(ambil || after >= 0, `Saldo ${w!.name} hanya ${rp(w!.balance)}.`); need(!ambil || n <= goal.saved, `Yang terkumpul baru ${rp(goal.saved)}.`);
      const s = await rpc<number>('goal_move', { p_id: id, p_goal: goal.id, p_wallet: wallet, p_amount: ambil ? -n : n }); await d.reload(); return !ambil && goal.target && s >= goal.target ? 'Target tercapai, alhamdulillah.' : ambil ? `Kembali ke ${w!.name}.` : 'Masuk tabungan.';
    }}>
      <Amount label="Nominal" value={amount} onChange={setAmount} autoFocus />
      {!d.open.length && <NoWallet />}
      <Pick label={ambil ? 'Masuk ke rekening' : 'Dari rekening'} value={wallet} onChange={setWallet} options={d.open.map((x) => [x.id, x.name])} />
      {w && <div className="rounded-2xl bg-inset px-4 py-1"><Row title={`Saldo ${w.name} setelah ini`} right={<span className={after < 0 ? 'text-down' : ''}>{rp(after)}</span>} /></div>}
      <Note>{ambil ? 'Uangnya kembali ke saldo dan bisa dipakai lagi.' : 'Uangnya keluar dari saldo dan tidak dihitung sebagai pengeluaran.'}</Note>
    </Sheet>
  );
}

/** Pengingat saat mencocokkan saldo: sebagian uang mungkin sudah dipisahkan ke tabungan. */
function Disisihkan({ id, balance }: { id: string; balance: number }) {
  const [n, setN] = useState(0), [show, setShow] = useState(false);
  useEffect(() => { fetchAll<{ amount: number }>((a, b) => supabase.from('goal_moves').select('amount').eq('wallet_account_id', id).order('id').range(a, b)).then((r) => setN(r.reduce((t, x) => t + Number(x.amount), 0)), () => {}); }, [id]);
  if (n <= 0) return null;
  return <div className="rounded-2xl bg-inset px-4 py-3 text-sm text-body">Sebagian uang dari rekening ini sudah dipisahkan ke tabungan. {show ? <>Jumlahnya {rp(n)}. Bila uangnya masih di tempat yang sama, saldo di sana sekitar <strong className="text-ink">{rp(balance + n)}</strong>.</> : <button type="button" className="min-h-[32px] font-semibold text-link" onClick={() => setShow(true)}>Lihat jumlahnya</button>}</div>;
}

function MoveForm() {
  const f = useForm(), d = useData();
  const [id] = useState(newId);
  const [from, setFrom] = useState(d.open.find((w) => w.id === f.id)?.id ?? d.open[0]?.id ?? '');
  const [to, setTo] = useState(d.open.find((w) => w.id !== from)?.id ?? '');
  const [amount, setAmount] = useState(''); const [date, setDate] = useState(today());
  const a = d.open.find((w) => w.id === from), b = d.open.find((w) => w.id === to), n = Number(amount || 0);
  const opts = d.open.map((w) => [w.id, w.name] as [string, string]);
  return (
    <Sheet title="Pindah saldo" submit="Pindahkan" onClose={f.close} onSubmit={async () => {
      need(n > 0, 'Isi nominal lebih dulu.'); need(from && to && from !== to, 'Pilih dua rekening yang berbeda.'); need(a && a.balance >= n, 'Saldo tidak cukup.');
      await rpc('move_balance', { p_id: id, p_from: from, p_to: to, p_amount: n, p_date: date }); await d.reload(); return 'Saldo sudah dipindahkan.';
    }}>
      {d.open.length < 2 ? <div className="rounded-2xl bg-inset px-4 py-3"><p className="mb-1">Anda butuh sedikitnya dua rekening.</p><OpenLink form="rekening">Tambah rekening</OpenLink></div> : <>
        <Amount label="Nominal" value={amount} onChange={setAmount} autoFocus />
        <Two><Pick label="Dari" value={from} onChange={setFrom} options={opts} /><Pick label="Ke" value={to} onChange={setTo} options={opts} /></Two>
        <Field label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        {a && b && from !== to && <div className="rounded-2xl bg-inset px-4 py-1"><Row title={`${a.name} setelah dipindah`} right={rp(a.balance - n)} tone={a.balance < n ? 'down' : undefined} /><Row title={`${b.name} setelah dipindah`} right={rp(b.balance + n)} /></div>}</>}
      <Note>Pindah saldo tidak dihitung sebagai pemasukan atau pengeluaran.</Note>
    </Sheet>
  );
}

export const KINDS: [string, string][] = [['cash', 'Tunai'], ['bank', 'Bank'], ['ewallet', 'E-wallet']];
function WalletForm() {
  const f = useForm(), d = useData(); const old = d.wallets.find((w) => w.id === f.id);
  const [id] = useState(newId); const [name, setName] = useState(old?.name ?? ''); const [kind, setKind] = useState(old?.kind ?? 'bank');
  const [balance, setBalance] = useState(old ? String(Math.max(0, old.balance)) : ''); const [touched, setTouched] = useState(false);
  return (
    <Sheet title={old ? 'Ubah rekening' : 'Tambah rekening'} submit={old ? 'Simpan perubahan' : 'Simpan rekening'} onClose={f.close} onSubmit={async () => {
      need(name.trim(), 'Isi nama rekening lebih dulu.');
      if (old) {
        const { error } = await supabase.from('wallet_accounts').update({ name: name.trim(), kind }).eq('id', old.id).select().single(); if (error) throw error;
        if (touched && Number(balance || 0) !== old.balance) await rpc('set_wallet_balance', { p_wallet: old.id, p_balance: Number(balance || 0) });
      } else await rpc('create_wallet', { p_id: id, p_name: name, p_kind: kind, p_balance: Number(balance || 0) });
      await d.reload(); return old ? 'Rekening diperbarui.' : 'Rekening ditambahkan.';
    }}>
      <Field label="Nama rekening" value={name} maxLength={60} placeholder="Contoh: Tabungan" onChange={(e) => setName(e.target.value)} />
      <Seg label="Jenis rekening" value={kind} onChange={setKind} options={KINDS} />
      <Amount label={old ? 'Saldo sebenarnya sekarang' : 'Saldo sekarang'} value={balance} onChange={(v) => { setBalance(v); setTouched(true); }} />
      {old && d.plus && <Disisihkan id={old.id} balance={old.balance} />}
      <Note>{old ? 'Ubah saldo hanya bila angkanya tidak cocok dengan uang Anda. Selisihnya dicatat sebagai penyesuaian, bukan pemasukan atau pengeluaran.' : 'Saldo awal dicatat sebagai titik mulai, bukan pemasukan.'}</Note>
    </Sheet>
  );
}

function DebtForm() {
  const f = useForm(), d = useData(); const old = d.debts.find((x) => x.id === f.id);
  const [id] = useState(() => old?.id ?? newId());
  const [type, setType] = useState<Debt['type']>(old?.type ?? 'payable'); const [amount, setAmount] = useState(old ? String(old.amount) : '');
  const [person, setPerson] = useState(old?.person_name ?? ''); const [due, setDue] = useState(old?.due_date ?? ''); const [notes, setNotes] = useState(old?.notes ?? '');
  const [wallet, setWallet] = useState(old ? old.wallet_account_id ?? '' : ''); const [remind, setRemind] = useState(old?.remind ?? true);
  const paid = old ? old.amount - old.remaining_amount : 0;
  const wallets = d.wallets.filter((w) => !w.is_archived || w.id === old?.wallet_account_id);
  return (
    <Sheet title={old ? 'Ubah hutang atau piutang' : 'Tambah hutang atau piutang'} submit="Simpan" onClose={f.close}
      danger={old && { text: 'Hapus catatan ini', ask: 'Hapus catatan ini beserta riwayat pembayarannya? Pengaruhnya ke saldo rekening ikut dibatalkan.', run: async () => { await rpc('delete_debt', { p_id: old.id }); await d.reload(); return 'Catatan dihapus.'; } }}
      onSubmit={async () => {
        need(Number(amount) > 0, 'Isi jumlah lebih dulu.'); need(person.trim(), 'Isi nama orang lebih dulu.');
        await rpc('save_debt', { p_id: id, p_type: type, p_person: person, p_amount: Number(amount), p_due: due || null, p_notes: notes || null, p_wallet: wallet || null, p_date: old?.start_date ?? today(), p_remind: remind, p_edit: !!old });
        await d.reload(); return 'Tersimpan.';
      }}>
      {!paid && <Seg label="Jenis" value={type} onChange={setType} options={[['payable', 'Hutang saya'], ['receivable', 'Piutang saya']]} />}
      <Amount label={paid ? `Jumlah, sudah dibayar ${rp(paid)}` : 'Jumlah'} value={amount} onChange={setAmount} autoFocus={!old} />
      <Field label="Nama orang" value={person} maxLength={80} onChange={(e) => setPerson(e.target.value)} />
      <Two><Field label="Jatuh tempo" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Pick label={type === 'payable' ? 'Uang masuk ke' : 'Uang keluar dari'} value={wallet} onChange={setWallet} options={[['', 'Tidak lewat rekening'], ...wallets.map((w) => [w.id, w.name] as [string, string])]} /></Two>
      <Field label="Catatan" value={notes} maxLength={200} placeholder="Opsional" onChange={(e) => setNotes(e.target.value)} />
      <Toggle title="Ingatkan sebelum jatuh tempo" sub="3 hari dan 1 hari sebelumnya, serta di harinya" on={remind} onChange={setRemind} />
    </Sheet>
  );
}

function PayForm() {
  const f = useForm(), d = useData(); const debt = d.debts.find((x) => x.id === f.id);
  const [id] = useState(newId); const [amount, setAmount] = useState(''); const [wallet, setWallet] = useState(d.open.find((w) => w.id === debt?.wallet_account_id)?.id ?? d.open[0]?.id ?? ''); const [date, setDate] = useState(today());
  if (!debt) return null;
  const mine = debt.type === 'payable', left = debt.remaining_amount - Number(amount || 0);
  return (
    <Sheet title={mine ? 'Bayar hutang' : 'Terima pembayaran'} submit="Simpan pembayaran" onClose={f.close} onSubmit={async () => {
      need(Number(amount) > 0, 'Isi nominal lebih dulu.'); need(left >= 0, `Pembayaran melebihi sisa ${rp(debt.remaining_amount)}.`);
      await rpc('pay_debt', { p_id: id, p_debt: debt.id, p_amount: Number(amount), p_wallet: wallet || null, p_date: date }); await d.reload(); return left === 0 ? 'Lunas, alhamdulillah.' : 'Pembayaran tersimpan.';
    }}>
      <div className="rounded-2xl bg-inset px-4 py-1"><Row title={debt.person_name} sub={mine ? 'Sisa hutang' : 'Sisa piutang'} right={rp(debt.remaining_amount)} /></div>
      <Amount label={mine ? 'Dibayar sekarang' : 'Diterima sekarang'} value={amount} onChange={setAmount} autoFocus />
      <Two><Pick label={mine ? 'Dari rekening' : 'Masuk ke'} value={wallet} onChange={setWallet} options={[...d.open.map((w) => [w.id, w.name] as [string, string]), ['', 'Tidak lewat rekening']]} /><Field label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Two>
      <div className="rounded-2xl bg-inset px-4 py-1"><Row title="Sisa setelah ini" right={rp(Math.max(0, left))} /></div>
      <button type="button" className="btn-2" onClick={() => setAmount(String(debt.remaining_amount))}>Lunasi semua {rp(debt.remaining_amount)}</button>
    </Sheet>
  );
}

const DAYS: [number, string][] = [[1, 'Sen'], [2, 'Sel'], [3, 'Rab'], [4, 'Kam'], [5, 'Jum'], [6, 'Sab'], [0, 'Ahd']];
/** Setelah tugas bernominal dicentang: catat pengeluarannya sekali tekan. */
function CatatTugas({ todo }: { todo: Todo }) {
  const f = useForm(), d = useData(), toast = useToast(), [id] = useState(newId), [busy, setBusy] = useState(false);
  const [category, setCategory] = useState(''), [wallet, setWallet] = useState(d.open.find((w) => w.id === localStorage.getItem('sft_rekening'))?.id ?? d.open[0]?.id ?? '');
  const cats = d.categories.map((c) => c.name);
  // Kategori dan rekening mengikuti catatan terakhir dengan nama yang sama, bila ada.
  useEffect(() => { let on = true; supabase.from('transactions').select('category,wallet_account_id').eq('kind', 'personal').eq('type', 'expense').ilike('notes', todo.text.replace(/[%_\\]/g, '\\$&')).order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => {
    if (!on) return; const c = data?.category as string | undefined; setCategory((x) => x || (c && cats.includes(c) ? c : cats.find((n) => /butuh|tagih/i.test(n)) ?? cats[0] ?? '')); if (data && d.open.some((w) => w.id === data.wallet_account_id)) setWallet(data.wallet_account_id as string); }); return () => { on = false; }; }, []); // eslint-disable-line
  const save = async () => { setBusy(true); try { await rpc('save_transaction', { p_id: id, p_date: today(), p_type: 'expense', p_amount: todo.amount, p_wallet: wallet, p_category: category, p_business: null, p_notes: todo.text, p_edit: false }); localStorage.setItem('sft_rekening', wallet); await d.reload(); f.close(); toast('Pengeluaran tercatat.'); } catch (e) { toast(errorText(e), true); setBusy(false); } };
  return (
    <Lembar title={`Catat ${todo.text}?`} sub="Tugasnya sudah ditandai selesai." onClose={f.close}>
      <div className="rounded-[18px] bg-card px-4 py-1.5"><Row title="Pengeluaran" right={rp(todo.amount ?? 0)} /></div>
      {d.open.length ? <Two><Pick label="Kategori" value={category} onChange={setCategory} options={cats} /><Pick label="Rekening" value={wallet} onChange={setWallet} options={d.open.map((w) => [w.id, w.name])} /></Two> : <NoWallet />}
      <button type="button" className="btn mt-1" disabled={busy || !wallet || !category} onClick={() => void save()}>{busy ? 'Menyimpan…' : 'Catat pengeluaran'}</button><button type="button" className="btn-2" onClick={f.close}>Tidak perlu</button>
    </Lembar>
  );
}

function TaskForm({ routine, todo, idea, dari, blok }: { routine?: Routine; todo?: Todo; idea?: Idea; dari?: Idea; blok?: Blok }) {
  const f = useForm(), d = useData(), { session } = useAuth();
  const [target, setTarget] = useState(routine?.target ? String(routine.target) : ''), [unit, setUnit] = useState(routine?.unit ?? ''), [nominal, setNominal] = useState(todo?.amount ? String(todo.amount) : '');
  // Kemajuan hari ini hanya untuk rutinitas yang memang berlaku hari ini.
  const kini = !!routine && d.plus && isDue(routine, today()), [awal, setAwal] = useState<{ n: number; off: boolean } | null>(null), [n, setN] = useState(0), [off, setOff] = useState(false);
  useEffect(() => { if (!kini) return; const ld = logDate(routine!, today()); Promise.all([supabase.from('routine_logs').select('log_date').eq('routine_id', routine!.id).eq('log_date', ld).maybeSingle(), supabase.from('routine_progress').select('amount,skipped').eq('routine_id', routine!.id).eq('log_date', ld).maybeSingle()]).then(([l, p]) => { if (l.error || p.error) return; const a = l.data ? routine!.target ?? 1 : p.data?.amount ?? 0, b = !!p.data?.skipped; setAwal({ n: a, off: b }); setN(a); setOff(b); }, () => {}); }, []); // eslint-disable-line
  const old = routine ?? todo ?? idea ?? blok;
  const minta = f.get('jenis') ?? 'rutinitas', start = (minta === 'blok' && !d.blok ? 'rutinitas' : minta) as 'rutinitas' | 'blok' | 'tugas' | 'ide';
  const [kind, setKind] = useState(routine ? 'rutinitas' : todo ? 'tugas' : idea ? 'ide' : blok ? 'blok' : start);
  const [bm, setBm] = useState(blok?.mulai.slice(0, 5) ?? jamBerikut(1)), [bs, setBs] = useState(blok?.selesai.slice(0, 5) ?? jamBerikut(2)), [bh, setBh] = useState<number[]>(blok?.hari ?? []), [bt, setBt] = useState(blok?.tanggal ?? today()), [im, setIm] = useState(blok?.ingat_mulai ?? true), [is, setIs] = useState(blok?.ingat_selesai ?? true);
  const lama = menitAntara(bm, bs), sebut = kind === 'blok' ? 'blok waktu' : kind;
  const [name, setName] = useState(routine?.name ?? todo?.text ?? idea?.title ?? dari?.title ?? blok?.nama ?? '');
  const [freq, setFreq] = useState<Routine['frequency']>(routine?.frequency ?? 'daily');
  const [days, setDays] = useState<number[]>(routine?.days ?? []); const [dom, setDom] = useState(routine?.day_of_month ? String(routine.day_of_month) : '');
  const [time, setTime] = useState(routine?.time?.slice(0, 5) ?? ''); const [remind, setRemind] = useState(routine?.remind ?? true);
  const [due, setDue] = useState(todo?.due_date ?? ''); const [desc, setDesc] = useState(idea?.description ?? ''); const [agenda, setAgenda] = useState(todo?.agenda ?? '');
  const table = kind === 'rutinitas' ? 'routines' : kind === 'tugas' ? 'todos' : kind === 'blok' ? 'blok_waktu' : 'ideas';
  return (
    <Sheet title={`${old ? 'Ubah' : 'Tambah'} ${sebut}`} submit="Simpan" onClose={f.close}
      danger={old && { text: `Hapus ${sebut}`, ask: kind === 'rutinitas' ? 'Hapus rutinitas ini beserta riwayat centangnya?' : kind === 'blok' ? 'Hapus blok waktu ini? Jam fokus yang sudah tercatat tetap tersimpan.' : `Hapus ${kind} ini?`, run: async () => { const { error } = await supabase.from(table).delete().eq('id', old.id); if (error) throw error; await d.reload(); return 'Dihapus.'; } }}
      onSubmit={async () => {
        need(name.trim(), 'Isi nama lebih dulu.');
        if (kind === 'blok') { need(bm && bs, 'Isi jam mulai dan selesai.'); need(lama > 0, 'Jam selesai harus sesudah jam mulai.'); need(bh.length || bt, 'Pilih hari atau tanggalnya.'); }
        const user_id = session!.user.id;
        const row = kind === 'blok' ? { nama: name.trim().slice(0, 120), mulai: bm, selesai: bs, hari: bh.length ? bh : null, tanggal: bh.length ? null : bt, ingat_mulai: im, ingat_selesai: is } : kind === 'rutinitas' ? { name: name.trim(), frequency: freq, days: freq === 'monthly' || !days.length || days.length === 7 ? null : days, day_of_month: freq === 'monthly' && dom ? Math.min(31, Math.max(1, Number(dom))) : null, time: time || null, remind, is_active: true, ...(d.plus ? { target: Number(target) > 1 ? Math.min(1000, Number(target)) : null, unit: Number(target) > 1 && unit.trim() ? unit.trim() : null } : {}) }
          : kind === 'tugas' ? { text: name.trim(), due_date: due || null, agenda: agenda.trim() || null, ...(d.plus ? { amount: Number(nominal) || null } : {}) } : { title: name.trim(), description: desc.trim() || null };
        const { error } = old ? await supabase.from(table).update(row).eq('id', old.id).select().single() : await supabase.from(table).insert({ ...row, user_id });
        if (error) throw error;
        if (kini && awal) {
          const p = { p_id: routine!.id, p_date: logDate(routine!, today()) };
          if (off !== awal.off) await rpc('routine_skip', { ...p, p_on: off });
          if (!off && Number(target) > 1 && routine!.target && n !== awal.n) await rpc('routine_step', { ...p, p_delta: n - awal.n });
        }
        // Ide yang dijadikan tugas ditandai selesai.
        if (!old && kind === 'tugas' && f.get('arah')) await supabase.from('ideas').update({ is_checked: true }).eq('id', f.get('arah')!);
        await d.reload(); return 'Tersimpan.';
      }}>
      {!old && <Seg label="Jenis" value={kind} onChange={setKind} options={[['rutinitas', 'Rutinitas'], ...(d.blok ? [['blok', 'Blok waktu'] as const] : []), ['tugas', 'Tugas'], ...(start === 'ide' ? [['ide', 'Ide'] as const] : [])]} />}
      <Field label={kind === 'blok' ? 'Kegiatan' : 'Nama'} value={name} maxLength={kind === 'blok' ? 120 : 200} autoFocus={!old} onChange={(e) => setName(e.target.value)} />
      {dari?.description && <Note>Keterangan ide: {dari.description}</Note>}
      {kind === 'rutinitas' && <>
        <Seg label="Seberapa sering" value={freq} onChange={setFreq} options={[['daily', 'Harian'], ['weekly', 'Mingguan'], ['monthly', 'Bulanan']]} />
        {freq === 'weekly' && <fieldset><legend className="mb-2 text-sm">Hari (kosongkan bila bebas dalam sepekan)</legend><div className="grid grid-cols-7 gap-1.5">{DAYS.map(([n, t]) => { const on = days.includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => setDays(on ? days.filter((x) => x !== n) : [...days, n])} className={`min-h-[44px] rounded-xl border text-sm ${on ? 'border-accent bg-active' : 'border-line2 bg-card'}`}>{t}</button>; })}</div></fieldset>}
        <Two>{freq === 'monthly' && <Field label="Tanggal" type="number" min={1} max={31} value={dom} placeholder="Bebas" onChange={(e) => setDom(e.target.value)} />}<Field label="Jam" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Two>
        {d.plus && <fieldset><legend className="mb-1.5 text-sm">Jumlah per {freq === 'daily' ? 'hari' : 'jadwal'}, boleh dikosongkan</legend><div className="grid grid-cols-2 gap-2.5"><input aria-label="Jumlah" className="field" type="number" inputMode="numeric" min={2} max={1000} placeholder="4" value={target} onChange={(e) => setTarget(e.target.value)} /><input aria-label="Satuan" className="field" maxLength={20} placeholder="halaman" value={unit} onChange={(e) => setUnit(e.target.value)} /></div></fieldset>}
        <Toggle title="Ingatkan saya" sub={time ? `Setiap jam ${time.replace(':', '.')}` : 'Isi jam supaya bisa diingatkan'} on={remind && !!time} disabled={!time} onChange={setRemind} />
        {kini && awal && <div className="rounded-2xl bg-inset px-4 py-1.5">
          {!!routine!.target && !off && <div className="flex min-h-[60px] items-center justify-between gap-3"><span>Hari ini<span className="muted block">{n} dari {routine!.target} {routine!.unit}</span></span><span className="flex gap-2">{([[-1, 'Kurangi satu', '−'], [1, 'Tambah satu', '+']] as const).map(([x, l, s]) => <button key={x} type="button" aria-label={l} disabled={n + x < 0 || n + x > routine!.target!} onClick={() => setN(n + x)} className="grid h-11 w-11 place-items-center rounded-xl bg-line text-xl font-semibold disabled:opacity-40">{s}</button>)}</span></div>}
          <Toggle title="Libur hari ini" sub="Tidak diingatkan dan tidak mengurangi hasil" on={off} onChange={setOff} /></div>}
      </>}
      {kind === 'blok' && <>
        <div><Two><Field label="Mulai" type="time" value={bm} onChange={(e) => setBm(e.target.value)} /><Field label="Selesai" type="time" value={bs} onChange={(e) => setBs(e.target.value)} /></Two><p className="muted mt-1.5">{!bm || !bs ? 'Isi kedua jamnya.' : lama > 0 ? `Lamanya ${lamaTeks(lama)}.` : 'Jam selesai harus sesudah jam mulai.'}</p></div>
        <fieldset><legend className="mb-1.5 text-sm">Berulang di hari</legend><div className="grid grid-cols-7 gap-1.5">{DAYS.map(([n, t]) => { const on = bh.includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => setBh(on ? bh.filter((x) => x !== n) : [...bh, n])} className={`min-h-[44px] rounded-xl text-sm font-semibold ${on ? 'bg-brand text-white' : 'border border-edge text-body'}`}>{t}</button>; })}</div><p className="muted mt-1.5">Kosongkan bila hanya untuk satu hari.</p></fieldset>
        {!bh.length && <Field label="Tanggal" type="date" value={bt} min={blok ? undefined : today()} onChange={(e) => setBt(e.target.value)} />}
        <div className="rounded-2xl bg-inset px-4"><Toggle title="Ingatkan saat mulai" sub={bm ? `Jam ${clock(bm)}` : undefined} on={im} onChange={setIm} /><div className="border-t border-line"><Toggle title="Ingatkan saat selesai" sub={bs ? `Jam ${clock(bs)}` : undefined} on={is} onChange={setIs} /></div></div>
      </>}
      {kind === 'tugas' && <Two><Field label="Tenggat" type="date" value={due} onChange={(e) => setDue(e.target.value)} /><Field label="Kelompok" value={agenda} maxLength={60} placeholder="Opsional" onChange={(e) => setAgenda(e.target.value)} /></Two>}
      {kind === 'tugas' && d.plus && <div className="flex flex-col gap-1.5"><MoneyField label="Nominal, boleh dikosongkan" value={nominal} onChange={setNominal} /><Note>Bila diisi, pengeluarannya bisa langsung dicatat saat tugas ini dicentang.</Note></div>}
      {kind === 'ide' && <Field label="Keterangan" value={desc} maxLength={500} placeholder="Opsional" onChange={(e) => setDesc(e.target.value)} />}
    </Sheet>
  );
}

function NameForm({ kind }: { kind: 'kategori' | 'bisnis' }) {
  const f = useForm(), d = useData(), { session } = useAuth();
  const list = kind === 'kategori' ? d.categories : d.businesses; const old = list.find((x) => x.id === f.id);
  const [name, setName] = useState(old?.name ?? ''); const table = kind === 'kategori' ? 'finance_categories' : 'business_names';
  return (
    <Sheet title={`${old ? 'Ubah' : 'Tambah'} ${kind}`} submit="Simpan" onClose={f.close}
      danger={old && { text: `Hapus ${kind}`, ask: `Hapus ${kind} "${old.name}"? Transaksi lamanya tetap tersimpan.`, run: async () => { const { error } = await supabase.from(table).delete().eq('id', old.id); if (error) throw error; await d.reload(); return 'Dihapus.'; } }}
      onSubmit={async () => {
        const n = name.trim(); need(n, 'Isi nama lebih dulu.'); need(!list.some((x) => x.id !== old?.id && x.name.toLowerCase() === n.toLowerCase()), 'Nama itu sudah dipakai.');
        if (old) await rpc(kind === 'kategori' ? 'rename_category' : 'rename_business', { p_id: old.id, p_name: n });
        else { const { error } = await supabase.from(table).insert({ user_id: session!.user.id, name: n, ...(kind === 'kategori' ? { budget: 0 } : {}) }); if (error) throw error; }
        await d.reload(); return 'Tersimpan.';
      }}>
      <Field label={`Nama ${kind}`} value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
      {old && <Note>Nama baru ikut dipakai di semua transaksi lamanya.</Note>}
    </Sheet>
  );
}
