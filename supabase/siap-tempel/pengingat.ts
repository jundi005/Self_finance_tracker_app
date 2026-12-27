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
var kunci = globalThis.Deno?.env.get("TELEGRAM_BOT_TOKEN") ?? "sft-telegram";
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

// supabase/functions/_shared/email.ts
var SITUS = "https://kashari.web.id";
var F2 = "font-family:Arial,Helvetica,sans-serif";
var aman = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function isiSurat({ jenis, isi, nama }) {
  const salam = `Assalamu’alaikum${nama ? `, ${aman(nama)}` : ""}. `, x = (k) => aman(isi[k]);
  if (jenis === "selamat") return { subjek: "Akun Kashari Anda sudah siap", judul: "Akun Anda sudah siap", paragraf: [`${salam}Mulai dari tiga hal ini, sekitar 5 menit:`, "<strong>1.</strong> Isi saldo tunai, bank, dan e-wallet.<br><strong>2.</strong> Atur budget bulan ini.<br><strong>3.</strong> Catat satu pengeluaran hari ini."], kotak: [["Masa gratis sampai", x("sampai")]], tombol: "Buka Kashari", url: "/beranda", kaki: `Panduan bergambar: <a href="${SITUS}/panduan" style="color:#6d28d9">kashari.web.id/panduan</a>` };
  if (jenis === "masa") {
    const apa = isi.gratis ? "Masa gratis" : "Masa aktif", a = apa.toLowerCase();
    return { subjek: `${apa} Kashari berakhir 3 hari lagi`, judul: `${apa} berakhir 3 hari lagi`, paragraf: [`${salam}${apa} Anda berakhir pada ${x("sampai")}.`, `Pilih paket supaya tetap bisa mencatat. Kalau ${a} tidak dilanjutkan, tidak ada tagihan, dan data lama tetap bisa dilihat serta diunduh.`], kotak: (isi.paket ?? []).map(([p, h]) => [aman(p), aman(h)]), tombol: "Pilih paket", url: "/langganan" };
  }
  if (jenis === "aktif") return { subjek: "Pembayaran diterima, paket Kashari Anda aktif", judul: "Paket Anda sudah aktif", paragraf: [`${salam}Terima kasih, pembayaran Anda sudah kami terima.`], kotak: [["Paket", x("paket")], ["Dibayar", x("dibayar")], ["Berlaku sampai", x("sampai")]], tombol: "Buka Kashari", url: "/beranda" };
  if (jenis === "tolak") return { subjek: "Bukti transfer Anda perlu dikirim ulang", judul: "Bukti transfer perlu dikirim ulang", paragraf: [`${salam}Bukti transfer Anda belum bisa kami terima.`, "Setelah diperbaiki, kirim lagi dari halaman Langganan. Kalau ada yang kurang jelas, tanyakan lewat WhatsApp."], kotak: [["Alasan", x("alasan")]], tombol: "Kirim ulang bukti", url: "/langganan" };
  return null;
}
var polos = (h) => h.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
function susun(k) {
  const s = isiSurat(k);
  if (!s) return null;
  const kotak = s.kotak ?? [], url = SITUS + s.url;
  const baris = kotak.map(([a, b], i) => {
    const p = `padding:${i ? 4 : 14}px 18px ${i === kotak.length - 1 ? 14 : 4}px;${F2};font-size:15px;line-height:22px`;
    return `<tr><td style="${p};color:#625c80">${a}</td><td align="right" style="${p};font-weight:bold;color:#1b1246">${b}</td></tr>`;
  }).join("");
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${s.judul}</title></head><body style="margin:0;padding:0;background:#f3f1f8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1f8"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="${SITUS}/icon-192.png" width="38" height="38" alt="" style="display:block;border:0"></td><td style="padding-left:11px;${F2};font-size:21px;font-weight:bold;color:#1b1246">Kashari</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:32px 28px"><h1 style="margin:0 0 14px;${F2};font-size:24px;line-height:32px;color:#1b1246">${s.judul}</h1>${s.paragraf.map((p) => `<p style="margin:0 0 14px;${F2};font-size:16px;line-height:25px;color:#3f3a5c">${p}</p>`).join("")}
${baris ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;background:#f3f1f8;border-radius:12px">${baris}</table>` : ""}<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px"><tr><td style="background:#6d28d9;border-radius:12px"><a href="${url}" style="display:inline-block;padding:15px 28px;${F2};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${s.tombol}</a></td></tr></table></td></tr>
<tr><td style="padding:20px 6px 0;${F2};font-size:13px;line-height:20px;color:#625c80">${s.kaki ? s.kaki + "<br><br>" : ""}Kashari tidak pernah meminta kata sandi, PIN, atau OTP bank Anda lewat email.<br>Butuh bantuan? <a href="https://wa.me/6282134342089" style="color:#6d28d9">WhatsApp 0821 3434 2089</a></td></tr></table></td></tr></table></body></html>`;
  const text = [s.judul, ...s.paragraf.map(polos), kotak.map(([a, b]) => `${polos(a)}: ${polos(b)}`).join("\n"), `${s.tombol}: ${url}`, "Butuh bantuan? WhatsApp 0821 3434 2089"].filter(Boolean).join("\n\n");
  return { subject: s.subjek, html, text };
}
async function kirimEmail(kunci2, dari, k) {
  const s = susun(k);
  if (!s) return "lewati";
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${kunci2}`, "Content-Type": "application/json", "Idempotency-Key": k.key.slice(0, 200) }, body: JSON.stringify({ from: dari, to: [k.email], ...s }) });
  if (r.ok) return "ok";
  const t = await r.text().catch(() => "");
  console.error("email", r.status, t.slice(0, 200));
  return r.status === 422 || r.status === 400 ? "lewati" : "berhenti";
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
var URL_APP = "https://kashari.web.id";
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
async function kirimSurat() {
  const kunci2 = Deno.env.get("RESEND_API_KEY")?.trim();
  if (!kunci2) return 0;
  const { data, error } = await db.rpc("_email_jatuh_tempo");
  if (error) {
    console.error("email", error.message);
    return 0;
  }
  const dari = Deno.env.get("EMAIL_PENGIRIM")?.trim() || "Kashari <halo@kashari.web.id>";
  let n = 0;
  for (const r of data) {
    const mark = await db.from("reminder_log").insert({ user_id: r.user_id, key: r.key });
    if (mark.error) continue;
    const h = await kirimEmail(kunci2, dari, { ...r, key: `${r.user_id}:${r.key}` }).catch(() => "berhenti");
    if (h === "ok") n++;
    if (h === "berhenti") {
      await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", r.key);
      break;
    }
    await new Promise((ok) => setTimeout(ok, 550));
  }
  return n;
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
      const t = chat ? await send(token, chat, r.message.slice(0, 4e3)).catch(() => null) : null;
      if (t?.status === 403) await db.from("telegram_links").update({ reminders: false }).eq("user_id", r.user_id);
      if (t?.ok || p.ok) sent++;
      else if (t?.status !== 403 && !(!chat && p.dead === subs.length)) await db.from("reminder_log").delete().eq("user_id", r.user_id).eq("key", r.key);
      await new Promise((ok) => setTimeout(ok, 40));
    }
    await db.from("reminder_log").delete().lt("sent_at", new Date(Date.now() - 60 * 864e5).toISOString());
    const surat = await kirimSurat().catch((e) => {
      console.error("email", e?.message);
      return 0;
    });
    return reply(200, { terkirim: sent, email: surat });
  } catch (e) {
    console.error("pengingat", e?.message ?? "galat");
    return reply(500, { message: "Gagal" });
  }
});
