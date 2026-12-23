import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { configured } from './lib/supabase.ts';
import { hasPin } from './lib/pin.ts';
import { AuthProvider, useAuth } from './state/auth.tsx';
import { DataProvider, useData } from './state/data.tsx';
import { ToastProvider } from './state/toast.tsx';
import { Loading } from './ui/kit.tsx';
import { Shell } from './ui/shell.tsx';
import { Beranda, Bisnis, BudgetPage, DetailRekening, Hutang, Rekening, Transaksi } from './pages/keuangan.tsx';
import { Produktivitas } from './pages/produktivitas.tsx';
import { Langganan, Lainnya, Notifikasi, Profil, Telegram } from './pages/akun.tsx';
import { CekEmail, Daftar, LockScreen, LupaSandi, Masuk, Mulai, SandiBaru } from './pages/masuk.tsx';

const Laporan = lazy(() => import('./pages/laporan.tsx').then((m) => ({ default: m.Laporan })));
const Admin = lazy(() => import('./pages/admin.tsx').then((m) => ({ default: m.Admin })));
const AdminBayar = lazy(() => import('./pages/admin.tsx').then((m) => ({ default: m.AdminBayar })));
const Landing = lazy(() => import('./pages/landing.tsx').then((m) => ({ default: m.Landing })));
const Legal = lazy(() => import('./pages/landing.tsx').then((m) => ({ default: m.Legal })));

class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    return this.state.bad ? <main className="mx-auto flex max-w-[420px] flex-col gap-4 px-4 py-20"><h1 className="text-2xl">Halaman ini gagal ditampilkan</h1><p className="text-body">Data Anda aman. Muat ulang untuk mencoba lagi.</p><button type="button" className="btn" onClick={() => location.assign('/beranda')}>Muat ulang</button></main> : this.props.children;
  }
}

const IDLE = 5 * 60000;
/** Layar PIN. Terkunci saat dibuka, dan setelah 5 menit tanpa sentuhan. */
function Lock({ uid, children }: { uid: string; children: ReactNode }) {
  const key = `sft_buka_${uid}`;
  const fresh = () => Date.now() - Number(sessionStorage.getItem(key) ?? 0) < IDLE;
  const [locked, setLocked] = useState(() => hasPin(uid) && !fresh());
  useEffect(() => {
    if (locked) return;
    const touch = () => { if (!hasPin(uid) || fresh()) sessionStorage.setItem(key, String(Date.now())); else setLocked(true); };
    const check = () => { if (hasPin(uid) && !fresh()) setLocked(true); };
    if (!fresh()) sessionStorage.setItem(key, String(Date.now()));
    const t = setInterval(check, 10000); const ev = ['pointerdown', 'keydown'] as const;
    ev.forEach((e) => addEventListener(e, touch, true)); document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); ev.forEach((e) => removeEventListener(e, touch, true)); document.removeEventListener('visibilitychange', check); };
  }, [locked, uid]); // eslint-disable-line
  return locked ? <LockScreen onOpen={() => { sessionStorage.setItem(key, String(Date.now())); setLocked(false); }} /> : <>{children}</>;
}
function Private() {
  const { session, ready, recovery } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <Navigate to="/masuk" replace />;
  if (recovery) return <Navigate to="/sandi-baru" replace />;
  return <Lock key={session.user.id} uid={session.user.id}><DataProvider><Onboard /></DataProvider></Lock>;
}
function Onboard() {
  const { settings, active, state } = useAuth(), d = useData(), path = useLocation().pathname;
  if (state === 'siap' && d.status === 'siap') {
    if (!settings.onboarded && active && path !== '/mulai') return <Navigate to="/mulai" replace />;
    if ((settings.onboarded || !active) && path === '/mulai') return <Navigate to="/beranda" replace />;
  } else if (path === '/mulai') return <Loading />;
  return <Outlet />;
}
function Guest() {
  const { session, ready, recovery } = useAuth();
  if (!ready) return <Loading />;
  return session ? <Navigate to={recovery ? '/sandi-baru' : '/beranda'} replace /> : <Outlet />;
}

export function App() {
  if (!configured) return <main className="mx-auto flex max-w-[480px] flex-col gap-3 px-4 py-20"><h1 className="text-2xl">Aplikasi belum tersambung</h1><p className="text-body">Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di pengaturan Vercel, lalu deploy ulang. Langkahnya ada di PANDUAN-SETUP.md.</p></main>;
  return (
    <Guard><ToastProvider><AuthProvider><BrowserRouter><Suspense fallback={<Loading />}><Routes>
      <Route element={<Guest />}>
        <Route path="/" element={<Landing />} /><Route path="/masuk" element={<Masuk />} /><Route path="/daftar" element={<Daftar />} /><Route path="/cek-email" element={<CekEmail />} /><Route path="/lupa-sandi" element={<LupaSandi />} />
      </Route>
      <Route path="/sandi-baru" element={<SandiBaru />} /><Route path="/privasi" element={<Legal page="privasi" />} /><Route path="/ketentuan" element={<Legal page="ketentuan" />} />
      <Route element={<Private />}>
        <Route path="/mulai" element={<Mulai />} />
        <Route element={<Shell />}>
          <Route path="/beranda" element={<Beranda />} /><Route path="/transaksi" element={<Transaksi />} /><Route path="/rekening" element={<Rekening />} /><Route path="/rekening/:id" element={<DetailRekening />} />
          <Route path="/hutang" element={<Hutang />} /><Route path="/budget" element={<BudgetPage />} /><Route path="/bisnis" element={<Bisnis />} /><Route path="/laporan" element={<Laporan />} />
          <Route path="/produktivitas" element={<Produktivitas />} /><Route path="/lainnya" element={<Lainnya />} /><Route path="/telegram" element={<Telegram />} /><Route path="/langganan" element={<Langganan />} />
          <Route path="/profil" element={<Profil />} /><Route path="/notifikasi" element={<Notifikasi />} /><Route path="/admin" element={<Admin />} /><Route path="/admin/pembayaran" element={<AdminBayar />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense></BrowserRouter></AuthProvider></ToastProvider></Guard>
  );
}
