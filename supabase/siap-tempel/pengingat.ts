// pengingat: tempel seluruh isinya di Supabase > Edge Functions > pengingat > index.ts, lalu Deploy. Matikan "Verify JWT".

// supabase/functions/pengingat/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// supabase/functions/_shared/kalender.ts
var todayIn = (tz, now = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
var at = (d) => /* @__PURE__ */ new Date(d + "T12:00:00Z");
var move = (d, n) => {
  const t = at(d);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
var F = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
var parts = (d) => Object.fromEntries(F.formatToParts(at(d)).map((x) => [x.type, parseInt(x.value, 10)]));
function monthOf(day, calendar) {
  if (calendar === "hijri") {
    const h = parts(day);
    return { month: h.month, year: h.year, start: move(day, 1 - h.day) };
  }
  return { month: Number(day.slice(5, 7)), year: Number(day.slice(0, 4)), start: day.slice(0, 8) + "01" };
}

// supabase/functions/_shared/bot.ts
async function send(token2, chat, text) {
  return await fetch(`https://api.telegram.org/bot${token2}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) });
}
async function same(a, b) {
  if (!a || !b) return false;
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  let d = 0;
  x.forEach((v, i) => d |= v ^ y[i]);
  return d === 0;
}

// supabase/functions/_shared/push.ts
var EC = { name: "ECDH", namedCurve: "P-256" };
var enc = (s) => new TextEncoder().encode(s);
var b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var join = (...a) => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) {
    o.set(x, i);
    i += x.length;
  }
  return o;
};
async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { publicKey: b64(await crypto.subtle.exportKey("raw", k.publicKey)), privateJwk: await crypto.subtle.exportKey("jwk", k.privateKey) };
}
async function hkdf(salt, key, info, len) {
  const k = await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
async function encrypt(sub, text, salt = crypto.getRandomValues(new Uint8Array(16)), pair) {
  const me = pair ?? await crypto.subtle.generateKey(EC, true, ["deriveBits"]);
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey)), theirs = unb64(sub.p256dh);
  const their = await crypto.subtle.importKey("raw", theirs, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: their }, me.privateKey, 256));
  const ikm = await hkdf(unb64(sub.auth), shared, join(enc("WebPush: info\0"), theirs, mine), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: await hkdf(salt, ikm, enc("Content-Encoding: nonce\0"), 12) }, key, join(enc(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
async function vapid(endpoint, keys, subject, now = Date.now()) {
  const head = b64(enc(JSON.stringify({ typ: "JWT", alg: "ES256" }))), claim = b64(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1e3) + 12 * 3600, sub: subject })));
  const { kty, crv, x, y, d } = keys.privateJwk, k = await crypto.subtle.importKey("jwk", { kty, crv, x, y, d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc(`${head}.${claim}`));
  return `vapid t=${head}.${claim}.${b64(sig)}, k=${keys.publicKey}`;
}
var HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
async function push(sub, data, keys, subject) {
  const u = new URL(sub.endpoint);
  if (u.protocol !== "https:" || !HOST.test(u.hostname)) return "mati";
  const body = await encrypt(sub, JSON.stringify({ ...data, title: data.title.slice(0, 120), body: data.body.slice(0, 700) }));
  const r = await fetch(sub.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(1e4), headers: { "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm", TTL: "14400", Urgency: "high", Authorization: await vapid(sub.endpoint, keys, subject) }, body }).catch(() => null);
  await r?.body?.cancel();
  return !r ? "gagal" : r.ok ? "ok" : r.status === 404 || r.status === 410 ? "mati" : "gagal";
}

// supabase/functions/pengingat/index.ts
var URL_APP = "https://self-finance-tracker-two.vercel.app";
var db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
var token = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim();
var cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
var reply = (status, body) => Response.json(body, { status, headers: cors });
async function secrets() {
  const { data, error } = await db.from("_rahasia").select("nama,isi");
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.nama, r.isi]));
}
async function keysOf(s) {
  if (!s.vapid) {
    const k2 = await newKeys();
    await db.from("_rahasia").upsert({ nama: "vapid", isi: JSON.stringify(k2) }, { onConflict: "nama", ignoreDuplicates: true });
    s.vapid = (await secrets()).vapid;
  }
  const k = JSON.parse(s.vapid);
  if (s.vapid_publik !== k.publicKey) await db.from("_rahasia").upsert({ nama: "vapid_publik", isi: k.publicKey });
  return k;
}
async function setupBot(s) {
  if (!token || !s.webhook) return;
  const mark = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token + s.webhook)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (s.bot_terpasang === mark) return;
  const call = async (m, body = {}) => (await fetch(`https://api.telegram.org/bot${token}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  const me = await call("getMe");
  if (!me.ok) {
    console.error("bot", me.description);
    return;
  }
  const hook = await call("setWebhook", { url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-webhook`, secret_token: s.webhook, allowed_updates: ["message"] });
  if (!hook.ok) {
    console.error("bot", hook.description);
    return;
  }
  const set = await db.from("app_settings").update({ bot_username: me.result.username }).eq("id", true);
  if (set.error) return;
  await db.from("_rahasia").upsert({ nama: "bot_terpasang", isi: mark });
}
async function toDevices(subs, data, keys) {
  let ok = 0, dead = 0;
  await Promise.all(subs.map(async (x) => {
    const r = await push(x, data, keys, URL_APP).catch(() => "gagal");
    if (r === "ok") ok++;
    else if (r === "mati") {
      dead++;
      await db.from("push_subscriptions").delete().eq("endpoint", x.endpoint);
    }
  }));
  return { ok, dead };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { message: "Tidak didukung" });
  try {
    const s = await secrets(), header = req.headers.get("x-cron-secret");
    if (!header) {
      const { data: data2, error: error2 } = await db.auth.getUser((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
      if (error2 || !data2.user) return reply(401, { message: "Ditolak" });
      const subs = await db.from("push_subscriptions").select("user_id,endpoint,p256dh,auth").eq("user_id", data2.user.id);
      if (subs.error) throw subs.error;
      const r = await toDevices(subs.data, { title: "Kashari", body: "Notifikasi sudah aktif di perangkat ini.", url: "/produktivitas", tag: "contoh" }, await keysOf(s));
      return reply(200, { terkirim: r.ok });
    }
    if (!await same(header, s.cron) && !await same(header, Deno.env.get("CRON_SECRET"))) return reply(401, { message: "Ditolak" });
    const keys = await keysOf(s);
    await setupBot(s).catch((e) => console.error("bot", e instanceof Error ? e.name : "galat"));
    const h = monthOf(todayIn("Asia/Jakarta"), "hijri");
    const carry = await db.rpc("_carry_all", { p_hijri_month: h.month, p_hijri_year: h.year });
    if (carry.error) console.error("budget", carry.error.message);
    const { data, error } = await db.rpc("_due_reminders", { p_hijri_month: h.month, p_hijri_year: h.year, p_hijri_start: h.start });
    if (error) throw error;
    const rows = data, devices = /* @__PURE__ */ new Map();
    const ids = [...new Set(rows.map((r) => r.user_id))];
    for (let i = 0; i < ids.length; i += 100) {
      const q = await db.from("push_subscriptions").select("user_id,endpoint,p256dh,auth").in("user_id", ids.slice(i, i + 100));
      if (q.error) throw q.error;
      for (const x of q.data) devices.set(x.user_id, [...devices.get(x.user_id) ?? [], x]);
    }
    let sent = 0;
    for (const r of rows) {
      const chat = token ? r.chat_id : null, subs = devices.get(r.user_id) ?? [];
      if (!chat && !subs.length) continue;
      const mark = await db.from("reminder_log").insert({ user_id: r.user_id, key: r.key });
      if (mark.error) continue;
      const p = await toDevices(subs, { title: r.title, body: r.message, url: r.url, tag: r.key }, keys);
      const t = chat ? await send(token, chat, r.message).catch(() => null) : null;
      if (t?.status === 403) await db.from("telegram_links").update({ reminders: false }).eq("user_id", r.user_id);
      if (t?.ok || p.ok) sent++;
      else if (t?.status !== 403 && !(!chat && p.dead === subs.length)) await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", r.key);
      await new Promise((ok) => setTimeout(ok, 40));
    }
    await db.from("reminder_log").delete().lt("sent_at", new Date(Date.now() - 60 * 864e5).toISOString());
    return reply(200, { terkirim: sent });
  } catch (e) {
    console.error("pengingat", e?.message ?? "galat");
    return reply(500, { message: "Gagal" });
  }
});
