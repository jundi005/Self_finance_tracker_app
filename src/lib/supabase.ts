import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = !!url && !!key;
/** Alamat dan kunci publik, diserahkan ke aplikasi Android saat widget dihubungkan. */
export const publicConfig = { url: url ?? '', key: key ?? '' };
/** Dibuka dari tautan email yang sudah kedaluwarsa. Dibaca sebelum alamatnya dibersihkan. */
export const tautanHangus = typeof location !== 'undefined' && /error_code=otp_expired/.test(location.hash + location.search);
export const supabase = createClient(url || 'https://belum-diatur.supabase.co', key || 'belum-diatur', { auth: {
  // Tautan berisi sesi (konfirmasi email) tidak boleh diam-diam mengganti akun yang sedang masuk.
  detectSessionInUrl: (_url, p) => !!(p.access_token || p.error || p.error_description) && (p.type === 'recovery' || !Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))),
} });

/** Mengambil semua baris, melewati batas 1.000 baris per permintaan. */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    rows.push(...((data as T[]) ?? []));
    if (((data as T[]) ?? []).length < 1000) return rows;
  }
}

export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** Mengubah galat teknis menjadi kalimat yang bisa ditindaklanjuti pengguna. */
export function errorText(e: unknown): string {
  const err = e as { message?: string; code?: string };
  const m = err?.message ?? '';
  if (m.includes('LANGGANAN_HABIS') || err?.code === '42501') return 'Masa aktif sudah habis. Pilih paket untuk mencatat lagi.';
  if (m.includes('BELUM_MASUK') || m.includes('JWT')) return 'Sesi berakhir. Masuk lagi untuk melanjutkan.';
  if (/fetch|network|load failed/i.test(m)) return 'Koneksi terputus. Periksa internet, lalu coba lagi.';
  if (m === 'GAMBAR_RUSAK') return 'Gambar tidak bisa dibaca. Pakai JPG atau PNG.';
  if (m === 'GAMBAR_GAGAL') return 'Foto gagal diunggah. Periksa internet, lalu coba lagi.';
  if (m === 'Invalid login credentials') return 'Email atau kata sandi salah.';
  if (/not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Buka tautan yang kami kirim ke email Anda.';
  if (/already registered/i.test(m)) return 'Email ini sudah terdaftar. Coba masuk.';
  if (/rate limit|security purposes/i.test(m)) return 'Terlalu sering mencoba. Tunggu sebentar, lalu ulangi.';
  if (/different from the old/i.test(m)) return 'Kata sandi baru harus berbeda dari yang lama.';
  if (/password/i.test(m)) return 'Kata sandi minimal 8 karakter.';
  if (err?.code === 'P0001' && m) return m + '.';
  return `Terjadi kendala${err?.code ? ` (kode ${err.code})` : ''}. Coba lagi. Bila tetap gagal, kirim pesan ini ke admin.`;
}
