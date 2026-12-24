// supabase/functions/telegram-webhook/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// supabase/functions/_shared/parse.ts
var shift = (d, n) => {
  const t = /* @__PURE__ */ new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
var UNIT = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, miliar: 1e9, milyar: 1e9 };
var NUM = /(^|[^\p{L}\d.,])(rp\.?\s*)?(\d[\d.,]*)\s*(ribu|rb|k|juta|jt|miliar|milyar)?(?![\p{L}\d])/giu;
function amounts(text) {
  const out = [];
  for (const m of text.matchAll(NUM)) {
    const num = m[3].replace(/[.,]+$/, ""), unit = m[4]?.toLowerCase(), raw = m[0].slice(m[1].length), index = m.index + m[1].length;
    const grouped = /^\d{1,3}([.,]\d{3})+$/.test(num), plain = /^\d+$/.test(num);
    let value = NaN;
    if (unit) {
      if (plain) value = Number(num) * UNIT[unit];
      else if (grouped && UNIT[unit] === 1e3) value = Number(num.replace(/[.,]/g, "")) * 1e3;
      else if (/^\d+[.,]\d{1,3}$/.test(num)) value = Math.round(Number(num.replace(",", ".")) * UNIT[unit]);
    } else if (grouped) value = Number(num.replace(/[.,]/g, ""));
    else if (plain) value = Number(num);
    out.push({ value, clear: Number.isFinite(value) && (!!unit || !!m[2] || grouped), raw, index });
  }
  return out;
}
var DAY = ["ahad", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];
function dueOf(text, today) {
  const m = text.match(/\s*[,(]?\s*\b(hari ini|besok|lusa|(?:hari\s+)?(?:ahad|minggu|senin|selasa|rabu|kamis|jum'?at|sabtu)|(?:tanggal|tgl)\s+(\d{1,2}))\)?\s*[.!]?$/i);
  if (!m) return { text: text.trim(), due: null };
  const w = m[1].toLowerCase().replace(/^hari\s+(?!ini)/, "").replace("jum'at", "jumat").replace("minggu", "ahad");
  let due = null;
  if (w === "hari ini") due = today;
  else if (w === "besok") due = shift(today, 1);
  else if (w === "lusa") due = shift(today, 2);
  else if (m[2]) {
    const n = Number(m[2]);
    for (let i = 0; i < 62 && !due; i++) {
      const d = shift(today, i);
      if (Number(d.slice(8)) === n) due = d;
    }
  } else {
    const n = DAY.indexOf(w), now = (/* @__PURE__ */ new Date(today + "T12:00:00Z")).getUTCDay();
    due = shift(today, (n - now + 7) % 7 || 7);
  }
  const rest = text.slice(0, m.index).trim();
  return due && rest ? { text: rest, due } : { text: text.trim(), due: null };
}
function parse(input, today) {
  const text = input.replace(/\s+/g, " ").trim(), low = text.toLowerCase();
  let m = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]+))?$/i);
  if (m) return m[1] ? { kind: "mulai", code: m[1] } : { kind: "bantuan" };
  if (/^\/?(saldo|cek saldo)(@\w+)?[?.!]*$/.test(low)) return { kind: "saldo" };
  if (/^\/?(batal|batalkan)(@\w+)?[.!]*$/.test(low)) return { kind: "batal" };
  if (/^\/?(bantuan|help|menu)(@\w+)?[?.!]*$/.test(low) || low.startsWith("/")) return { kind: "bantuan" };
  m = text.match(/^(?:todo|tugas)\s*:\s*(.*)$/i);
  if (m) return m[1] ? { kind: "todo", ...dueOf(m[1], today) } : { kind: "tanya", reason: "Tugasnya apa? Contoh: todo: kirim proposal besok" };
  m = text.match(/^(?:ide|catatan)\s*:\s*(.*)$/i);
  if (m) return m[1] ? { kind: "ide", text: m[1] } : { kind: "tanya", reason: "Idenya apa? Contoh: ide: konten reels" };
  const hits = amounts(text), clear = hits.filter((h) => h.clear), big = hits.filter((h) => !h.clear && h.value >= 1e3), angka = (h) => h.raw.trim();
  const pick = clear.length === 1 ? clear[0] : !clear.length && big.length === 1 ? big[0] : null;
  const ragu = pick && (!pick.clear && (/^0|^\d{9,}/.test(angka(pick)) || pick.value < 1e4 && pick.value % 50 !== 0) || hits.some((h) => !h.clear && h.value >= 100 && h.index > pick.index && !text.slice(pick.index + pick.raw.length, h.index).trim()));
  if (!pick || ragu || pick.value <= 0 || pick.value > 1e12) {
    if (!hits.length) return { kind: "tanya", reason: 'Saya belum paham. Kirim nominalnya juga, contoh: makan siang 25rb. Ketik "bantuan" untuk contoh lain.' };
    if (clear.length > 1 || big.length > 1) return { kind: "tanya", reason: "Ada lebih dari satu nominal. Kirim satu per satu, contoh: makan siang 25rb" };
    return { kind: "tanya", reason: `Nominalnya belum jelas, belum saya catat. Maksudnya berapa? Contoh: ${ragu ? "25" : hits[0].raw.replace(/\D.*$/, "") || "25"}rb atau 25.000` };
  }
  let note = (text.slice(0, pick.index) + " " + text.slice(pick.index + pick.raw.length)).replace(/\s+/g, " ").trim(), type = "expense", date = today;
  const lead = note.match(/^(\+|(?:masuk(?!\s+(?:angin|tol|parkir))|pemasukan|terima(?!\s+kasih)|dapat)\b)\s*/i), out = note.match(/^(-|(?:keluar|pengeluaran)\b)\s*/i);
  if (lead) {
    type = "income";
    note = note.slice(lead[0].length);
  } else if (out) note = note.slice(out[0].length);
  else if (/^gaji(an)?\b(?!\s+(karyawan|pegawai|tukang|art|pembantu|sopir|guru))/i.test(note)) type = "income";
  if (/\bkemarin\b/i.test(note)) {
    date = shift(today, -1);
    note = note.replace(/\s*\bkemarin\b/i, "");
  }
  note = note.replace(/^[\s,:-]+|[\s,:-]+$/g, "").replace(/\s+/g, " ");
  return { kind: "transaksi", type, amount: pick.value, note: note ? note[0].toUpperCase() + note.slice(1) : "", date };
}
var esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var mentions = (text, name) => new RegExp(`(^|[^\\p{L}\\d])${esc(name.toLowerCase())}($|[^\\p{L}\\d])`, "u").test(text.toLowerCase());
var HINTS = [
  ["Transport", /\b(bensin|pertalite|pertamax|solar|gojek|grab|ojek|ojol|parkir|angkot|tol|bus|bis|kereta|tiket|bengkel|servis)\b/i],
  ["Sedekah", /\b(sedekah|infaq|infak|zakat|wakaf|donasi|shodaqoh|sodaqoh)\b/i],
  ["Jajan", /\b(makan|minum|jajan|kopi|sarapan|snack|cemilan|camilan|es|bakso|mie|seblak|gorengan|roti|susu|teh)\b/i],
  ["Kebutuhan", /\b(belanja|beras|sabun|sampo|galon|gas|listrik|air|pulsa|kuota|token|laundry|obat|sayur|minyak|kos|kontrakan|spp)\b/i]
];
function categoryOf(note, type, names) {
  if (type === "income") return /\bgaji\b/i.test(note) ? "Gaji" : /\bhadiah\b/i.test(note) ? "Hadiah" : "Lainnya";
  const named = [...names].sort((a, b) => b.length - a.length).find((n) => mentions(note, n));
  if (named) return named;
  for (const [n, re] of HINTS) {
    const own = names.find((x) => x.toLowerCase() === n.toLowerCase());
    if (own && re.test(note)) return own;
  }
  return names.find((x) => /^lain/i.test(x)) ?? "Lain-lain";
}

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
var rp = (n) => (n < 0 ? "-" : "") + "Rp" + String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+$)/g, ".");
var HELP = "Contoh pesan:\nmakan siang 25rb\nmasuk 500rb jualan\nbensin 20rb pakai Bank\ntodo: kirim proposal besok\nide: konten reels\nsaldo\nbatal (membatalkan catatan terakhir dari chat)";
var EXPIRED = "Masa aktif akun Anda sudah habis. Buka aplikasi, menu Langganan, untuk memilih paket.";
var DOWN = "Belum tersimpan karena ada gangguan. Coba kirim lagi sebentar lagi.";
var kunci = globalThis.Deno?.env.get("TELEGRAM_BOT_TOKEN") ?? "sft-telegram";
async function idOf(user, update) {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${kunci}:${user}:${update}`)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
async function answer(db2, u, now = /* @__PURE__ */ new Date()) {
  const msg = u.message;
  if (!msg || msg.chat.type !== "private") return null;
  if (!msg.text) return "Kirim dalam bentuk teks ya.\n\n" + HELP;
  if (msg.text.length > 500) return "Pesannya terlalu panjang. Kirim satu catatan per pesan.";
  const chat = String(msg.chat.id), first = parse(msg.text, todayIn("Asia/Jakarta", now));
  if (first.kind === "mulai") {
    const { data, error: error2 } = await db2.rpc("_telegram_link", { p_code: first.code, p_chat: chat, p_name: (msg.from?.first_name ?? msg.from?.username ?? "").slice(0, 60) });
    if (error2) return /CHAT_TERPAKAI/.test(error2.message) ? "Telegram ini sudah terhubung ke akun Kashari lain. Putuskan dulu dari aplikasi, menu Telegram." : DOWN;
    return data ? "Telegram terhubung. Sekarang Anda bisa mencatat dari sini.\n\n" + HELP : "Tautan sudah tidak berlaku. Buka aplikasi, menu Telegram, lalu tekan Hubungkan Telegram lagi.";
  }
  const link = await db2.from("telegram_links").select("user_id,last_transaction_id").eq("chat_id", chat).maybeSingle();
  if (link.error) return DOWN;
  if (!link.data) return "Akun Anda belum terhubung. Buka aplikasi, menu Telegram, lalu tekan Hubungkan Telegram.";
  const user = link.data.user_id;
  const [set, access] = await Promise.all([db2.from("user_settings").select("timezone,calendar").eq("user_id", user).maybeSingle(), db2.rpc("_has_access", { p_user: user })]);
  if (set.error || access.error) return DOWN;
  const calendar = set.data?.calendar ?? "gregorian", today = todayIn(set.data?.timezone ?? "Asia/Jakarta", now), p = parse(msg.text, today), period = monthOf(today, calendar);
  if (p.kind === "bantuan" || p.kind === "mulai") return HELP;
  if (p.kind === "tanya") return p.reason;
  const budgets = async (category2) => {
    const [b2, c2] = await Promise.all([db2.from("monthly_budgets").select("category_id,amount").eq("user_id", user).gt("amount", 0).eq("month", period.month).eq("year", period.year).eq("calendar_type", calendar), db2.from("finance_categories").select("id,name").eq("user_id", user)]);
    const rows = (b2.data ?? []).map((x) => ({ name: c2.data?.find((y) => y.id === x.category_id)?.name, amount: Number(x.amount) })).filter((x) => x.name && (!category2 || x.name === category2));
    if (!rows.length) return null;
    let used = 0;
    for (let from = 0; ; from += 1e3) {
      const { data, error: error2 } = await db2.from("finance_records").select("amount").eq("user_id", user).eq("type", "expense").in("category", rows.map((x) => x.name)).gte("date", period.start).lte("date", today).order("id").range(from, from + 999);
      if (error2) return null;
      for (const r of data) used += Number(r.amount);
      if (data.length < 1e3) break;
    }
    return rows.reduce((n, x) => n + x.amount, 0) - used;
  };
  const left = (n, name = "") => n === null ? "" : n < 0 ? ` Budget ${name}lewat ${rp(-n)}.` : ` Sisa budget ${name}${rp(n)}.`;
  if (p.kind === "saldo") {
    const w2 = await db2.from("wallet_accounts").select("name,balance,is_archived").eq("user_id", user).order("created_at");
    if (w2.error) return DOWN;
    const open2 = w2.data.filter((x) => !x.is_archived);
    if (!open2.length) return "Belum ada rekening. Buat dulu di aplikasi.";
    return `Total saldo ${rp(open2.reduce((n, x) => n + Number(x.balance), 0))}.${left(await budgets())}

${open2.map((x) => `${x.name}: ${rp(Number(x.balance))}`).join("\n")}`;
  }
  if (!access.data) return EXPIRED;
  const id = await idOf(user, u.update_id);
  if (p.kind === "todo" || p.kind === "ide") {
    const row = p.kind === "todo" ? { id, user_id: user, text: p.text.slice(0, 200), due_date: p.due } : { id, user_id: user, title: p.text.slice(0, 200) };
    const { error: error2 } = await db2.from(p.kind === "todo" ? "todos" : "ideas").upsert(row, { onConflict: "id", ignoreDuplicates: true });
    if (error2) return DOWN;
    if (p.kind === "ide") return `Ide tersimpan: ${p.text}.`;
    const n = p.due ? Math.round((Date.parse(p.due) - Date.parse(today)) / 864e5) : 0;
    return `Tugas tersimpan: ${p.text}${p.due ? `, tenggat ${n === 0 ? "hari ini" : n === 1 ? "besok" : p.due.split("-").reverse().map(Number).join("/")}` : ""}.`;
  }
  if (p.kind === "batal") {
    if (!link.data.last_transaction_id) return "Tidak ada catatan dari chat yang bisa dibatalkan.";
    const { error: error2 } = await db2.rpc("_delete_transaction", { p_user: user, p_id: link.data.last_transaction_id });
    if (error2 && !/tidak ditemukan/.test(error2.message)) return DOWN;
    await db2.from("telegram_links").update({ last_transaction_id: null }).eq("user_id", user);
    return error2 ? "Catatan terakhir sudah tidak ada." : "Catatan terakhir dibatalkan. Saldo dikembalikan.";
  }
  const [w, c, b] = await Promise.all([db2.from("wallet_accounts").select("id,name,kind,is_archived").eq("user_id", user).order("created_at"), db2.from("finance_categories").select("name").eq("user_id", user), db2.from("business_names").select("name").eq("user_id", user)]);
  if (w.error || c.error || b.error) return DOWN;
  const open = w.data.filter((x) => !x.is_archived);
  if (!open.length) return "Belum ada rekening. Buat dulu di aplikasi, lalu kirim lagi.";
  const names = [...open].sort((x, y) => y.name.length - x.name.length), named = names.find((x) => mentions(p.note, x.name)), wallet = named ?? open.find((x) => x.kind === "cash") ?? open.find((x) => /^tunai$/i.test(x.name)) ?? open[0];
  let note = p.note;
  if (named) note = note.replace(new RegExp(`\\s*\\b(?:pakai|pake|dari|lewat|via|ke)\\s+${named.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu"), "").trim();
  const business = b.data.map((x) => x.name).sort((x, y) => y.length - x.length).find((x) => mentions(note, x)), category = business ? null : categoryOf(note, p.type, c.data.map((x) => x.name));
  const { error } = await db2.rpc("_save_transaction", { p_user: user, p_id: id, p_date: p.date, p_type: p.type, p_amount: p.amount, p_wallet: wallet.id, p_category: category, p_business: business ?? null, p_notes: note, p_edit: false });
  if (error) return /LANGGANAN_HABIS/.test(error.message) ? EXPIRED : DOWN;
  await db2.from("telegram_links").update({ last_transaction_id: id }).eq("user_id", user);
  const rest = p.type === "expense" && category ? left(await budgets(category), category + " ") : "";
  return `Tercatat sebagai ${p.type === "income" ? "pemasukan" : "pengeluaran"}${p.date === today ? "" : " kemarin"}: ${note ? note + ", " : ""}${rp(p.amount)}. ${business ? "Bisnis " + business : "Kategori " + category}, rekening ${wallet.name}.${rest}

Salah catat? Balas: batal`;
}
async function send(token, chat, text) {
  return await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) });
}
async function same(a, b) {
  if (!a || !b) return false;
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  let d = 0;
  x.forEach((v, i) => d |= v ^ y[i]);
  return d === 0;
}

// supabase/functions/telegram-webhook/index.ts
var db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
Deno.serve(async (req) => {
  const given = req.headers.get("x-telegram-bot-api-secret-token");
  if (!given) return new Response("Ditolak", { status: 401 });
  if (!await same(given, Deno.env.get("TELEGRAM_WEBHOOK_SECRET"))) {
    const { data, error } = await db.from("_rahasia").select("isi").eq("nama", "webhook").maybeSingle();
    if (error) return new Response("Gangguan", { status: 500 });
    if (!await same(given, data?.isi)) return new Response("Ditolak", { status: 401 });
  }
  try {
    const update = await req.json();
    const text = await answer(db, update);
    if (text && update.message) await send(Deno.env.get("TELEGRAM_BOT_TOKEN"), update.message.chat.id, text);
  } catch (e) {
    console.error("telegram-webhook", e instanceof Error ? e.message : "galat");
  }
  return new Response("ok");
});
