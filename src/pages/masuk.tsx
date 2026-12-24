import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorText, rpc, supabase, tautanHangus } from '../lib/supabase.ts';
import { digits, newId, trialText } from '../lib/format.ts';
import { today } from '../lib/dates.ts';
import { tujuan } from '../lib/muat.ts';
import { checkBiometric, checkPin, hasBiometric } from '../lib/pin.ts';
import { useAuth } from '../state/auth.tsx';
import { lepasPerangkatLain } from '../lib/push.ts';
import { useData } from '../state/data.tsx';
import { Amount, Brand, Field, MoneyField, Password, Pick } from '../ui/kit.tsx';

function Frame({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  const { app } = useAuth();
  useEffect(() => { document.title = `${title} | Kashari`; }, [title]);
  return (
    <div className="min-h-[100dvh] lg:grid lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-deep p-[60px] lg:flex"><Link to="/" className="self-start"><Brand size={44} className="text-[26px] !text-white" /></Link><div><p className="max-w-[560px] text-[46px] font-bold leading-[54px] tracking-tight [text-wrap:balance]">Tahu uang Anda ada di mana, setiap hari.</p><p className="mt-4 max-w-[460px] text-lg leading-7 text-[#ede9fe]">Catat pribadi dan bisnis dalam satu tempat, dari aplikasi atau Telegram.</p></div><p className="text-[#ede9fe]">{app.trial_days ? `Gratis ${trialText(app.trial_days)} pertama` : ''}</p></div>
      <main className="mx-auto flex w-full max-w-[450px] flex-col px-4 py-7 lg:justify-center"><Link to="/" className="mb-10 self-start lg:hidden"><Brand size={40} className="text-[22px]" /></Link><h1 className="text-[28px] leading-9">{title}</h1>{sub && <p className="mt-1.5 text-body">{sub}</p>}<div className="mt-5 flex flex-col gap-4">{children}</div></main>
    </div>
  );
}
function useSubmit(f: () => Promise<void>) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return { busy, error, setError, onSubmit: async (e: FormEvent) => { e.preventDefault(); if (busy) return; setBusy(true); setError(''); try { await f(); } catch (x) { setError(errorText(x)); } finally { setBusy(false); } } };
}
const Err = ({ children }: { children: string }) => (children ? <p role="alert" className="rounded-xl bg-[#3b1a2b] px-3.5 py-2.5 text-down">{children}</p> : null);

