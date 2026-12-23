import { monday, weekday, toDate, HARI_PENDEK } from './dates.ts';

export interface Routine { id: string; name: string; frequency: 'daily' | 'weekly' | 'monthly'; days: number[] | null; day_of_month: number | null; time: string | null; remind: boolean; is_active: boolean }

/** Kunci centang: hari itu, Senin pekan itu, atau tanggal 1 bulan itu. */
export const logDate = (r: Routine, date: string) => (r.frequency === 'monthly' ? date.slice(0, 8) + '01' : r.frequency === 'weekly' && !r.days?.length ? monday(date) : date);

/** Apakah rutinitas berlaku pada tanggal ini? Yang bebas dalam sepekan atau sebulan berlaku setiap hari sampai dicentang. */
export function isDue(r: Routine, date: string) {
  if (r.frequency === 'monthly') {
    if (!r.day_of_month) return true;
    const d = toDate(date);
    return d.getDate() === Math.min(r.day_of_month, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
  }
  return !r.days?.length || r.days.includes(weekday(date));
}
export function scheduleText(r: Routine) {
  if (r.frequency === 'monthly') return r.day_of_month ? `Setiap tanggal ${r.day_of_month}` : 'Sekali sebulan';
  if (r.days?.length && r.days.length < 7) return [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => HARI_PENDEK[d]).join(', ');
  return r.frequency === 'weekly' ? 'Sekali sepekan' : 'Setiap hari';
}
