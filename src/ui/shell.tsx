import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { syncPush } from '../lib/push.ts';
import { peranOf, useAuth } from '../state/auth.tsx';
import { useToast } from '../state/toast.tsx';
import { useData } from '../state/data.tsx';
import { useAlerts, useLocalReminders } from '../state/alerts.ts';
import { Brand, Failed, Icon, Loading, Stat } from './kit.tsx';
import { Forms } from './forms.tsx';
import { useJagaFokus } from '../pages/fokus.tsx';

/** Formulir dibuka lewat alamat (?form=...), jadi tombol Back menutupnya. */
export function useForm() {
  const [params, setParams] = useSearchParams();
  const { active, profile } = useAuth(); const nav = useNavigate(); const toast = useToast();
  return {
    name: params.get('form'), id: params.get('id'), get: (k: string) => params.get(k),
    open: (form: string, extra: Record<string, string> = {}) => {
      if (!active) { toast(profile?.nonaktif_sejak ? 'Akun ini dinonaktifkan. Hubungi admin.' : 'Masa aktif sudah habis. Pilih paket untuk mencatat lagi.', true); nav('/langganan'); return; }
      const p = new URLSearchParams(params); p.delete('id'); p.set('form', form); for (const k in extra) p.set(k, extra[k]);
      setParams(p, { state: { form: true } });
    },
    close: () => {
      if ((window.history.state?.usr as { form?: boolean } | null)?.form) nav(-1);
      else { const p = new URLSearchParams(params); for (const k of ['form', 'id', 'jenis', 'arah']) p.delete(k); setParams(p, { replace: true }); }
    },
  };
}

const GROUPS: [string, [string, string][]][] = [
  ['Utama', [['/beranda', 'Beranda'], ['/transaksi', 'Transaksi']]],
  ['Keuangan', [['/rekening', 'Rekening'], ['/hutang', 'Hutang dan piutang'], ['/budget', 'Budget dan kategori'], ['/berulang', 'Transaksi berulang'], ['/tabungan', 'Tabungan'], ['/titipan', 'Titipan'], ['/bisnis', 'Bisnis'], ['/laporan', 'Laporan']]],
  ['Pendamping', [['/produktivitas', 'Produktivitas']]],
  ['Akun', [['/telegram', 'Telegram'], ['/widget', 'Widget HP'], ['/langganan', 'Langganan'], ['/profil', 'Profil dan keamanan']]],
];
const LAINNYA = ['/lainnya', '/rekening', '/hutang', '/budget', '/bisnis', '/laporan', '/berulang', '/tabungan', '/titipan', '/impor', '/telegram', '/widget', '/langganan', '/profil', '/admin'];

