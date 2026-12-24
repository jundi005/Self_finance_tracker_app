import { rpc, supabase } from './supabase.ts';

/** Notifikasi yang tetap masuk walau aplikasi ditutup. Tanda 'sft_push' menyimpan akun yang menyalakannya di perangkat ini. */
export type PushState = 'memuat' | 'tidak-bisa' | 'iphone' | 'ditolak' | 'belum-siap' | 'mati' | 'nyala';
const FLAG = 'sft_push';
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const current = async () => (supported() ? ((await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null) : null);
export const pushOn = () => !!localStorage.getItem(FLAG);
const publicKey = () => rpc<string | null>('push_public_key').catch(() => null);

export async function pushState(uid: string): Promise<PushState> {
  if (!supported()) return iphone() ? 'iphone' : 'tidak-bisa';
  if (Notification.permission === 'denied') return 'ditolak';
  if (localStorage.getItem(FLAG) === uid && Notification.permission === 'granted' && (await current())) return 'nyala';
  return (await publicKey()) ? 'mati' : 'belum-siap';
}
async function register(uid: string, key: string) {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, no) => setTimeout(() => no(new Error('pekerja')), 10000))]);
  let sub = await reg.pushManager.getSubscription();
  const used = sub?.options.applicationServerKey;
  if (sub && used && String(new Uint8Array(used)) !== String(bytes(key))) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const j = sub.toJSON();
  await rpc('save_push', { p_endpoint: sub.endpoint, p_key: j.keys!.p256dh, p_auth: j.keys!.auth });
  localStorage.setItem(FLAG, uid);
}
export async function enablePush(uid: string): Promise<'nyala' | 'ditolak' | 'belum-siap'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'ditolak';
  const key = await publicKey(); if (!key) return 'belum-siap';
  await register(uid, key); return 'nyala';
}
export async function disablePush() {
  localStorage.removeItem(FLAG);
  const sub = await current(); if (!sub) return;
  await rpc('delete_push', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe();
}
/** Widget yang dihubungkan dari perangkat ini ikut diputus saat keluar. */
const widgets = () => (localStorage.getItem('sft_widget') ?? '').split(',').filter(Boolean);
export const rememberWidget = (id: string) => localStorage.setItem('sft_widget', [...widgets(), id].slice(-20).join(','));
const forgetWidget = async () => { const ids = widgets(); if (ids.length) await supabase.from('widget_devices').delete().in('id', ids); };
/** Setelah kata sandi diganti: notifikasi dan widget di perangkat lain ikut berhenti. */
export const lepasPerangkatLain = async () => rpc('lepas_perangkat_lain', { p_endpoint: (await current().catch(() => null))?.endpoint ?? null, p_widget: widgets() }).catch(() => {});
/** Saat keluar: perangkat ini berhenti menerima notifikasi dan isi widget akun tersebut. Tidak boleh menahan proses keluar. */
export const forgetPush = () => Promise.race([Promise.allSettled([disablePush(), forgetWidget()]).then(() => {}), new Promise<void>((ok) => setTimeout(ok, 3000))]);
/** Saat aplikasi dibuka: perbarui pendaftaran yang berubah, atau lepaskan bila yang masuk akun lain. */
export async function syncPush(uid: string) {
  const owner = localStorage.getItem(FLAG);
  if (!owner) return;
  if (owner !== uid) { await disablePush(); return; }
  if (!supported() || Notification.permission !== 'granted') return;
  const key = await publicKey(); if (key) await register(uid, key);
}
