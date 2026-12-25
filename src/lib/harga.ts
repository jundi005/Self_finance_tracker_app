import type { AppSettings } from '../types.ts';

export interface Harga { month: number; year: number; normalMonth: number; normalYear: number; promo: boolean; until: string | null }
/** Harga yang berlaku hari ini. Tanggal promo dihitung menurut WIB, sama dengan server. */
export function hargaOf(app: AppSettings, now = new Date()): Harga {
  const hari = new Date(now.getTime() + 7 * 36e5).toISOString().slice(0, 10), promo = !!app.promo_until && app.promo_until >= hari && app.promo_monthly != null && app.promo_yearly != null;
  return { month: promo ? Number(app.promo_monthly) : Number(app.monthly_price), year: promo ? Number(app.promo_yearly) : Number(app.yearly_price), normalMonth: Number(app.monthly_price), normalYear: Number(app.yearly_price), promo, until: promo ? app.promo_until! : null };
}
