import { createClient } from 'npm:@supabase/supabase-js@2';
import { same, send } from '../_shared/bot.ts';
import { monthOf, todayIn } from '../_shared/kalender.ts';
import { kirimEmail, type Kiriman } from '../_shared/email.ts';
import { newKeys, push, type Keys, type Sub } from '../_shared/push.ts';

const URL_APP = 'https://kashari.web.id';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const token = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: cors });
type Row = Sub & { user_id: string };

async function secrets() {
  const { data, error } = await db.from('_rahasia').select('nama,isi'); if (error) throw error;
  return Object.fromEntries(data.map((r: { nama: string; isi: string }) => [r.nama, r.isi])) as Record<string, string | undefined>;
}
/** Kunci pengirim dibuat sekali, saat fungsi ini pertama kali berjalan. */
async function keysOf(s: Record<string, string | undefined>): Promise<Keys> {
  if (!s.vapid) {
    const k = await newKeys();
    await db.from('_rahasia').upsert({ nama: 'vapid', isi: JSON.stringify(k) }, { onConflict: 'nama', ignoreDuplicates: true });
    s.vapid = (await secrets()).vapid;
  }
  const k = JSON.parse(s.vapid!) as Keys;
  if (s.vapid_publik !== k.publicKey) await db.from('_rahasia').upsert({ nama: 'vapid_publik', isi: k.publicKey });
  return k;
}
/** Begitu token bot diisi di Secrets, bot disambungkan dan username-nya diisi otomatis. */
async function setupBot(s: Record<string, string | undefined>) {
  if (!token || !s.webhook) return;
  const mark = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token + s.webhook)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (s.bot_terpasang === mark) return;
  const call = async (m: string, body: unknown = {}) => (await fetch(`https://api.telegram.org/bot${token}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  const me = await call('getMe'); if (!me.ok) { console.error('bot', me.description); return; }
  const hook = await call('setWebhook', { url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/telegram-webhook`, secret_token: s.webhook, allowed_updates: ['message'] });
  if (!hook.ok) { console.error('bot', hook.description); return; }
  const set = await db.from('app_settings').update({ bot_username: me.result.username }).eq('id', true); if (set.error) return;
  await db.from('_rahasia').upsert({ nama: 'bot_terpasang', isi: mark });
}
async function toDevices(subs: Row[], data: { title: string; body: string; url: string; tag: string }, keys: Keys) {
  let ok = 0, dead = 0;
  await Promise.all(subs.map(async (x) => { const r = await push(x, data, keys, URL_APP).catch(() => 'gagal' as const); if (r === 'ok') ok++; else if (r === 'mati') { dead++; await db.from('push_subscriptions').delete().eq('endpoint', x.endpoint); } }));
  return { ok, dead };
}

/** Email langganan. Tidak berjalan selama RESEND_API_KEY belum diisi, atau databasenya belum diperbarui. */
async function kirimSurat() {
  const kunci = Deno.env.get('RESEND_API_KEY')?.trim(); if (!kunci) return 0;
  const { data, error } = await db.rpc('_email_jatuh_tempo'); if (error) { console.error('email', error.message); return 0; }
  const dari = Deno.env.get('EMAIL_PENGIRIM')?.trim() || 'Kashari <halo@kashari.web.id>'; let n = 0;
  for (const r of data as (Kiriman & { user_id: string })[]) {
    const mark = await db.from('reminder_log').insert({ user_id: r.user_id, key: r.key }); if (mark.error) continue;
    const h = await kirimEmail(kunci, dari, { ...r, key: `${r.user_id}:${r.key}` }).catch(() => 'berhenti' as const);
    if (h === 'ok') n++;
    if (h === 'berhenti') { await db.from('reminder_log').delete().eq('user_id', r.user_id).eq('key', r.key); break; } // dicoba lagi 5 menit kemudian
    await new Promise((ok) => setTimeout(ok, 550)); // batas Resend: 2 email per detik
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { message: 'Tidak didukung' });
  try {
    const s = await secrets(), header = req.headers.get('x-cron-secret');
    if (!header) {
      // Tombol "Kirim contoh" di aplikasi: hanya ke perangkat milik pemilik token.
      const { data, error } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
      if (error || !data.user) return reply(401, { message: 'Ditolak' });
      const subs = await db.from('push_subscriptions').select('user_id,endpoint,p256dh,auth').eq('user_id', data.user.id); if (subs.error) throw subs.error;
      const r = await toDevices(subs.data as Row[], { title: 'Kashari', body: 'Notifikasi sudah aktif di perangkat ini.', url: '/produktivitas', tag: 'contoh' }, await keysOf(s));
      return reply(200, { terkirim: r.ok });
    }
    if (!(await same(header, s.cron)) && !(await same(header, Deno.env.get('CRON_SECRET')))) return reply(401, { message: 'Ditolak' });
    const keys = await keysOf(s); await setupBot(s).catch((e) => console.error('bot', e instanceof Error ? e.name : 'galat'));
    const h = monthOf(todayIn('Asia/Jakarta'), 'hijri');
    const carry = await db.rpc('_carry_all', { p_hijri_month: h.month, p_hijri_year: h.year }); if (carry.error) console.error('budget', carry.error.message);
    const { data, error } = await db.rpc('_due_reminders', { p_hijri_month: h.month, p_hijri_year: h.year, p_hijri_start: h.start }); if (error) throw error;
    const rows = data as { user_id: string; chat_id: string | null; key: string; title: string; message: string; url: string }[], devices = new Map<string, Row[]>();
    const ids = [...new Set(rows.map((r) => r.user_id))];
    for (let i = 0; i < ids.length; i += 100) {
      const q = await db.from('push_subscriptions').select('user_id,endpoint,p256dh,auth').in('user_id', ids.slice(i, i + 100)); if (q.error) throw q.error;
      for (const x of q.data as Row[]) devices.set(x.user_id, [...(devices.get(x.user_id) ?? []), x]);
    }
    let sent = 0;
    for (const r of rows) {
      const chat = token ? r.chat_id : null, subs = devices.get(r.user_id) ?? []; if (!chat && !subs.length) continue;
      // Ditandai lebih dulu, supaya dua jadwal yang bertabrakan tidak mengirim dua kali.
      const mark = await db.from('reminder_log').insert({ user_id: r.user_id, key: r.key }); if (mark.error) continue;
      const p = await toDevices(subs, { title: r.title, body: r.message, url: r.url, tag: r.key }, keys);
      const t = chat ? await send(token!, chat, r.message.slice(0, 4000)).catch(() => null) : null;
      if (t?.status === 403) await db.from('telegram_links').update({ reminders: false }).eq('user_id', r.user_id); // pengguna memblokir bot
      if (t?.ok || p.ok) sent++;
      else if (t?.status !== 403 && !(!chat && p.dead === subs.length)) await db.from('reminder_log').delete().eq('user_id', r.user_id).eq('key', r.key); // dicoba lagi 5 menit kemudian
      await new Promise((ok) => setTimeout(ok, 40)); // batas Telegram: 30 pesan per detik
    }
    await db.from('reminder_log').delete().lt('sent_at', new Date(Date.now() - 60 * 864e5).toISOString());
    const surat = await kirimSurat().catch((e) => { console.error('email', (e as Error)?.message); return 0; });
    return reply(200, { terkirim: sent, email: surat });
  } catch (e) { console.error('pengingat', (e as Error)?.message ?? 'galat'); return reply(500, { message: 'Gagal' }); }
});
