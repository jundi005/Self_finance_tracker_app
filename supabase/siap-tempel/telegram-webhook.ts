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
function uang(text) {
  const hits = amounts(text), clear = hits.filter((h) => h.clear), big = hits.filter((h) => !h.clear && h.value >= 1e3), angka = (h) => h.raw.trim();
  const pick = clear.length === 1 ? clear[0] : !clear.length && big.length === 1 ? big[0] : null;
  const ragu = pick && (!pick.clear && (/^0|^\d{9,}/.test(angka(pick)) || pick.value < 1e4 && pick.value % 50 !== 0) || hits.some((h) => !h.clear && h.value >= 100 && h.index > pick.index && !text.slice(pick.index + pick.raw.length, h.index).trim()));
  if (!pick || ragu || pick.value <= 0 || pick.value > 1e12) {
    if (!hits.length) return { reason: 'Saya belum paham. Kirim nominalnya juga, contoh: makan siang 25rb. Ketik "bantuan" untuk contoh lain.' };
    if (clear.length > 1 || big.length > 1) return { reason: "Ada lebih dari satu nominal. Kirim satu per satu, contoh: makan siang 25rb" };
    return { reason: `Nominalnya belum jelas, belum saya catat. Maksudnya berapa? Contoh: ${ragu ? "25" : hits[0].raw.replace(/\D.*$/, "") || "25"}rb atau 25.000` };
  }
  return { amount: pick.value, rest: (text.slice(0, pick.index) + " " + text.slice(pick.index + pick.raw.length)).replace(/\s+/g, " ").trim() };
}
var PERINTAH = [
  [/^(?:tarik\s+tunai|ambil\s+tunai)\b\s*/i, (r) => ({ kind: "pindah", ...r, tunai: true, longgar: false })],
  [/^pindah(?:kan)?(?:\s+saldo)?\b\s*/i, (r) => ({ kind: "pindah", ...r, tunai: false, longgar: false })],
  [/^(?:transfer|tf|isi(?:\s+saldo)?|top\s?up)\b\s*(?=.*\bdari\b)/i, (r) => ({ kind: "pindah", ...r, tunai: false, longgar: true })],
  [/^(?:bayar|cicil|lunasi|nyicil)\s+h?utang\b\s*(?:ke|sama|pada)?\s*/i, (r) => ({ kind: "bayar", type: "payable", ...r })],
  [/^(?:terima|dibayar)\s+piutang\b\s*(?:dari|oleh)?\s*/i, (r) => ({ kind: "bayar", type: "receivable", ...r })],
  [/^(?:h?utang|pinjam)\b\s*(?:uang\s+)?(?:ke|dari|sama|pada)?\s*/i, (r, t) => {
    const x = dueOf(r.rest, t);
    return { kind: "hutang", type: "payable", amount: r.amount, date: r.date, rest: x.text, due: x.due };
  }],
  [/^(?:piutang|pinjami|pinjamkan|pinjamin|meminjamkan)\b\s*(?:uang\s+)?(?:ke|sama|untuk)?\s*/i, (r, t) => {
    const x = dueOf(r.rest, t);
    return { kind: "hutang", type: "receivable", amount: r.amount, date: r.date, rest: x.text, due: x.due };
  }],
  [/^(?:nabung|menabung|tabung)\b\s*(?:untuk|buat|ke)?\s*/i, (r) => ({ kind: "tabung", amount: r.amount, rest: r.rest })]
];
function parse(input, today) {
  const text = input.replace(/\s+/g, " ").trim(), low = text.toLowerCase();
  let m = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]+))?$/i);
  if (m) return m[1] ? { kind: "mulai", code: m[1] } : { kind: "bantuan" };
  if (/^\/?(saldo|cek saldo)(@\w+)?[?.!]*$/.test(low)) return { kind: "saldo" };
  if (/^\/?(batal|batalkan)(@\w+)?[.!]*$/.test(low)) return { kind: "batal" };
  if (/^\/?(bantuan|help|menu)(@\w+)?[?.!]*$/.test(low) || low.startsWith("/")) return { kind: "bantuan" };
  if (/^\/?(?:daftar\s+)?(?:tugas|todo|to-?do)(?:\s+(?:saya|hari ini|apa saja))?[?.!]*$/.test(low)) return { kind: "daftar", apa: "tugas" };
  if (/^\/?(?:daftar\s+)?(?:h?utang|piutang)(?:\s+(?:saya|piutang))?[?.!]*$/.test(low)) return { kind: "daftar", apa: "hutang" };
  m = text.match(/^(?:todo|to-?do|tugas)\s*:?\s+(.+)$/i) ?? text.match(/^(?:todo|to-?do|tugas):(.+)$/i);
  if (m) {
    const t = dueOf(m[1], today), c = amounts(t.text).filter((h) => h.clear);
    if (c.length !== 1) return { kind: "todo", ...t, amount: null };
    const rest = (t.text.slice(0, c[0].index) + " " + t.text.slice(c[0].index + c[0].raw.length)).replace(/\s+/g, " ").trim();
    return rest ? { kind: "todo", text: rest, due: t.due, amount: c[0].value } : { kind: "tanya", reason: "Tugasnya apa? Contoh: tugas bayar listrik 150rb besok" };
  }
  m = text.match(/^(?:selesai|beres|sudah)\s*:?\s+(.+)$/i);
  if (m && !amounts(m[1]).some((h) => h.clear)) return { kind: "selesai", text: m[1] };
  m = text.match(/^(?:ide|catatan)\s*:\s*(.*)$/i) ?? text.match(/^ide\s+(.+)$/i);
  if (m) return m[1] ? { kind: "ide", text: m[1] } : { kind: "tanya", reason: "Idenya apa? Contoh: ide konten reels" };
  const u = uang(text);
  if ("reason" in u) return { kind: "tanya", reason: u.reason };
  for (const [re, buat] of PERINTAH) {
    const x = text.match(re);
    if (!x) continue;
    const k = uang(text.slice(x[0].length));
    if ("reason" in k) return { kind: "tanya", reason: k.reason };
    const lalu = /\s*\bkemarin\b/i;
    return buat({ amount: k.amount, rest: k.rest.replace(lalu, "").trim(), date: lalu.test(k.rest) ? shift(today, -1) : today }, today);
  }
  return transaksi(u.amount, u.rest, today);
}
function transaksi(amount, isi, today) {
  let note = isi, type = "expense", date = today;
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
  return { kind: "transaksi", type, amount, note: note ? note[0].toUpperCase() + note.slice(1) : "", date };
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
var HELP = `Contoh pesan:
makan siang 25rb
bensin 20rb pakai Bank
buku 40rb kategori Kebutuhan
masuk 500rb jualan
tarik tunai 200rb dari Bank
hutang ke Hasan 100rb
nabung 50rb umrah
tugas bayar listrik besok
selesai bayar listrik
ide konten reels

saldo, tugas, dan hutang untuk melihat daftarnya
batal untuk membatalkan yang terakhir

Panduan lengkap: https://kashari.web.id/panduan-telegram`;
var EXPIRED = "Masa aktif akun Anda sudah habis. Buka aplikasi, menu Langganan, untuk memilih paket.";
var DOWN = "Belum tersimpan karena ada gangguan. Coba kirim lagi sebentar lagi.";
var kunci = globalThis.Deno?.env.get("TELEGRAM_BOT_TOKEN") ?? "sft-telegram";
async function idOf(user, update) {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${kunci}:${user}:${update}`)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
var kapan = (d, today) => {
  const n = Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
  return n === 0 ? "hari ini" : n === 1 ? "besok" : n < 0 ? `lewat ${-n} hari` : d.split("-").reverse().map(Number).join("/");
};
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
    const t2 = await db2.from("penitip").select("sisa").eq("user_id", user).gt("sisa", 0), titipan = t2.error ? 0 : t2.data.reduce((n, x) => n + Number(x.sisa), 0);
    return `Total saldo ${rp(open2.reduce((n, x) => n + Number(x.balance), 0) - titipan)}${titipan ? `, di luar titipan ${rp(titipan)}` : ""}.${left(await budgets())}

${open2.map((x) => `${x.name}: ${rp(Number(x.balance))}`).join("\n")}`;
  }
  if (!access.data) return EXPIRED;
  const id = await idOf(user, u.update_id);
  const aksi = (jenis, isi = {}) => db2.rpc("_bot_aksi", { p_user: user, p_id: id, p_jenis: jenis, p: isi });
  const ingat = (jenis) => db2.from("telegram_links").update({ last_transaction_id: id, last_kind: jenis }).eq("user_id", user);
  const salah = (m) => /LANGGANAN_HABIS/.test(m) ? EXPIRED : /tidak cukup/.test(m) ? "Belum dicatat, saldo rekening itu tidak cukup." : /terkunci/.test(m) ? "Tabungan itu masih terkunci." : DOWN;
  if (p.kind === "daftar") {
    if (p.apa === "tugas") {
      const { data: data2, error: error3 } = await db2.from("todos").select("text,due_date,amount").eq("user_id", user).not("is_completed", "is", true).order("due_date", { nullsFirst: false }).order("created_at").limit(15);
      if (error3) return DOWN;
      return data2.length ? `Tugas Anda:
${data2.map((t2) => `- ${t2.text}${t2.amount ? ` ${rp(Number(t2.amount))}` : ""}${t2.due_date ? `, ${kapan(t2.due_date, today)}` : ""}`).join("\n")}

Sudah beres? Balas: selesai ${data2[0].text}` : "Tidak ada tugas yang belum selesai.";
    }
    const { data, error: error2 } = await db2.from("debts").select("type,person_name,remaining_amount,due_date").eq("user_id", user).gt("remaining_amount", 0).order("due_date", { nullsFirst: false }).limit(20);
    if (error2) return DOWN;
    const baris = (t2) => data.filter((d) => d.type === t2).map((d) => `- ${d.person_name}: ${rp(Number(d.remaining_amount))}${d.due_date ? `, ${kapan(d.due_date, today)}` : ""}`).join("\n");
    return data.length ? [baris("payable") && `Hutang Anda:
${baris("payable")}`, baris("receivable") && `Piutang Anda:
${baris("receivable")}`].filter(Boolean).join("\n\n") : "Tidak ada hutang atau piutang yang belum lunas.";
  }
  if (p.kind === "selesai") {
    const { data, error: error2 } = await aksi("selesai", { text: p.text.slice(0, 200) });
    if (error2) return salah(error2.message);
    if (data.kosong) return `Tugas "${p.text}" tidak ditemukan. Ketik "tugas" untuk melihat daftarnya.`;
    if (data.banyak) return `Ada beberapa yang mirip:
${data.banyak.map((x) => "- " + x).join("\n")}

Tulis namanya lebih lengkap.`;
    return `Selesai: ${data.text}.${data.amount ? `

Untuk mencatat pengeluarannya, kirim: ${data.text} ${rp(Number(data.amount))}` : ""}`;
  }
  if (p.kind === "todo" || p.kind === "ide") {
    const row = p.kind === "todo" ? { id, user_id: user, text: p.text.slice(0, 200), due_date: p.due, ...p.amount ? { amount: p.amount } : {} } : { id, user_id: user, title: p.text.slice(0, 200) };
    const { error: error2 } = await db2.from(p.kind === "todo" ? "todos" : "ideas").upsert(row, { onConflict: "id", ignoreDuplicates: true });
    if (error2) return DOWN;
    await ingat(p.kind);
    if (p.kind === "ide") return `Ide tersimpan: ${p.text}.`;
    return `Tugas tersimpan: ${p.text}${p.amount ? ` ${rp(p.amount)}` : ""}${p.due ? `, tenggat ${kapan(p.due, today)}` : ""}.`;
  }
  if (p.kind === "batal") {
    const { data, error: error2 } = await aksi("batal");
    if (error2) return /24 jam/.test(error2.message) ? "Setoran tabungan yang lebih dari 24 jam tidak bisa dibatalkan dari sini." : salah(error2.message);
    if (data.kosong) return "Tidak ada catatan dari chat yang bisa dibatalkan.";
    if (data.hilang) return "Catatan terakhir sudah tidak ada.";
    return data.jenis === "todo" ? "Tugas terakhir dihapus." : data.jenis === "ide" ? "Ide terakhir dihapus." : "Catatan terakhir dibatalkan. Saldo dikembalikan.";
  }
  const [w, c, b] = await Promise.all([db2.from("wallet_accounts").select("id,name,kind,is_archived").eq("user_id", user).order("created_at"), db2.from("finance_categories").select("name").eq("user_id", user), db2.from("business_names").select("name").eq("user_id", user)]);
  if (w.error || c.error || b.error) return DOWN;
  const open = w.data.filter((x) => !x.is_archived);
  if (!open.length) return "Belum ada rekening. Buat dulu di aplikasi, lalu kirim lagi.";
  const names = [...open].sort((x, y) => y.name.length - x.name.length), tunai = open.find((x) => x.kind === "cash") ?? open.find((x) => /^tunai$/i.test(x.name)) ?? open[0], daftar = open.map((x) => x.name).join(", ");
  const pola = (depan, nama) => new RegExp(`\\s*(?:^|\\b)(?:${depan})\\s+${nama.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu");
  const cabut = (teks, depan) => {
    for (const x of names) {
      const re = pola(depan, x.name);
      if (re.test(teks)) return [teks.replace(re, "").replace(/\s+/g, " ").trim(), x];
    }
    return [teks, void 0];
  };
  let t = p;
  if (p.kind === "pindah") {
    let [sisa, ke] = p.tunai ? [p.rest, tunai] : cabut(p.rest, "ke"), dari;
    [sisa, dari] = cabut(sisa, "dari|pakai|pake|lewat|via");
    if (!ke) ke = names.find((x) => x.id !== dari?.id && mentions(sisa, x.name));
    if (p.tunai && !dari) {
      dari = names.find((x) => x.id !== ke?.id && mentions(sisa, x.name));
      const bank = open.filter((x) => x.kind === "bank");
      if (!dari && bank.length === 1) dari = bank[0];
    }
    if (dari && ke && dari.id !== ke.id) {
      const { error: error2 } = await aksi("pindah", { wallet: dari.id, to: ke.id, amount: p.amount, date: p.date });
      if (error2) return salah(error2.message);
      return `Saldo dipindah: ${rp(p.amount)} dari ${dari.name} ke ${ke.name}. Tidak dihitung sebagai pengeluaran.

Salah catat? Balas: batal`;
    }
    if (!p.longgar) return `Dari rekening mana ke mana? Contoh: ${p.tunai ? "tarik tunai 200rb dari" : "pindah 100rb dari"} ${(open.find((x) => x.id !== tunai.id) ?? open[0]).name}${p.tunai ? "" : " ke " + tunai.name}

Rekening Anda: ${daftar}`;
    t = transaksi(p.amount, msg.text.replace(/\s+/g, " ").trim().replace(/\s*(rp\.?\s*)?\d[\d.,]*\s*(ribu|rb|k|juta|jt)?(?![\p{L}\d])/iu, ""), today);
  }
  if (p.kind === "hutang" || p.kind === "bayar") {
    const aku = p.type === "payable", masuk = p.kind === "hutang" === aku;
    let [orang, rek] = cabut(p.rest, "pakai|pake|dari|lewat|via|ke|masuk ke|masuk");
    orang = orang.replace(/^[\s,:-]+|[\s,:-]+$/g, "");
    orang = orang && orang[0].toUpperCase() + orang.slice(1);
    if (!orang) return `${p.kind === "hutang" ? "Dengan siapa" : "Kepada siapa"}? Contoh: ${p.kind === "bayar" ? aku ? "bayar hutang Hasan 50rb" : "terima piutang Umar 50rb" : aku ? "hutang ke Hasan 100rb" : "piutang Umar 100rb"}`;
    if (p.kind === "hutang") {
      const { error: error3 } = await aksi("hutang", { type: p.type, person: orang, amount: p.amount, wallet: rek?.id ?? null, due: p.due, date: p.date });
      if (error3) return salah(error3.message);
      return `${aku ? "Hutang ke" : "Piutang"} ${orang} tercatat: ${rp(p.amount)}${p.due ? `, jatuh tempo ${kapan(p.due, today)}` : ""}. ${rek ? `Uangnya ${masuk ? "masuk ke" : "keluar dari"} ${rek.name}.` : `Saldo tidak berubah. Bila uangnya ${masuk ? "masuk ke" : "diambil dari"} rekening, tambahkan "${masuk ? "ke" : "dari"} ${tunai.name}".`}

Salah catat? Balas: batal`;
    }
    rek ??= tunai;
    const { data, error: error2 } = await aksi("bayar", { type: p.type, person: orang, amount: p.amount, wallet: rek.id, date: p.date });
    if (error2) return salah(error2.message);
    if (data.kosong) return `Tidak ada ${aku ? "hutang ke" : "piutang dari"} ${orang} yang belum lunas. Ketik "hutang" untuk melihat daftarnya.`;
    if (data.lebih) return `Sisa ${aku ? "hutang ke" : "piutang"} ${data.person} hanya ${rp(Number(data.lebih))}. Belum dicatat.`;
    if (data.person === void 0) return "Pembayaran itu sudah tercatat.";
    return `${aku ? "Pembayaran hutang ke" : "Pembayaran piutang dari"} ${data.person} tercatat: ${rp(p.amount)}, ${aku ? "dari" : "ke"} ${rek.name}. ${Number(data.sisa) > 0 ? `Sisa ${rp(Number(data.sisa))}.` : "Lunas, alhamdulillah."}

Salah catat? Balas: batal`;
  }
  if (p.kind === "tabung") {
    const g = await db2.from("goals").select("id,name").eq("user_id", user).order("created_at");
    if (g.error) return DOWN;
    if (!g.data.length) return "Belum ada tabungan. Buat dulu di aplikasi, menu Tabungan.";
    const [sisa, rek] = cabut(p.rest, "dari|pakai|pake|lewat|via"), tujuan = g.data.sort((x, y) => y.name.length - x.name.length).find((x) => mentions(sisa, x.name) || sisa.length >= 3 && mentions(x.name, sisa)) ?? (g.data.length === 1 && !sisa ? g.data[0] : null);
    if (!tujuan) return `Untuk tabungan yang mana? Contoh: nabung 50rb ${g.data[0].name}

Tabungan Anda: ${g.data.map((x) => x.name).join(", ")}`;
    const { error: error2 } = await aksi("tabung", { goal: tujuan.id, wallet: (rek ?? tunai).id, amount: p.amount });
    if (error2) return salah(error2.message);
    return `Masuk tabungan ${tujuan.name}: ${rp(p.amount)} dari ${(rek ?? tunai).name}. Uangnya sudah terpisah dari saldo.

Salah catat? Balas: batal`;
  }
  if (t.kind !== "transaksi") return DOWN;
  const cats = [...new Set(c.data.map((x) => x.name))], named = names.find((x) => mentions(t.note, x.name)), wallet = named ?? tunai;
  let note = named ? cabut(t.note, "pakai|pake|dari|lewat|via|ke")[0] : t.note;
  const minta = note.match(/\s*(?:^|\b)(?:kategori|budget|anggaran)\s+(.+)$/i);
  let pilihan;
  if (minta && t.type === "expense") {
    pilihan = [...cats].sort((x, y) => y.length - x.length).find((x) => minta[1].toLowerCase().startsWith(x.toLowerCase()));
    if (!pilihan) return `Kategori "${minta[1]}" belum ada, belum saya catat.

Kategori Anda: ${cats.join(", ")}`;
    note = note.replace(minta[0], " " + minta[1].slice(pilihan.length)).replace(/\s+/g, " ").trim();
  }
  const business = b.data.map((x) => x.name).sort((x, y) => y.length - x.length).find((x) => mentions(note, x)), category = business && !pilihan ? null : pilihan ?? categoryOf(note, t.type, cats);
  const { error } = await db2.rpc("_save_transaction", { p_user: user, p_id: id, p_date: t.date, p_type: t.type, p_amount: t.amount, p_wallet: wallet.id, p_category: category, p_business: category ? null : business ?? null, p_notes: note, p_edit: false });
  if (error) return /LANGGANAN_HABIS/.test(error.message) ? EXPIRED : DOWN;
  await ingat("transaksi");
  const gaji = category === "Gaji" ? await aksi("gaji") : null, disisihkan = Number(gaji?.data?.tabung ?? 0);
  const rest = t.type === "expense" && category ? left(await budgets(category), category + " ") : "";
  return `Tercatat sebagai ${t.type === "income" ? "pemasukan" : "pengeluaran"}${t.date === today ? "" : " kemarin"}: ${note ? note + ", " : ""}${rp(t.amount)}. ${category ? "Kategori " + category : "Bisnis " + business}, rekening ${wallet.name}.${rest}${disisihkan > 0 ? ` ${rp(disisihkan)} otomatis masuk tabungan.` : ""}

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
