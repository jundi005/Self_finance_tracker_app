// Memahami pesan bot. Prinsip: bila nominal tidak jelas, tanya. Jangan pernah menebak.
export type Parsed =
  | { kind: 'saldo' } | { kind: 'batal' } | { kind: 'bantuan' }
  | { kind: 'mulai'; code: string } | { kind: 'todo'; text: string; due: string | null; amount: number | null } | { kind: 'daftar'; apa: 'tugas' | 'hutang' } | { kind: 'selesai'; text: string }
  | { kind: 'pindah'; amount: number; rest: string; date: string; tunai: boolean; /** Bila rekeningnya tidak dikenal, catat sebagai transaksi biasa. */ longgar: boolean }
  | { kind: 'hutang'; type: 'payable' | 'receivable'; amount: number; rest: string; date: string; due: string | null }
  | { kind: 'bayar'; type: 'payable' | 'receivable'; amount: number; rest: string; date: string } | { kind: 'tabung'; amount: number; rest: string } | { kind: 'ide'; text: string }
  | { kind: 'transaksi'; type: 'income' | 'expense'; amount: number; note: string; date: string }
  | { kind: 'tanya'; reason: string };

const shift = (d: string, n: number) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const UNIT: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, miliar: 1e9, milyar: 1e9 };
const NUM = /(^|[^\p{L}\d.,])(rp\.?\s*)?(\d[\d.,]*)\s*(ribu|rb|k|juta|jt|miliar|milyar)?(?![\p{L}\d])/giu;

interface Hit { value: number; clear: boolean; raw: string; index: number }
export function amounts(text: string): Hit[] {
  const out: Hit[] = [];
  for (const m of text.matchAll(NUM)) {
    const num = m[3].replace(/[.,]+$/, ''), unit = m[4]?.toLowerCase(), raw = m[0].slice(m[1].length), index = m.index! + m[1].length;
    const grouped = /^\d{1,3}([.,]\d{3})+$/.test(num), plain = /^\d+$/.test(num);
    let value = NaN;
    if (unit) {
      // "1,5jt" desimal; "1.500rb" ribuan; "1.250jt" dibaca 1,25 juta.
      if (plain) value = Number(num) * UNIT[unit];
      else if (grouped && UNIT[unit] === 1e3) value = Number(num.replace(/[.,]/g, '')) * 1e3;
      else if (/^\d+[.,]\d{1,3}$/.test(num)) value = Math.round(Number(num.replace(',', '.')) * UNIT[unit]);
    } else if (grouped) value = Number(num.replace(/[.,]/g, ''));
    else if (plain) value = Number(num);
    out.push({ value, clear: Number.isFinite(value) && (!!unit || !!m[2] || grouped), raw, index });
  }
  return out;
}

