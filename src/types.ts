import type { Calendar } from './lib/dates.ts';
export interface Wallet { id: string; name: string; kind: string; balance: number; is_archived: boolean | null; created_at: string }
export interface Category { id: string; name: string }
export interface Business { id: string; name: string }
export interface Budget { category_id: string; amount: number; month: number; year: number; calendar_type: Calendar }
export interface Transaction { id: string; kind: 'personal' | 'business'; date: string; type: 'income' | 'expense'; category: string; business: string | null; amount: number; notes: string; wallet_account_id: string | null; created_at: string; is_debt: boolean }
export interface Debt { id: string; type: 'payable' | 'receivable'; person_name: string; amount: number; remaining_amount: number; due_date: string | null; notes: string | null; wallet_account_id: string | null; start_date: string | null; remind: boolean; created_at: string }
export interface Payment { id: string; debt_id: string; amount: number; date: string; wallet_account_id: string | null; created_at: string }
export interface Todo { id: string; text: string; is_completed: boolean | null; due_date: string | null; agenda: string | null; amount?: number | null; selesai_pada?: string | null; created_at: string }
/** Waktu yang disisihkan: berulang di "hari" (0 Ahad sampai 6 Sabtu), atau sekali pada "tanggal". */
export interface Blok { id: string; nama: string; mulai: string; selesai: string; hari: number[] | null; tanggal: string | null; ingat_mulai: boolean; ingat_selesai: boolean }
export interface Fokus { id: string; blok_id: string | null; nama: string; hari: string; menit: number }
export interface Idea { id: string; title: string; description: string | null; is_checked: boolean | null; created_at: string }
export interface Profile { id: string; email: string; full_name: string | null; avatar_url?: string | null; role: string; peran?: Peran | null; nonaktif_sejak?: string | null; terakhir_dibuka?: string | null; status: string; trial_ends_at: string | null; premium_ends_at: string | null; created_at: string }
export interface Settings { calendar: Calendar; timezone: string; remind_budget: boolean; remind_routine: boolean; remind_debt: boolean; remind_task?: boolean; weekly_summary: boolean; onboarded: boolean }
export interface AppSettings { monthly_price: number; yearly_price: number; trial_days: number; whatsapp: string; bank_name?: string; bank_account?: string; bank_holder?: string; bot_username: string; promo_monthly?: number | null; promo_yearly?: number | null; promo_until?: string | null; versi?: number }
export type Peran = 'super' | 'admin' | 'petugas';
export interface Paket { id: string; nama: string; lama: number; satuan: 'hari' | 'bulan'; harga: number; harga_promo: number | null; keterangan: string; tampil: boolean; paling_hemat: boolean }
export interface Subscription { id: string; user_id: string; plan: string; amount: number; ends_at: string; created_at: string }
export interface Recurring { id: string; name: string; type: 'income' | 'expense'; amount: number; category: string | null; business: string | null; wallet_account_id: string | null; frequency: 'weekly' | 'monthly' | 'yearly'; next_date: string; anchor: number; auto: boolean; is_active: boolean }
export interface GoalPlan { id: string; name: string; auto: 'weekly' | 'monthly' | 'salary' | null; auto_amount: number | null; auto_percent: number | null; auto_next: string | null; auto_wallet: string | null }
export interface Goal extends GoalPlan { target: number | null; saved: number; due_date: string | null; locked_until: string | null; lock_target: boolean; auto_anchor: number; created_at: string }
export interface GoalMove { id: string; goal_id: string | null; goal_name: string; wallet_account_id: string; amount: number; date: string; source: 'manual' | 'otomatis' | 'gaji' | 'telegram' | 'tutup'; created_at: string }
export interface PaymentRequest { id: string; user_id: string; plan: string; amount: number; path: string; status: 'menunggu' | 'disetujui' | 'ditolak' | 'diganti'; note: string | null; created_at: string }
/** Nama yang uangnya sedang dipegang. Sisa di bawah nol berarti pengguna menalangi. */
export interface Penitip { id: string; nama: string; kelompok: string; wa: string; arsip: boolean; terima: number; pakai: number; kembali: number; sisa: number; terakhir: string | null }
export type JenisTitipan = 'terima' | 'pakai' | 'kembali';
export interface Titipan { id: string; penitip_id: string; jenis: JenisTitipan; jumlah: number; wallet_account_id: string | null; date: string; catatan: string; created_at: string }