export function Shell() {
  const { signOut, session, profile, state, reload, active, app } = useAuth();
  const data = useData(); const form = useForm(); const nav = useNavigate();
  useLocalReminders();
  useJagaFokus();
  const uid = session?.user.id;
  useEffect(() => { if (uid) void syncPush(uid).catch(() => {}); }, [uid]);
  const path = useLocation().pathname;
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  const out = async () => { await signOut(); nav('/masuk', { replace: true }); };
  const groups = GROUPS.map(([g, items]) => [g, items.filter(([to]) => (data.extra || to !== '/berulang') && (data.plus || to !== '/tabungan') && (data.penitip || to !== '/titipan'))] as [string, [string, string][]]);
  const peran = peranOf(profile), admin: [string, string][] = !app.versi ? [['/admin', 'Pengguna'], ['/admin/pembayaran', 'Pembayaran']] : peran === 'petugas' ? [['/admin', 'Bukti transfer']] : [['/admin', 'Ringkasan'], ['/admin/pengguna', 'Pengguna'], ...(peran === 'super' ? [['/admin/paket', 'Paket'], ['/admin/tim', 'Tim']] as [string, string][] : [])];
  const side = peran ? [...groups, ['Admin', admin] as [string, [string, string][]]] : groups;
  const tab = (to: string, icon: string, text: string, on: boolean) => <Link to={to} aria-current={on ? 'page' : undefined} className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-xs ${on ? 'font-semibold text-link' : 'text-muted'}`}><Icon name={icon} />{text.length > 11 ? <span className="text-[11px] tracking-tight">{text}</span> : text}</Link>;
  return (
    <div className="lg:flex">
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col overflow-y-auto bg-side px-4 py-5 lg:flex">
        <div className="px-3 pb-4"><Brand /></div>
        <button type="button" onClick={() => form.open('transaksi')} className="btn min-h-[46px] text-[15px]">Catat transaksi</button>
        <nav aria-label="Menu utama">
          {side.map(([g, items]) => <div key={g}><div className="px-3 pb-0.5 pt-3 text-[13px] text-muted">{g}</div>{items.map(([to, t]) => <NavLink key={to} to={to} end={to === '/admin'} className={({ isActive }) => `flex min-h-[42px] items-center rounded-xl px-3 ${isActive ? 'bg-active font-semibold text-white' : 'text-body hover:bg-card'}`}>{t}</NavLink>)}</div>)}
        </nav>
        <button type="button" onClick={out} className="mt-2 min-h-[44px] px-3 text-left text-down">Keluar</button>
      </aside>
      <main className="mx-auto min-h-screen w-full max-w-[1200px] flex-1 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
        {state === 'siap' && !active && path !== '/langganan' && <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-[#3b2a10] px-4 py-2 text-warn"><span>{profile?.nonaktif_sejak ? 'Akun ini dinonaktifkan.' : 'Masa aktif sudah habis.'} Data Anda tetap bisa dilihat dan diunduh.</span><Link to="/langganan" className="btn-text font-semibold text-warn underline">{profile?.nonaktif_sejak ? 'Lihat' : 'Pilih paket'}</Link></div>}
        {state === 'gagal' ? <Failed retry={reload} /> : data.status === 'gagal' ? <Failed retry={data.reload} /> : state === 'memuat' || data.status === 'memuat' ? <Loading /> : <Suspense fallback={<Loading />}><Outlet /></Suspense>}
      </main>
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center border-t border-line bg-side px-1 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 lg:hidden">
        {tab('/beranda', 'home', 'Beranda', path === '/beranda' || path === '/notifikasi')}{tab('/transaksi', 'swap', 'Transaksi', path === '/transaksi')}
        <button type="button" aria-label="Catat transaksi" onClick={() => form.open('transaksi')} className="grid h-[54px] w-[54px] place-items-center justify-self-center rounded-[18px] bg-brand text-white"><Icon name="plus" size={26} w={2.4} /></button>
        {tab('/produktivitas', 'check', 'Produktivitas', path === '/produktivitas')}{tab('/lainnya', 'menu', 'Lainnya', LAINNYA.some((p) => path.startsWith(p)))}
      </nav>
      {state === 'siap' && data.status === 'siap' && <Forms />}
    </div>
  );
}

/** Kepala halaman. "actions" tampil di kanan pada desktop; di ponsel tiap halaman menaruhnya sendiri. */
export function Page({ title, sub, back, actions, side, children }: { title: string; sub?: string; back?: string; actions?: ReactNode; side?: ReactNode; children: ReactNode }) {
  const n = useAlerts().length;
  useEffect(() => { document.title = `${title} | Kashari`; }, [title]);
  const bell = <Link to="/notifikasi" aria-label={n ? `Notifikasi, ${n} perlu diperhatikan` : 'Notifikasi'} className="relative grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[14px] bg-soft text-ink"><Icon name="bell" size={20} />{n > 0 && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-down" />}</Link>;
  return (
    <>
      <header className="mb-4 flex items-center gap-2 lg:mb-5 lg:gap-3">
        {back && <Link to={back} aria-label="Kembali" className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center text-ink lg:hidden"><Icon name="back" /></Link>}
        <div className="min-w-0 flex-1"><h1 className="text-[22px] leading-7 [overflow-wrap:anywhere] lg:text-[26px] lg:leading-[34px]">{title}</h1>{sub && <div className="text-[13px] text-muted lg:text-[15px]">{sub}</div>}</div>
        {side}<div className="hidden flex-wrap justify-end gap-3 lg:flex [&>*]:min-h-[46px] [&>*]:text-[15px]">{actions}</div><div className={back ? 'hidden lg:block' : ''}>{bell}</div>
      </header>
      <div className="flex flex-col gap-3 lg:gap-5">{children}</div>
    </>
  );
}
/** Tiga angka: satu kartu ringkas di ponsel, tiga kartu di desktop. */
export type StatItem = { label: string; value: string; tone?: 'up' | 'down'; sub?: string };
export const Trio = ({ main, a, b }: { main: StatItem; a: StatItem; b: StatItem }) => <>
  <section className="card sm:hidden"><div className="text-sm text-muted">{main.label}</div><div className={`text-[26px] font-bold leading-9 ${main.tone === 'up' ? 'text-up' : main.tone === 'down' ? 'text-down' : ''}`}>{main.value}</div><div className="mt-1 flex flex-wrap gap-x-5 text-sm">{[a, b].map((x) => <span key={x.label}>{x.label} {x.value}</span>)}</div>{main.sub && <div className="muted mt-1">{main.sub}</div>}</section>
  <div className="hidden gap-3 sm:grid sm:grid-cols-3 lg:gap-5">{[a, b, main].map((x) => <Stat key={x.label} {...x} />)}</div>
</>;
export const Mobile = ({ children }: { children: ReactNode }) => <div className="grid auto-cols-fr grid-flow-col gap-2.5 lg:hidden [&>*]:px-2">{children}</div>;
export const Grid = ({ cols = 2, children }: { cols?: 2 | 3; children: ReactNode }) => <div className={`grid gap-3 lg:gap-5 ${cols === 3 ? 'sm:grid-cols-3' : 'lg:grid-cols-2'} items-start`}>{children}</div>;

/** Tombol yang mengunci diri selama proses berjalan. */
export function Do({ run, className = 'btn', children, confirm: ask }: { run: () => Promise<unknown>; className?: string; children: ReactNode; confirm?: string }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} className={className} onClick={async () => { if (ask && !window.confirm(ask)) return; setBusy(true); try { await run(); } finally { setBusy(false); } }}>{busy ? 'Memproses…' : children}</button>;
}
