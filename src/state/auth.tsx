import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase.ts';
import { clearDevice } from '../lib/pin.ts';
import { forgetPush } from '../lib/push.ts';
import { paketDari } from '../lib/paket.ts';
import type { AppSettings, Paket, Peran, Profile, Settings } from '../types.ts';

const DEFAULTS: Settings = { calendar: 'gregorian', timezone: 'Asia/Jakarta', remind_budget: true, remind_routine: true, remind_debt: true, weekly_summary: false, onboarded: true };
export const FALLBACK_APP: AppSettings = { monthly_price: 25000, yearly_price: 220000, promo_monthly: 17500, promo_yearly: 150000, promo_until: '2027-01-15', trial_days: 30, whatsapp: '082134342089', bot_username: '' };

const KOLOM = 'id,email,full_name,avatar_url,role,status,trial_ends_at,premium_ends_at,created_at';

interface Auth {
  session: Session | null; ready: boolean; recovery: boolean; profile: Profile | null; settings: Settings; app: AppSettings; paket: Paket[];
  /** 'memuat' | 'gagal' berbeda dari langganan habis: gangguan jaringan tidak boleh mengunci pelanggan. */
  state: 'memuat' | 'gagal' | 'siap'; active: boolean; endsAt: string | null; reload: () => Promise<void>;
  saveSettings: (s: Partial<Settings>) => Promise<void>; signOut: () => Promise<void>; endRecovery: () => void;
}
const Ctx = createContext<Auth>(null!);
export const useAuth = () => useContext(Ctx);

/** Izin di halaman admin. Kosong berarti bukan anggota tim. */
export const peranOf = (p: Profile | null): Peran | null => (p?.role === 'admin' ? p.peran ?? 'super' : null);
const profil = async (uid: string) => { const r = await supabase.from('profiles').select(KOLOM + ',peran,nonaktif_sejak').eq('id', uid).single(); return r.error?.code === '42703' ? supabase.from('profiles').select(KOLOM).eq('id', uid).single() : r; };
const muatPaket = async (a: AppSettings) => { const { data, error } = await supabase.from('paket').select('*'); return error || !data?.length ? paketDari(a) : (data as Paket[]); };
export function isActive(p: Profile) {
  if (p.nonaktif_sejak) return false;
  if (p.role === 'admin') return true;
  if (p.status === 'premium') return !p.premium_ends_at || new Date(p.premium_ends_at) > new Date();
  return !!p.trial_ends_at && new Date(p.trial_ends_at) > new Date();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [app, setApp] = useState(FALLBACK_APP);
  const [paket, setPaket] = useState(() => paketDari(FALLBACK_APP));
  const [state, setState] = useState<Auth['state']>('memuat');
  const uid = session?.user.id;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); }, () => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((event, s) => { setSession(s); if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    if (!uid) return;
    try {
      const [p, s, a] = await Promise.all([
        // Server yang belum diperbarui belum mengenal peran dan akun nonaktif.
        profil(uid),
        supabase.from('user_settings').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('app_settings').select('*').single(),
      ]);
      if (p.error || s.error || a.error) throw p.error ?? s.error ?? a.error;
      setPaket(a.data.versi ? await muatPaket(a.data) : paketDari(a.data)); setProfile(p.data as unknown as Profile); setSettings(s.data ?? DEFAULTS); setApp(a.data); setState('siap');
      if (a.data.versi) void supabase.rpc('catat_buka').then(undefined, () => {});
    } catch { setState((old) => (old === 'siap' ? old : 'gagal')); }
  }, [uid]);
  useEffect(() => { setProfile(null); setSettings(DEFAULTS); setState('memuat'); void load(); }, [load]);
  // Masa aktif diperiksa lagi saat aplikasi dibuka kembali: admin bisa saja baru mengaktifkan paketnya.
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') void load(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [load]);
  // Harga dan nomor kontak untuk landing page, sebelum masuk.
  useEffect(() => {
    if (!ready || uid) return;
    const umum = 'monthly_price,yearly_price,trial_days,whatsapp,bot_username';
    // Server yang belum diperbarui belum mengenal harga promo.
    supabase.from('app_settings').select(umum + ',promo_monthly,promo_yearly,promo_until').single().then(async (r) => { const { data } = r.error ? await supabase.from('app_settings').select(umum).single() : r; if (data) { const a = data as unknown as AppSettings; setPaket(await muatPaket(a)); setApp(a); } }).then(undefined, () => {});
  }, [ready, uid]);

  const value = useMemo<Auth>(() => ({
    session, ready, recovery, profile, settings, app, paket, state, reload: load,
    active: !!profile && isActive(profile),
    endsAt: !profile ? null : profile.status === 'premium' ? profile.premium_ends_at : profile.trial_ends_at,
    endRecovery: () => setRecovery(false),
    saveSettings: async (patch) => {
      const old = settings; setSettings({ ...old, ...patch });
      const { error } = await supabase.from('user_settings').upsert({ user_id: uid, ...old, ...patch });
      if (error) { setSettings(old); throw error; }
    },
    signOut: async () => { await forgetPush(); clearDevice(); await supabase.auth.signOut({ scope: 'local' }); setProfile(null); },
  }), [session, ready, recovery, profile, settings, app, paket, state, load, uid]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
