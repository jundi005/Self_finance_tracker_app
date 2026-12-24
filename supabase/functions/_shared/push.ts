// Notifikasi HP (Web Push): isi pesan dienkripsi untuk satu perangkat (RFC 8291), pengirim dibuktikan dengan kunci VAPID (RFC 8292).
export interface Sub { endpoint: string; p256dh: string; auth: string }
export interface Keys { publicKey: string; privateJwk: JsonWebKey }
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const enc = (s: string) => new TextEncoder().encode(s);
export const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

export async function newKeys(): Promise<Keys> {
  const k = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { publicKey: b64(await crypto.subtle.exportKey('raw', k.publicKey)), privateJwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}
async function hkdf(salt: Uint8Array, key: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, k, len * 8));
}
export async function encrypt(sub: Sub, text: string, salt = crypto.getRandomValues(new Uint8Array(16)), pair?: CryptoKeyPair) {
  const me = pair ?? ((await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey)), theirs = unb64(sub.p256dh);
  const their = await crypto.subtle.importKey('raw', theirs, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: their }, me.privateKey, 256));
  const ikm = await hkdf(unb64(sub.auth), shared, join(enc('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, enc('Content-Encoding: nonce\0'), 12) }, key, join(enc(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
export async function vapid(endpoint: string, keys: Keys, subject: string, now = Date.now()) {
  const head = b64(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), claim = b64(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const { kty, crv, x, y, d } = keys.privateJwk, k = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc(`${head}.${claim}`));
  return `vapid t=${head}.${claim}.${b64(sig)}, k=${keys.publicKey}`;
}
const HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
/** 'mati' berarti perangkat itu sudah tidak terdaftar lagi dan boleh dihapus. */
export async function push(sub: Sub, data: { title: string; body: string; url: string; tag: string }, keys: Keys, subject: string): Promise<'ok' | 'mati' | 'gagal'> {
  const u = new URL(sub.endpoint); if (u.protocol !== 'https:' || !HOST.test(u.hostname)) return 'mati';
  const body = await encrypt(sub, JSON.stringify({ ...data, title: data.title.slice(0, 120), body: data.body.slice(0, 700) }));
  const r = await fetch(sub.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: '14400', Urgency: 'high', Authorization: await vapid(sub.endpoint, keys, subject) }, body: body as BodyInit }).catch(() => null);
  await r?.body?.cancel();
  return !r ? 'gagal' : r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'mati' : 'gagal';
}
