// Memahami pesan bot. Prinsip: bila nominal tidak jelas, tanya. Jangan pernah menebak.
export type Parsed =
  | { kind: 'saldo' } | { kind: 'batal' } | { kind: 'bantuan' }
  | { kind: 'mulai'; code: string } | { kind: 'todo'; text: string; due: string | null } | { kind: 'ide'; text: string }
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

export function parse(input: string, today: string): Parsed {
  const text = input.replace(/\s+/g, ' ').trim(), low = text.toLowerCase();
  let m = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]+))?$/i);
  if (m) return m[1] ? { kind: 'mulai', code: m[1] } : { kind: 'bantuan' };
  if (/^\/?(saldo|cek saldo)(@\w+)?[?.!]*$/.test(low)) return { kind: 'saldo' };
  if (/^\/?(batal|batalkan)(@\w+)?[.!]*$/.test(low)) return { kind: 'batal' };
  if (/^\/?(bantuan|help|menu)(@\w+)?[?.!]*$/.test(low) || low.startsWith('/')) return { kind: 'bantuan' };
  m = text.match(/^(?:todo|tugas)\s*:\s*(.*)$/i);
  if (m) return m[1] ? { kind: 'todo', ...dueOf(m[1], today) } : { kind: 'tanya', reason: 'Tugasnya apa? Contoh: todo: kirim proposal besok' };
  m = text.match(/^(?:ide|catatan)\s*:\s*(.*)$/i);
  if (m) return m[1] ? { kind: 'ide', text: m[1] } : { kind: 'tanya', reason: 'Idenya apa? Contoh: ide: konten reels' };

  const hits = amounts(text), clear = hits.filter((h) => h.clear), big = hits.filter((h) => !h.clear && h.value >= 1000), angka = (h: Hit) => h.raw.trim();
  const pick = clear.length === 1 ? clear[0] : !clear.length && big.length === 1 ? big[0] : null;
  // Nomor HP, nomor rekening, tahun, dan nomor kamar bukan nominal. "1jt 500" juga belum jelas.
  const ragu = pick && ((!pick.clear && (/^0|^\d{9,}/.test(angka(pick)) || (pick.value < 10000 && pick.value % 50 !== 0)))
    || hits.some((h) => !h.clear && h.value >= 100 && h.index > pick.index && !text.slice(pick.index + pick.raw.length, h.index).trim()));
  if (!pick || ragu || pick.value <= 0 || pick.value > 1e12) {
    if (!hits.length) return { kind: 'tanya', reason: 'Saya belum paham. Kirim nominalnya juga, contoh: makan siang 25rb. Ketik "bantuan" untuk contoh lain.' };
    if (clear.length > 1 || big.length > 1) return { kind: 'tanya', reason: 'Ada lebih dari satu nominal. Kirim satu per satu, contoh: makan siang 25rb' };
    return { kind: 'tanya', reason: `Nominalnya belum jelas, belum saya catat. Maksudnya berapa? Contoh: ${ragu ? '25' : hits[0].raw.replace(/\D.*$/, '') || '25'}rb atau 25.000` };
  }
  let note = (text.slice(0, pick.index) + ' ' + text.slice(pick.index + pick.raw.length)).replace(/\s+/g, ' ').trim(), type: 'income' | 'expense' = 'expense', date = today;
  const lead = note.match(/^(\+|(?:masuk(?!\s+(?:angin|tol|parkir))|pemasukan|terima(?!\s+kasih)|dapat)\b)\s*/i), out = note.match(/^(-|(?:keluar|pengeluaran)\b)\s*/i);
  if (lead) { type = 'income'; note = note.slice(lead[0].length); } else if (out) note = note.slice(out[0].length); else if (/^gaji(an)?\b(?!\s+(karyawan|pegawai|tukang|art|pembantu|sopir|guru))/i.test(note)) type = 'income';
  if (/\bkemarin\b/i.test(note)) { date = shift(today, -1); note = note.replace(/\s*\bkemarin\b/i, ''); }
  note = note.replace(/^[\s,:-]+|[\s,:-]+$/g, '').replace(/\s+/g, ' ');
  return { kind: 'transaksi', type, amount: pick.value, note: note ? note[0].toUpperCase() + note.slice(1) : '', date };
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
