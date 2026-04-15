
import { Task, FinanceCategoryWithBudget, WalletAccount, Todo, WalletHistory } from './types';

// --- KONFIGURASI ADMIN ---
// GANTI email di bawah ini dengan email Anda yang digunakan untuk login
export const ADMIN_EMAIL = 'assuddy005@gmail.com'; 
// -------------------------

export const NOTIFICATION_SOUNDS = [
    { id: 'default', name: 'Simple Bell', url: 'https://assets.mixkit.co/active_storage/sfx/2860/2860-preview.mp3' },
    { id: 'chime', name: 'Soft Chime', url: 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3' },
    { id: 'digital', name: 'Digital Beep', url: 'https://assets.mixkit.co/active_storage/sfx/2864/2864-preview.mp3' },
    { id: 'alert', name: 'Urgent Alert', url: 'https://assets.mixkit.co/active_storage/sfx/1003/1003-preview.mp3' },
];

export const DEFAULT_DAILY_TASKS: Omit<Task, 'id' | 'is_checked' | 'user_id'>[] = [
  { task_name: 'Bangun Pagi & Sholat Subuh' },
  { task_name: 'Olahraga Pagi 15 Menit' },
  { task_name: 'Membaca Buku 30 Menit' },
  { task_name: 'Belajar Skill Baru 1 Jam' },
  { task_name: 'Kerjakan Tugas Prioritas' },
  { task_name: 'Makan Siang Sehat' },
  { task_name: 'Istirahat Siang / Power Nap' },
  { task_name: 'Evaluasi Harian & Rencana Besok' },
  { task_name: 'Quality Time dengan Keluarga' },
  { task_name: 'Tidur Cukup (7-8 Jam)' },
];

export const DEFAULT_WEEKLY_TASKS: Omit<Task, 'id' | 'is_checked' | 'user_id'>[] = [
    { task_name: 'Cuci Baju & Setrika' },
    { task_name: 'Bersihkan Kamar Tidur' },
    { task_name: 'Grocery Shopping' },
    { task_name: 'Review Keuangan Mingguan' },
    { task_name: 'Produksi Bola Susu' },
    { task_name: 'Produksi Sambal' },
    { task_name: 'Planning Konten Sosial Media' },
];

export const DEFAULT_MONTHLY_TASKS: Omit<Task, 'id' | 'is_checked' | 'user_id'>[] = [
    { task_name: 'Bayar Tagihan (Listrik, Air, Internet)' },
    { task_name: 'Deep Cleaning Rumah' },
    { task_name: 'Evaluasi & Atur Budget Bulan Depan' },
    { task_name: 'Cek & Servis Kendaraan' },
    { task_name: 'Backup Data Penting' },
    { task_name: 'Update CV / Portofolio' },
    { task_name: 'Donasi / Sedekah' },
    { task_name: 'Kumpul dengan Teman / Networking' },
    { task_name: 'Cek Kesehatan / Medical Check-up' },
    { task_name: 'Beli Kado Ulang Tahun (jika ada)' },
    { task_name: 'Review Goal Bulanan & Tahunan' },
];

export const DEFAULT_FINANCE_CATEGORIES: Omit<FinanceCategoryWithBudget, 'id' | 'user_id'>[] = [
    { name: 'Jajan', budget: 150000 },
    { name: 'Kebutuhan', budget: 100000 },
    { name: 'Lain-lain', budget: 50000 },
];

export const DEFAULT_BUSINESS_NAMES: string[] = ['Bola Susu', 'Sambal'];

export const DEFAULT_WALLET_ACCOUNTS: Omit<WalletAccount, 'id' | 'user_id' | 'created_at'>[] = [
    { name: 'Tunai', balance: 500000 },
    { name: 'Bank', balance: 2000000 },
];

export const DEFAULT_TODOS: Todo[] = [];

export const DEFAULT_WALLET_HISTORY: WalletHistory[] = [];
