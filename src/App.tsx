import { Component, lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { configured } from './lib/supabase.ts';
import { diam, tujuan } from './lib/muat.ts';
import { hasPin } from './lib/pin.ts';
import { AuthProvider, useAuth } from './state/auth.tsx';
import { DataProvider, useData } from './state/data.tsx';
import { ToastProvider } from './state/toast.tsx';
import { Loading } from './ui/kit.tsx';
import { Landing } from './pages/landing.tsx';
import { CekEmail, Daftar, LockScreen, LupaSandi, Masuk, Mulai, SandiBaru } from './pages/masuk.tsx';

// Tiap bagian diunduh saat dibutuhkan, jadi halaman depan tetap ringan.
const keuangan = () => import('./pages/keuangan.tsx'), produktivitas = () => import('./pages/produktivitas.tsx'), akun = () => import('./pages/akun.tsx'), shell = () => import('./ui/shell.tsx'), laporan = () => import('./pages/laporan.tsx'), admin = () => import('./pages/admin.tsx'), legal = () => import('./pages/legal.tsx'), tambahan = () => import('./pages/tambahan.tsx'), unduh = () => import('./pages/unduh.tsx'), panduan = () => import('./pages/panduan.tsx'), tabungan = () => import('./pages/tabungan.tsx'), titipan = () => import('./pages/titipan.tsx');
// Membuka langsung halaman dalam aplikasi: mulai unduh sekarang, sambil sesi diperiksa.
if (!/^\/(masuk|daftar|cek-email|lupa-sandi|sandi-baru|privasi|ketentuan|unduh|panduan|panduan-telegram)?$/.test(location.pathname)) { shell().catch(() => {}); keuangan().catch(() => {}); }
const page = <M, K extends keyof M>(load: () => Promise<M>, name: K) => lazy(async () => ({ default: (await load())[name] as ComponentType }));
const Shell = page(shell, 'Shell');
const Beranda = page(keuangan, 'Beranda'), Bisnis = page(keuangan, 'Bisnis'), BudgetPage = page(keuangan, 'BudgetPage'), DetailRekening = page(keuangan, 'DetailRekening'), Hutang = page(keuangan, 'Hutang'), Rekening = page(keuangan, 'Rekening'), Transaksi = page(keuangan, 'Transaksi');
const Produktivitas = page(produktivitas, 'Produktivitas'), Laporan = page(laporan, 'Laporan'), Admin = page(admin, 'Admin'), AdminBayar = page(admin, 'Pembayaran'), AdminPengguna = page(admin, 'Pengguna'), AdminDetail = page(admin, 'DetailPengguna'), AdminBukti = page(admin, 'BuktiTransfer'), AdminPaket = page(admin, 'Paket'), AdminSetelan = page(admin, 'Setelan'), AdminTim = page(admin, 'Tim'), AdminRiwayat = page(admin, 'Riwayat');
const Berulang = page(tambahan, 'Berulang'), Tabungan = page(tabungan, 'Tabungan'), DetailTabungan = page(tabungan, 'DetailTabungan'), Titipan = page(titipan, 'DaftarTitipan'), DetailTitipan = page(titipan, 'DetailTitipan'), Impor = page(tambahan, 'Impor');
const Langganan = page(akun, 'Langganan'), Lainnya = page(akun, 'Lainnya'), Notifikasi = page(akun, 'Notifikasi'), Profil = page(akun, 'Profil'), Telegram = page(akun, 'Telegram'), Widget = page(akun, 'Widget');
const Unduh = page(unduh, 'Unduh'), Panduan = page(panduan, 'Panduan'), PanduanTelegram = page(() => import('./pages/panduan-telegram.tsx'), 'PanduanTelegram');
const Legal = lazy(() => legal().then((m) => ({ default: m.Legal })));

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
  const fresh = () => { const t = Date.now() - Number(sessionStorage.getItem(key) ?? 0); return t >= 0 && t < IDLE; };
  const [locked, setLocked] = useState(() => hasPin(uid) && !fresh());
  useEffect(() => {
    if (locked) { sessionStorage.removeItem(key); return; }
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
  // Setelah masuk, siapkan bagian lain di belakang layar agar pindah menu tidak menunggu.
  useEffect(() => { if (!session) return; const t = setTimeout(() => { diam.aktif = true; void Promise.allSettled([keuangan(), produktivitas(), akun(), laporan(), tambahan(), tabungan()]).then(() => { diam.aktif = false; }); }, 1500); return () => clearTimeout(t); }, [!session]); // eslint-disable-line
  if (!ready) return <Loading />;
  // Datang dari widget tetapi belum masuk: sesudah masuk, kembali ke halaman penghubung.
  if (!session) { if (location.pathname === '/widget' && location.search) sessionStorage.setItem('sft_tujuan', '/widget' + location.search); return <Navigate to="/masuk" replace />; }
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
  // Pengunjung baru langsung melihat halaman depan, tanpa menunggu sesi diperiksa.
  if (!ready) return location.pathname === '/' && !Object.keys(localStorage).some((k) => k.startsWith('sb-')) ? <Outlet /> : <Loading />;
  return session ? <Navigate to={recovery ? '/sandi-baru' : tujuan()} replace /> : <Outlet />;
}

export function App() {
  if (!configured) return <main className="mx-auto flex max-w-[480px] flex-col gap-3 px-4 py-20"><h1 className="text-2xl">Aplikasi belum tersambung</h1><p className="text-body">Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di pengaturan Vercel, lalu deploy ulang. Langkahnya ada di PANDUAN-SETUP.md.</p></main>;
  return (
    <Guard><ToastProvider><AuthProvider><BrowserRouter><Suspense fallback={<Loading />}><Routes>
      <Route element={<Guest />}>
        <Route path="/" element={<Landing />} /><Route path="/masuk" element={<Masuk />} /><Route path="/daftar" element={<Daftar />} /><Route path="/cek-email" element={<CekEmail />} /><Route path="/lupa-sandi" element={<LupaSandi />} />
      </Route>
      <Route path="/sandi-baru" element={<SandiBaru />} /><Route path="/unduh" element={<Unduh />} /><Route path="/panduan" element={<Panduan />} /><Route path="/panduan-telegram" element={<PanduanTelegram />} /><Route path="/privasi" element={<Legal page="privasi" />} /><Route path="/ketentuan" element={<Legal page="ketentuan" />} />
      <Route element={<Private />}>
        <Route path="/mulai" element={<Mulai />} />
        <Route element={<Shell />}>
          <Route path="/beranda" element={<Beranda />} /><Route path="/transaksi" element={<Transaksi />} /><Route path="/rekening" element={<Rekening />} /><Route path="/rekening/:id" element={<DetailRekening />} />
          <Route path="/hutang" element={<Hutang />} /><Route path="/budget" element={<BudgetPage />} /><Route path="/bisnis" element={<Bisnis />} /><Route path="/laporan" element={<Laporan />} />
          <Route path="/berulang" element={<Berulang />} /><Route path="/target" element={<Navigate to="/tabungan" replace />} /><Route path="/tabungan" element={<Tabungan />} /><Route path="/tabungan/:id" element={<DetailTabungan />} />
          <Route path="/titipan" element={<Titipan />} /><Route path="/titipan/:id" element={<DetailTitipan />} /><Route path="/impor" element={<Impor />} />
          <Route path="/produktivitas" element={<Produktivitas />} /><Route path="/lainnya" element={<Lainnya />} /><Route path="/telegram" element={<Telegram />} /><Route path="/widget" element={<Widget />} /><Route path="/langganan" element={<Langganan />} />
          <Route path="/profil" element={<Profil />} /><Route path="/notifikasi" element={<Notifikasi />} /><Route path="/admin" element={<Admin />} /><Route path="/admin/pembayaran" element={<AdminBayar />} />
          <Route path="/admin/pengguna" element={<AdminPengguna />} /><Route path="/admin/pengguna/:id" element={<AdminDetail />} /><Route path="/admin/bukti" element={<AdminBukti />} /><Route path="/admin/paket" element={<AdminPaket />} /><Route path="/admin/setelan" element={<AdminSetelan />} /><Route path="/admin/tim" element={<AdminTim />} /><Route path="/admin/riwayat" element={<AdminRiwayat />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense></BrowserRouter></AuthProvider></ToastProvider></Guard>
  );
}
