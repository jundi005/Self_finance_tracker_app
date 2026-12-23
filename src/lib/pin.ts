// PIN hanya pengunci layar di perangkat ini. Yang disimpan adalah hasil hash, bukan PIN-nya.
interface Stored { salt: string; hash: string; fails: number; until: number; credential?: string }
const keyOf = (uid: string) => `sft_pin_${uid}`;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

const read = (uid: string): Stored | null => { try { return JSON.parse(localStorage.getItem(keyOf(uid)) ?? 'null'); } catch { return null; } };
const write = (uid: string, v: Stored) => localStorage.setItem(keyOf(uid), JSON.stringify(v));
async function derive(pin: string, salt: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: 210000 }, k, 256));
}
export const hasPin = (uid: string) => !!read(uid);
export const removePin = (uid: string) => localStorage.removeItem(keyOf(uid));
export async function setPin(uid: string, pin: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  write(uid, { salt, hash: await derive(pin, salt), fails: 0, until: 0 });
}
/** Lima kali salah mengunci selama 1 menit, lalu makin lama. */
export async function checkPin(uid: string, pin: string): Promise<{ ok: boolean; wait: number }> {
  const s = read(uid);
  if (!s) return { ok: true, wait: 0 };
  if (s.until > Date.now()) return { ok: false, wait: Math.ceil((s.until - Date.now()) / 1000) };
  if ((await derive(pin, s.salt)) === s.hash) { write(uid, { ...s, fails: 0, until: 0 }); return { ok: true, wait: 0 }; }
  const fails = s.fails + 1, wait = fails >= 5 ? 60 * 2 ** Math.min(fails - 5, 6) : 0;
  write(uid, { ...s, fails, until: wait ? Date.now() + wait * 1000 : 0 });
  return { ok: false, wait };
}

const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const hasBiometric = (uid: string) => !!read(uid)?.credential;
export async function biometricAvailable() {
  try { return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
export async function enableBiometric(uid: string, name: string) {
  const s = read(uid); if (!s) return;
  const c = (await navigator.credentials.create({ publicKey: {
    challenge: rand(32), rp: { name: 'Self Finance Tracker' }, user: { id: rand(16), name, displayName: name },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } })) as PublicKeyCredential | null;
  if (c) write(uid, { ...s, credential: hex(c.rawId) });
}
export function disableBiometric(uid: string) { const s = read(uid); if (s) { delete s.credential; write(uid, s); } }
export async function checkBiometric(uid: string) {
  const s = read(uid); if (!s?.credential) return false;
  try { return !!(await navigator.credentials.get({ publicKey: { challenge: rand(32), allowCredentials: [{ id: bytes(s.credential), type: 'public-key' }], userVerification: 'required', timeout: 60000 } })); } catch { return false; }
}
/** Dipanggil saat keluar, supaya akun lain di perangkat ini tidak mewarisi apa pun. */
export function clearDevice() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('sft_') || ['app_pin', 'biometric_credential_id', 'telegram_bot_token', 'telegram_chat_id', 'date_preference', 'local_notifications'].includes(k)) localStorage.removeItem(k);
}
