// Tanggal menurut zona waktu pengguna, dan batas bulan Masehi atau Hijriah.
export const todayIn = (tz: string, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const at = (d: string) => new Date(d + 'T12:00:00Z');
const move = (d: string, n: number) => { const t = at(d); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const F = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
const parts = (d: string) => Object.fromEntries(F.formatToParts(at(d)).map((x) => [x.type, parseInt(x.value, 10)]));
export function monthOf(day: string, calendar: string) {
  if (calendar === 'hijri') { const h = parts(day); return { month: h.month, year: h.year, start: move(day, 1 - h.day) }; }
  return { month: Number(day.slice(5, 7)), year: Number(day.slice(0, 4)), start: day.slice(0, 8) + '01' };
}
