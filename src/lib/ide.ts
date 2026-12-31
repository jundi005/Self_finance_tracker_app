import { dayLabel, iso, today, type Calendar, shortDate, diffDays } from './dates.ts';

/** Satu baris menjadi satu ide. Tanda daftar di depan dibuang. */
export const pecahIde = (t: string) => t.split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-*•–]|\d{1,3}[.)])\s+/, '').trim().slice(0, 1000)).filter(Boolean);
export function lalu(s: string, cal: Calendar, kini = Date.now()) {
  const m = Math.floor((kini - new Date(s).getTime()) / 60000), hari = iso(new Date(s));
  if (m < 1) return 'Baru saja'; if (m < 60) return `${m} menit lalu`;
  const n = diffDays(today(), hari); return n < 2 ? (n < 1 ? `${Math.floor(m / 60)} jam lalu` : dayLabel(hari, cal)) : shortDate(hari, cal);
}