export function Masuk() {
  const [email, setEmail] = useState(''), [pass, setPass] = useState(''); const nav = useNavigate(), reason = (useLocation().state as { pesan?: string } | null)?.pesan ?? (tautanHangus ? 'Tautan di email itu sudah kedaluwarsa atau pernah dipakai. Coba masuk. Bila akun belum aktif, kami kirim tautan baru.' : undefined);
  const s = useSubmit(async () => { const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass }); if (error) { if (/not confirmed/i.test(error.message)) { nav('/cek-email', { state: { email: email.trim() } }); return; } throw error; } nav(tujuan(), { replace: true }); });
  return <Frame title="Masuk" sub="Lanjutkan mencatat keuangan Anda."><form onSubmit={s.onSubmit} className="flex flex-col gap-4">{reason && <p role="status" className="text-warn">{reason}</p>}<Field label="Email" type="email" required autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} /><div><Password label="Kata sandi" minLength={1} autoComplete="current-password" placeholder="Kata sandi Anda" value={pass} onChange={(e) => setPass(e.target.value)} /><div className="text-right"><Link to="/lupa-sandi" className="btn-text">Lupa kata sandi?</Link></div></div><Err>{s.error}</Err><button className="btn" disabled={s.busy}>{s.busy ? 'Memeriksa…' : 'Masuk'}</button></form><p className="text-center">Belum punya akun? <Link to="/daftar" className="inline-block py-2">Daftar gratis</Link></p></Frame>;
}
export function Daftar() {
  const { app } = useAuth(), nav = useNavigate(); const [name, setName] = useState(''), [email, setEmail] = useState(''), [pass, setPass] = useState('');
  const s = useSubmit(async () => {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pass, options: { data: { full_name: name.trim() }, emailRedirectTo: `${location.origin}/beranda` } });
    if (error) throw error; if (data.user && !data.user.identities?.length) throw new Error('already registered');
    if (data.session) nav('/beranda', { replace: true }); else nav('/cek-email', { state: { email: email.trim() } });
  });
  return <Frame title="Buat akun" sub={app.trial_days ? `Gratis ${trialText(app.trial_days)} pertama, tanpa kartu kredit.` : undefined}><form onSubmit={s.onSubmit} className="flex flex-col gap-4"><Field label="Nama" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /><Field label="Email" type="email" required autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Password label="Kata sandi (minimal 8 karakter)" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /><Err>{s.error}</Err><button className="btn" disabled={s.busy}>{s.busy ? 'Mendaftarkan…' : 'Daftar'}</button><p className="muted text-center">Dengan mendaftar, Anda menyetujui <Link to="/ketentuan" className="underline">ketentuan</Link> dan <Link to="/privasi" className="underline">kebijakan privasi</Link>.</p></form><p className="text-center">Sudah punya akun? <Link to="/masuk" className="inline-block py-2">Masuk</Link></p></Frame>;
}
export function CekEmail() {
  const email = (useLocation().state as { email?: string } | null)?.email; const [sent, setSent] = useState(false);
  const s = useSubmit(async () => { const { error } = await supabase.auth.resend({ type: 'signup', email: email!, options: { emailRedirectTo: `${location.origin}/beranda` } }); if (error) throw error; setSent(true); });
  return <Frame title="Buka email Anda" sub={`Kami mengirim tautan konfirmasi ke ${email ?? 'email Anda'}. Tekan tautan itu untuk mengaktifkan akun.`}><p className="text-body">Tidak ada di kotak masuk? Periksa folder spam, lalu kirim ulang bila perlu.</p><Err>{s.error}</Err><Link to="/masuk" className="btn">Saya sudah konfirmasi</Link>{email && <form onSubmit={s.onSubmit}><button className="btn-2 w-full" disabled={s.busy || sent}>{sent ? 'Tautan sudah dikirim ulang' : 'Kirim ulang tautan'}</button></form>}</Frame>;
}
export function LupaSandi() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false);
  const s = useSubmit(async () => { const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/sandi-baru` }); if (error) throw error; setSent(true); });
  return <Frame title="Lupa kata sandi" sub="Masukkan email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.">{sent ? <p role="status" className="rounded-2xl bg-card px-4 py-3">Bila {email.trim()} terdaftar, tautannya sudah dikirim. Periksa kotak masuk dan folder spam.</p> : <form onSubmit={s.onSubmit} className="flex flex-col gap-4"><Field label="Email" type="email" required autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Err>{s.error}</Err><button className="btn" disabled={s.busy}>{s.busy ? 'Mengirim…' : 'Kirim tautan'}</button></form>}<Link to="/masuk" className="btn-text">Kembali ke Masuk</Link></Frame>;
}
export function SandiBaru() {
  const { session, ready, recovery, endRecovery } = useAuth(), nav = useNavigate(); const [a, setA] = useState(''), [b, setB] = useState('');
  const s = useSubmit(async () => { if (a !== b) { s.setError('Kedua kata sandi belum sama.'); return; } const { error } = await supabase.auth.updateUser({ password: a }); if (error) throw error; await supabase.auth.signOut({ scope: 'others' }); await lepasPerangkatLain(); endRecovery(); nav('/beranda', { replace: true }); });
  if (ready && (!session || !recovery)) return <Frame title="Tautan sudah tidak berlaku" sub="Tautan hanya bisa dipakai sekali dan ada batas waktunya."><Link to="/lupa-sandi" className="btn">Minta tautan baru</Link></Frame>;
  return <Frame title="Kata sandi baru" sub="Setelah disimpan, perangkat lain akan keluar otomatis."><form onSubmit={s.onSubmit} className="flex flex-col gap-4"><Password label="Kata sandi baru" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /><Password label="Ulangi kata sandi" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /><Err>{s.error}</Err><button className="btn" disabled={s.busy}>{s.busy ? 'Menyimpan…' : 'Simpan kata sandi'}</button></form></Frame>;
}

/** Tiga langkah pertama akun baru: rekening, budget, transaksi pertama. */
export function Mulai() {
  const d = useData(), { saveSettings, settings } = useAuth(), nav = useNavigate(); const [step, setStep] = useState(() => (d.open.length ? 2 : 1));
  const [w, setW] = useState(() => [{ id: newId(), name: 'Tunai', kind: 'cash', v: '' }, { id: newId(), name: 'Bank', kind: 'bank', v: '' }, { id: newId(), name: 'E-wallet', kind: 'ewallet', v: '' }]);
  const [b, setB] = useState<Record<string, string>>({}), [extra, setExtra] = useState<string | null>(null);
  const [id] = useState(newId), [amount, setAmount] = useState(''), [notes, setNotes] = useState(''), [cat, setCat] = useState(''), [wallet, setWallet] = useState('');
  useEffect(() => { document.title = 'Langkah awal | Kashari'; window.scrollTo(0, 0); }, [step]);
  const finish = async (to = '/beranda') => { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; await saveSettings({ onboarded: true, ...(['Asia/Makassar', 'Asia/Jayapura'].includes(tz) ? { timezone: tz } : {}) }); nav(to, { replace: true }); };
  const s = useSubmit(async () => {
    if (step === 1) {
      if (w.some((x) => Number(x.v) > 0 && !x.name.trim())) { s.setError('Isi nama rekening yang saldonya sudah Anda isi.'); return; }
      const fill = w.filter((x) => x.v !== '' && x.name.trim()), list = fill.length ? fill : [{ ...w[0], v: '0' }];
      for (const x of list) await rpc('create_wallet', { p_id: x.id, p_name: x.name, p_kind: x.kind, p_balance: Number(x.v) });
      await d.reload(); setStep(2);
    } else if (step === 2) {
      const items = Object.entries(b).filter(([, v]) => Number(v) > 0).map(([category_id, v]) => ({ category_id, amount: Number(v) }));
      if (items.length) { await rpc('save_budgets', { p_items: items, p_month: d.period.month, p_year: d.period.year, p_calendar: settings.calendar }); await d.reload(); } setStep(3);
    } else {
      if (!Number(amount)) { s.setError('Isi nominal lebih dulu.'); return; } if (!cat) { s.setError('Pilih kategori lebih dulu.'); return; }
      await rpc('save_transaction', { p_id: id, p_date: today(), p_type: 'expense', p_amount: Number(amount), p_wallet: wallet || d.open[0]?.id, p_category: cat, p_notes: notes }); await d.reload(); await finish();
    }
  });
  const addCat = async () => { const n = extra?.trim(); if (!n) { setExtra(null); return; } try { const { data } = await supabase.auth.getSession(); const { error } = await supabase.from('finance_categories').insert({ user_id: data.session!.user.id, name: n, budget: 0 }); if (error) throw error; await d.reload(); setExtra(null); } catch (e) { s.setError(errorText(e)); } };
  const T = [['Uang Anda disimpan di mana saja?', 'Isi saldo sekarang. Kosongkan yang tidak Anda pakai, rekening lain bisa ditambah nanti.'], ['Berapa batas belanja per bulan?', 'Kosongkan bila belum yakin. Kategori tetap bisa dipakai.'], ['Catat transaksi pertama', 'Apa yang terakhir Anda beli hari ini?']][step - 1];
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[560px] flex-col px-4 py-6 lg:justify-center">
      <div className="muted">Langkah {step} dari 3</div><div aria-hidden="true" className="mt-2.5 grid grid-cols-3 gap-1.5">{[1, 2, 3].map((n) => <div key={n} className={`h-1.5 rounded ${n <= step ? 'bg-accent' : 'bg-line2'}`} />)}</div>
      <h1 className="mt-6 text-[26px] leading-8">{T[0]}</h1><p className="mt-2 text-body">{T[1]}</p>
      <form onSubmit={s.onSubmit} noValidate className="mt-4 flex flex-1 flex-col gap-3.5 lg:flex-none">
        {step === 1 && <>{w.map((x, i) => i < 3 ? <MoneyField key={x.id} label={x.name} value={x.v} onChange={(v) => setW(w.map((y) => (y.id === x.id ? { ...y, v } : y)))} /> : <div key={x.id} className="grid grid-cols-2 gap-2.5"><Field label="Nama rekening" value={x.name} maxLength={60} onChange={(e) => setW(w.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)))} /><MoneyField label="Saldo" value={x.v} onChange={(v) => setW(w.map((y) => (y.id === x.id ? { ...y, v } : y)))} /></div>)}<button type="button" className="btn-text self-start" onClick={() => setW([...w, { id: newId(), name: '', kind: 'bank', v: '' }])}>Tambah rekening lain</button></>}
        {step === 2 && <>{d.categories.map((c) => <MoneyField key={c.id} label={c.name} value={b[c.id] ?? ''} onChange={(v) => setB({ ...b, [c.id]: v })} />)}{extra === null ? <button type="button" className="btn-text self-start" onClick={() => setExtra('')}>Tambah kategori lain</button> : <div className="flex items-end gap-2.5"><div className="flex-1"><Field label="Nama kategori" autoFocus maxLength={60} value={extra} onChange={(e) => setExtra(e.target.value)} /></div><button type="button" className="btn-2" onClick={() => void addCat()}>Tambah</button></div>}</>}
        {step === 3 && <><Amount label="Nominal" value={amount} onChange={(v) => setAmount(digits(v))} /><Field label="Catatan" value={notes} maxLength={200} placeholder="Contoh: Makan siang" onChange={(e) => setNotes(e.target.value)} /><fieldset><legend className="mb-2 text-sm">Kategori</legend><div className="flex flex-wrap gap-2">{d.categories.map((c) => <button key={c.id} type="button" aria-pressed={cat === c.name} onClick={() => setCat(c.name)} className={`min-h-[44px] rounded-[14px] border px-4 ${cat === c.name ? 'border-accent bg-active' : 'border-line2 bg-card'}`}>{c.name}</button>)}</div></fieldset><Pick label="Rekening" value={wallet || (d.open[0]?.id ?? '')} onChange={setWallet} options={d.open.map((x) => [x.id, x.name] as [string, string])} /><div className="card"><h2 className="h2">Lebih cepat lewat Telegram</h2><p className="muted">Anda juga bisa mencatat lewat chat. Hubungkan kapan saja di menu Lainnya, Telegram.</p></div></>}
        <div className="flex-1" /><Err>{s.error}</Err><button className="btn" disabled={s.busy}>{s.busy ? 'Menyimpan…' : step === 3 ? 'Simpan dan buka Beranda' : 'Lanjut'}</button>
        {step > 1 && <button type="button" className="btn-text" disabled={s.busy} onClick={() => { s.setError(''); if (step === 2) setStep(3); else finish().catch((e) => s.setError(errorText(e))); }}>Lewati</button>}
      </form>
    </main>
  );
}

export function LockScreen({ onOpen }: { onOpen: () => void }) {
  const { session, profile, signOut } = useAuth(); const uid = session!.user.id; const [pin, setPin] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [bio] = useState(() => hasBiometric(uid)); const pinRef = useRef('');
  const push = async (c: string) => {
    if (busy || pinRef.current.length >= 6) return; const p = pinRef.current + c; pinRef.current = p; setPin(p); setMsg(''); if (p.length < 6) return;
    setBusy(true); const r = await checkPin(uid, p); setBusy(false); if (r.ok) { onOpen(); return; } pinRef.current = ''; setPin(''); setMsg(r.wait ? `Terlalu banyak salah. Coba lagi dalam ${r.wait >= 60 ? Math.ceil(r.wait / 60) + ' menit' : r.wait + ' detik'}.` : 'PIN salah. Coba lagi.');
  };
  const del = () => { pinRef.current = pinRef.current.slice(0, -1); setPin(pinRef.current); };
  const scan = async () => { if (await checkBiometric(uid)) onOpen(); else setMsg('Belum berhasil. Coba lagi atau pakai PIN.'); };
  const fns = useRef({ push, del }); fns.current = { push, del };
  useEffect(() => { document.title = 'Terkunci | Kashari'; const f = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) void fns.current.push(e.key); else if (e.key === 'Backspace') fns.current.del(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const key = 'min-h-[62px] rounded-2xl text-2xl font-semibold';
  return <main className="mx-auto flex min-h-[100dvh] w-full max-w-[390px] flex-col justify-center gap-5 px-4 py-8 text-center"><div><h1 className="text-2xl">Masukkan PIN</h1><p className="mt-1.5 text-body">Akun {profile?.full_name || session?.user.email}</p></div><div role="img" aria-label={`${pin.length} dari 6 angka terisi`} className="flex justify-center gap-3.5">{[0, 1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-3.5 w-3.5 rounded-full ${n < pin.length ? 'bg-accent' : 'bg-track'}`} />)}</div><p role="alert" className="min-h-[21px] text-down">{msg}</p><div className="grid grid-cols-3 gap-3">{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => <button key={n} type="button" className={`${key} bg-card`} onClick={() => void push(n)}>{n}</button>)}{bio ? <button type="button" className="btn-text" onClick={() => void scan()}>Sidik jari</button> : <span />}<button type="button" className={`${key} bg-card`} onClick={() => void push('0')}>0</button><button type="button" className="btn-text" onClick={del}>Hapus</button></div><button type="button" className="btn-text" onClick={() => void signOut()}>Lupa PIN? Keluar lalu masuk lagi</button></main>;
}
