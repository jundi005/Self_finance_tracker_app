export type Calendar = 'gregorian' | 'hijri';
export interface Period { calendar: Calendar; month: number; year: number; start: string; end: string; label: string }

const HIJRI = ['Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir', 'Rajab', 'Syaban', 'Ramadhan', 'Syawal', 'Dzulqadah', 'Dzulhijjah'];
const HIJRI_PENDEK = ['Muh', 'Safar', 'Rabi I', 'Rabi II', 'Jum I', 'Jum II', 'Rajab', 'Syaban', 'Ramad', 'Syawal', 'Dzulq', 'Dzulh'];
const MASEHI = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const HARI_PENDEK = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

// Tanggal selalu berupa teks "YYYY-MM-DD" di waktu setempat, bukan UTC, supaya tidak bergeser sehari.
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a: string, b: string) => Math.round((toDate(a).getTime() - toDate(b).getTime()) / 864e5);
export const monday = (s: string) => addDays(s, -((toDate(s).getDay() + 6) % 7));
export const weekday = (s: string) => toDate(s).getDay();

const hijriFmt = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
export function hijri(s: string) {
  const p = Object.fromEntries(hijriFmt.formatToParts(toDate(s)).map((x) => [x.type, parseInt(x.value, 10)]));
  return { day: p.day, month: p.month, year: p.year };
}

export function periodOf(date: string, calendar: Calendar): Period {
  if (calendar === 'hijri') {
    const h = hijri(date);
    const start = addDays(date, 1 - h.day);
    const last = hijri(addDays(start, 29)).month === h.month ? 29 : 28;
    return { calendar, month: h.month, year: h.year, start, end: addDays(start, last), label: `${HIJRI[h.month - 1]} ${h.year} H` };
  }
  const d = toDate(date), y = d.getFullYear(), m = d.getMonth();
  return { calendar, month: m + 1, year: y, start: iso(new Date(y, m, 1)), end: iso(new Date(y, m + 1, 0)), label: `${MASEHI[m]} ${y}` };
}
export const shiftPeriod = (p: Period, n: 1 | -1) => periodOf(n > 0 ? addDays(p.end, 1) : addDays(p.start, -1), p.calendar);

export function dateText(s: string, calendar: Calendar = 'gregorian', withDay = false) {
  const d = toDate(s), day = withDay ? HARI[d.getDay()] + ', ' : '';
  if (calendar === 'hijri') { const h = hijri(s); return `${day}${h.day} ${HIJRI[h.month - 1]} ${h.year} H`; }
  return `${day}${d.getDate()} ${MASEHI[d.getMonth()]} ${d.getFullYear()}`;
}
export function dayLabel(s: string, calendar: Calendar) {
  const n = diffDays(today(), s);
  return n === 0 ? 'Hari ini' : n === 1 ? 'Kemarin' : dateText(s, calendar, true);
}
export function shortDate(s: string, calendar: Calendar = 'gregorian') {
  if (calendar === 'hijri') { const h = hijri(s); return `${h.day} ${HIJRI[h.month - 1]}`; }
  const d = toDate(s); return `${d.getDate()} ${MASEHI[d.getMonth()].slice(0, 3)}`;
}
export function dueText(s: string) {
  const n = diffDays(s, today());
  return n === 0 ? 'hari ini' : n === 1 ? 'besok' : n > 0 ? `${n} hari lagi` : `lewat ${-n} hari`;
}
export const clock = (t: string | null) => (t ? t.slice(0, 5).replace(':', '.') : '');
/** Singkatan bulan untuk grafik. Rabiul Awal dan Akhir tetap bisa dibedakan. */
export const monthShort = (s: string, calendar: Calendar) => (calendar === 'hijri' ? HIJRI_PENDEK[hijri(s).month - 1] : MASEHI[toDate(s).getMonth()].slice(0, 3));
/** Angka tanggal menurut kalender yang dipilih. */
export const dayNumber = (s: string, calendar: Calendar) => (calendar === 'hijri' ? hijri(s).day : toDate(s).getDate());
export function yearStart(s: string, calendar: Calendar) {
  let p = periodOf(s, calendar);
  while (p.month > 1) p = shiftPeriod(p, -1);
  return p.start;
}