const DAY = ['ahad', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
export function dueOf(text: string, today: string): { text: string; due: string | null } {
  const m = text.match(/\s*[,(]?\s*\b(hari ini|besok|lusa|(?:hari\s+)?(?:ahad|minggu|senin|selasa|rabu|kamis|jum'?at|sabtu)|(?:tanggal|tgl)\s+(\d{1,2}))\)?\s*[.!]?$/i);
  if (!m) return { text: text.trim(), due: null };
  const w = m[1].toLowerCase().replace(/^hari\s+(?!ini)/, '').replace("jum'at", 'jumat').replace('minggu', 'ahad'); let due: string | null = null;
  if (w === 'hari ini') due = today; else if (w === 'besok') due = shift(today, 1); else if (w === 'lusa') due = shift(today, 2);
  else if (m[2]) { const n = Number(m[2]); for (let i = 0; i < 62 && !due; i++) { const d = shift(today, i); if (Number(d.slice(8)) === n) due = d; } }
  else { const n = DAY.indexOf(w), now = new Date(today + 'T12:00:00Z').getUTCDay(); due = shift(today, (n - now + 7) % 7 || 7); }
  const rest = text.slice(0, m.index).trim();
  return due && rest ? { text: rest, due } : { text: text.trim(), due: null };
}

/** Mengambil satu nominal yang jelas dari kalimat. Bila ragu, mengembalikan pertanyaan. */
function uang(text: string): { amount: number; rest: string } | { reason: string } {
  const hits = amounts(text), clear = hits.filter((h) => h.clear), big = hits.filter((h) => !h.clear && h.value >= 1000), angka = (h: Hit) => h.raw.trim();
  const pick = clear.length === 1 ? clear[0] : !clear.length && big.length === 1 ? big[0] : null;
  // Nomor HP, nomor rekening, tahun, dan nomor kamar bukan nominal. "1jt 500" juga belum jelas.
  const ragu = pick && ((!pick.clear && (/^0|^\d{9,}/.test(angka(pick)) || (pick.value < 10000 && pick.value % 50 !== 0)))
    || hits.some((h) => !h.clear && h.value >= 100 && h.index > pick.index && !text.slice(pick.index + pick.raw.length, h.index).trim()));
  if (!pick || ragu || pick.value <= 0 || pick.value > 1e12) {
    if (!hits.length) return { reason: 'Saya belum paham. Kirim nominalnya juga, contoh: makan siang 25rb. Ketik "bantuan" untuk contoh lain.' };
    if (clear.length > 1 || big.length > 1) return { reason: 'Ada lebih dari satu nominal. Kirim satu per satu, contoh: makan siang 25rb' };
    return { reason: `Nominalnya belum jelas, belum saya catat. Maksudnya berapa? Contoh: ${ragu ? '25' : hits[0].raw.replace(/\D.*$/, '') || '25'}rb atau 25.000` };
  }
  return { amount: pick.value, rest: (text.slice(0, pick.index) + ' ' + text.slice(pick.index + pick.raw.length)).replace(/\s+/g, ' ').trim() };
}
/** Perintah selain transaksi. Kata depannya yang menentukan. */
const PERINTAH: [RegExp, (r: { amount: number; rest: string; date: string }, today: string) => Parsed][] = [
  [/^(?:tarik\s+tunai|ambil\s+tunai)\b\s*/i, (r) => ({ kind: 'pindah', ...r, tunai: true, longgar: false })],
  [/^pindah(?:kan)?(?:\s+saldo)?\b\s*/i, (r) => ({ kind: 'pindah', ...r, tunai: false, longgar: false })],
  [/^(?:transfer|tf|isi(?:\s+saldo)?|top\s?up)\b\s*(?=.*\bdari\b)/i, (r) => ({ kind: 'pindah', ...r, tunai: false, longgar: true })],
  [/^(?:bayar|cicil|lunasi|nyicil)\s+h?utang\b\s*(?:ke|sama|pada)?\s*/i, (r) => ({ kind: 'bayar', type: 'payable', ...r })],
  [/^(?:terima|dibayar)\s+piutang\b\s*(?:dari|oleh)?\s*/i, (r) => ({ kind: 'bayar', type: 'receivable', ...r })],
  [/^(?:h?utang|pinjam)\b\s*(?:uang\s+)?(?:ke|dari|sama|pada)?\s*/i, (r, t) => { const x = dueOf(r.rest, t); return { kind: 'hutang', type: 'payable', amount: r.amount, date: r.date, rest: x.text, due: x.due }; }],
  [/^(?:piutang|pinjami|pinjamkan|pinjamin|meminjamkan)\b\s*(?:uang\s+)?(?:ke|sama|untuk)?\s*/i, (r, t) => { const x = dueOf(r.rest, t); return { kind: 'hutang', type: 'receivable', amount: r.amount, date: r.date, rest: x.text, due: x.due }; }],
  [/^(?:nabung|menabung|tabung)\b\s*(?:untuk|buat|ke)?\s*/i, (r) => ({ kind: 'tabung', amount: r.amount, rest: r.rest })],
];

export function parse(input: string, today: string): Parsed {
  const text = input.replace(/\s+/g, ' ').trim(), low = text.toLowerCase();
  let m = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]+))?$/i);
  if (m) return m[1] ? { kind: 'mulai', code: m[1] } : { kind: 'bantuan' };
  if (/^\/?(saldo|cek saldo)(@\w+)?[?.!]*$/.test(low)) return { kind: 'saldo' };
  if (/^\/?(batal|batalkan)(@\w+)?[.!]*$/.test(low)) return { kind: 'batal' };
  if (/^\/?(bantuan|help|menu)(@\w+)?[?.!]*$/.test(low) || low.startsWith('/')) return { kind: 'bantuan' };
  if (/^\/?(?:daftar\s+)?(?:tugas|todo|to-?do)(?:\s+(?:saya|hari ini|apa saja))?[?.!]*$/.test(low)) return { kind: 'daftar', apa: 'tugas' };
  if (/^\/?(?:daftar\s+)?(?:h?utang|piutang)(?:\s+(?:saya|piutang))?[?.!]*$/.test(low)) return { kind: 'daftar', apa: 'hutang' };
  m = text.match(/^(?:todo|to-?do|tugas)\s*:?\s+(.+)$/i) ?? text.match(/^(?:todo|to-?do|tugas):(.+)$/i);
  if (m) {
    const t = dueOf(m[1], today), c = amounts(t.text).filter((h) => h.clear);
    if (c.length !== 1) return { kind: 'todo', ...t, amount: null };
    const rest = (t.text.slice(0, c[0].index) + ' ' + t.text.slice(c[0].index + c[0].raw.length)).replace(/\s+/g, ' ').trim();
    return rest ? { kind: 'todo', text: rest, due: t.due, amount: c[0].value } : { kind: 'tanya', reason: 'Tugasnya apa? Contoh: tugas bayar listrik 150rb besok' };
  }
  m = text.match(/^(?:selesai|beres|sudah)\s*:?\s+(.+)$/i); if (m && !amounts(m[1]).some((h) => h.clear)) return { kind: 'selesai', text: m[1] };
  m = text.match(/^(?:ide|catatan)\s*:\s*(.*)$/i) ?? text.match(/^ide\s+(.+)$/i);
  if (m) return m[1] ? { kind: 'ide', text: m[1] } : { kind: 'tanya', reason: 'Idenya apa? Contoh: ide konten reels' };

  const u = uang(text); if ('reason' in u) return { kind: 'tanya', reason: u.reason };
  for (const [re, buat] of PERINTAH) {
    const x = text.match(re); if (!x) continue;
    const k = uang(text.slice(x[0].length)); if ('reason' in k) return { kind: 'tanya', reason: k.reason };
    const lalu = /\s*\bkemarin\b/i; return buat({ amount: k.amount, rest: k.rest.replace(lalu, '').trim(), date: lalu.test(k.rest) ? shift(today, -1) : today }, today);
  }
  return transaksi(u.amount, u.rest, today);
}
export function transaksi(amount: number, isi: string, today: string): Parsed {
  let note = isi, type: 'income' | 'expense' = 'expense', date = today;
  const lead = note.match(/^(\+|(?:masuk(?!\s+(?:angin|tol|parkir))|pemasukan|terima(?!\s+kasih)|dapat)\b)\s*/i), out = note.match(/^(-|(?:keluar|pengeluaran)\b)\s*/i);
  if (lead) { type = 'income'; note = note.slice(lead[0].length); } else if (out) note = note.slice(out[0].length); else if (/^gaji(an)?\b(?!\s+(karyawan|pegawai|tukang|art|pembantu|sopir|guru))/i.test(note)) type = 'income';
  if (/\bkemarin\b/i.test(note)) { date = shift(today, -1); note = note.replace(/\s*\bkemarin\b/i, ''); }
  note = note.replace(/^[\s,:-]+|[\s,:-]+$/g, '').replace(/\s+/g, ' ');
  return { kind: 'transaksi', type, amount, note: note ? note[0].toUpperCase() + note.slice(1) : '', date };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const mentions = (text: string, name: string) => new RegExp(`(^|[^\\p{L}\\d])${esc(name.toLowerCase())}($|[^\\p{L}\\d])`, 'u').test(text.toLowerCase());
const HINTS: [string, RegExp][] = [
  ['Transport', /\b(bensin|pertalite|pertamax|solar|gojek|grab|ojek|ojol|parkir|angkot|tol|bus|bis|kereta|tiket|bengkel|servis)\b/i],
  ['Sedekah', /\b(sedekah|infaq|infak|zakat|wakaf|donasi|shodaqoh|sodaqoh)\b/i],
  ['Jajan', /\b(makan|minum|jajan|kopi|sarapan|snack|cemilan|camilan|es|bakso|mie|seblak|gorengan|roti|susu|teh)\b/i],
  ['Kebutuhan', /\b(belanja|beras|sabun|sampo|galon|gas|listrik|air|pulsa|kuota|token|laundry|obat|sayur|minyak|kos|kontrakan|spp)\b/i],
];
export function categoryOf(note: string, type: 'income' | 'expense', names: string[]) {
  if (type === 'income') return /\bgaji\b/i.test(note) ? 'Gaji' : /\bhadiah\b/i.test(note) ? 'Hadiah' : 'Lainnya';
  const named = [...names].sort((a, b) => b.length - a.length).find((n) => mentions(note, n)); if (named) return named;
  for (const [n, re] of HINTS) { const own = names.find((x) => x.toLowerCase() === n.toLowerCase()); if (own && re.test(note)) return own; }
  return names.find((x) => /^lain/i.test(x)) ?? 'Lain-lain';
}
