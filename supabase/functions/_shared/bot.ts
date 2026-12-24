import { categoryOf, mentions, parse } from './parse.ts';
import { monthOf, todayIn } from './kalender.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
export interface Update { update_id: number; message?: { text?: string; chat: { id: number; type: string }; from?: { first_name?: string; username?: string } } }

export const rp = (n: number) => (n < 0 ? '-' : '') + 'Rp' + String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+$)/g, '.');
const HELP = 'Contoh pesan:\nmakan siang 25rb\nmasuk 500rb jualan\nbensin 20rb pakai Bank\ntodo: kirim proposal besok\nide: konten reels\nsaldo\nbatal (membatalkan catatan terakhir dari chat)';
const EXPIRED = 'Masa aktif akun Anda sudah habis. Buka aplikasi, menu Langganan, untuk memilih paket.';
const DOWN = 'Belum tersimpan karena ada gangguan. Coba kirim lagi sebentar lagi.';

/** Id tetap untuk tiap pesan: bila Telegram mengirim ulang pesan yang sama, tidak tercatat dua kali. */
const kunci = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get('TELEGRAM_BOT_TOKEN') ?? 'sft-telegram';
async function idOf(user: string, update: number) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${kunci}:${user}:${update}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Mengolah satu pesan dan mengembalikan balasannya. Teks balasan dikirim tanpa format HTML. */
export async function answer(db: Db, u: Update, now = new Date()): Promise<string | null> {
  const msg = u.message; if (!msg || msg.chat.type !== 'private') return null;
  if (!msg.text) return 'Kirim dalam bentuk teks ya.\n\n' + HELP;
  if (msg.text.length > 500) return 'Pesannya terlalu panjang. Kirim satu catatan per pesan.';
  const chat = String(msg.chat.id), first = parse(msg.text, todayIn('Asia/Jakarta', now));
  if (first.kind === 'mulai') {
    const { data, error } = await db.rpc('_telegram_link', { p_code: first.code, p_chat: chat, p_name: (msg.from?.first_name ?? msg.from?.username ?? '').slice(0, 60) });
    if (error) return /CHAT_TERPAKAI/.test(error.message) ? 'Telegram ini sudah terhubung ke akun Kashari lain. Putuskan dulu dari aplikasi, menu Telegram.' : DOWN;
    return data ? 'Telegram terhubung. Sekarang Anda bisa mencatat dari sini.\n\n' + HELP : 'Tautan sudah tidak berlaku. Buka aplikasi, menu Telegram, lalu tekan Hubungkan Telegram lagi.';
  }
  const link = await db.from('telegram_links').select('user_id,last_transaction_id').eq('chat_id', chat).maybeSingle();
  if (link.error) return DOWN;
  if (!link.data) return 'Akun Anda belum terhubung. Buka aplikasi, menu Telegram, lalu tekan Hubungkan Telegram.';
  const user = link.data.user_id as string;
  const [set, access] = await Promise.all([db.from('user_settings').select('timezone,calendar').eq('user_id', user).maybeSingle(), db.rpc('_has_access', { p_user: user })]);
  if (set.error || access.error) return DOWN;
  const calendar = set.data?.calendar ?? 'gregorian', today = todayIn(set.data?.timezone ?? 'Asia/Jakarta', now), p = parse(msg.text, today), period = monthOf(today, calendar);
  if (p.kind === 'bantuan' || p.kind === 'mulai') return HELP;
  if (p.kind === 'tanya') return p.reason;

  const budgets = async (category?: string) => {
    const [b, c] = await Promise.all([db.from('monthly_budgets').select('category_id,amount').eq('user_id', user).gt('amount', 0).eq('month', period.month).eq('year', period.year).eq('calendar_type', calendar), db.from('finance_categories').select('id,name').eq('user_id', user)]);
    const rows = (b.data ?? []).map((x: { category_id: string; amount: number }) => ({ name: c.data?.find((y: { id: string }) => y.id === x.category_id)?.name as string, amount: Number(x.amount) })).filter((x: { name: string }) => x.name && (!category || x.name === category));
    if (!rows.length) return null;
    let used = 0;
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('finance_records').select('amount').eq('user_id', user).eq('type', 'expense').in('category', rows.map((x: { name: string }) => x.name)).gte('date', period.start).lte('date', today).order('id').range(from, from + 999);
      if (error) return null;
      for (const r of data) used += Number(r.amount); if (data.length < 1000) break;
    }
    return rows.reduce((n: number, x: { amount: number }) => n + x.amount, 0) - used;
  };
  const left = (n: number | null, name = '') => (n === null ? '' : n < 0 ? ` Budget ${name}lewat ${rp(-n)}.` : ` Sisa budget ${name}${rp(n)}.`);

  if (p.kind === 'saldo') {
    const w = await db.from('wallet_accounts').select('name,balance,is_archived').eq('user_id', user).order('created_at'); if (w.error) return DOWN;
    const open = w.data.filter((x: { is_archived: boolean }) => !x.is_archived); if (!open.length) return 'Belum ada rekening. Buat dulu di aplikasi.';
    return `Total saldo ${rp(open.reduce((n: number, x: { balance: number }) => n + Number(x.balance), 0))}.${left(await budgets())}\n\n${open.map((x: { name: string; balance: number }) => `${x.name}: ${rp(Number(x.balance))}`).join('\n')}`;
  }
  if (!access.data) return EXPIRED;
  const id = await idOf(user, u.update_id);

  if (p.kind === 'todo' || p.kind === 'ide') {
    const row = p.kind === 'todo' ? { id, user_id: user, text: p.text.slice(0, 200), due_date: p.due } : { id, user_id: user, title: p.text.slice(0, 200) };
    const { error } = await db.from(p.kind === 'todo' ? 'todos' : 'ideas').upsert(row, { onConflict: 'id', ignoreDuplicates: true }); if (error) return DOWN;
    if (p.kind === 'ide') return `Ide tersimpan: ${p.text}.`;
    const n = p.due ? Math.round((Date.parse(p.due) - Date.parse(today)) / 864e5) : 0;
    return `Tugas tersimpan: ${p.text}${p.due ? `, tenggat ${n === 0 ? 'hari ini' : n === 1 ? 'besok' : p.due.split('-').reverse().map(Number).join('/')}` : ''}.`;
  }
  if (p.kind === 'batal') {
    if (!link.data.last_transaction_id) return 'Tidak ada catatan dari chat yang bisa dibatalkan.';
    const { error } = await db.rpc('_delete_transaction', { p_user: user, p_id: link.data.last_transaction_id });
    if (error && !/tidak ditemukan/.test(error.message)) return DOWN;
    await db.from('telegram_links').update({ last_transaction_id: null }).eq('user_id', user);
    return error ? 'Catatan terakhir sudah tidak ada.' : 'Catatan terakhir dibatalkan. Saldo dikembalikan.';
  }

  const [w, c, b] = await Promise.all([db.from('wallet_accounts').select('id,name,kind,is_archived').eq('user_id', user).order('created_at'), db.from('finance_categories').select('name').eq('user_id', user), db.from('business_names').select('name').eq('user_id', user)]);
  if (w.error || c.error || b.error) return DOWN;
  type W = { id: string; name: string; kind: string; is_archived: boolean }; const open = (w.data as W[]).filter((x) => !x.is_archived);
  if (!open.length) return 'Belum ada rekening. Buat dulu di aplikasi, lalu kirim lagi.';
  const names = [...open].sort((x, y) => y.name.length - x.name.length), named = names.find((x) => mentions(p.note, x.name)), wallet = named ?? open.find((x) => x.kind === 'cash') ?? open.find((x) => /^tunai$/i.test(x.name)) ?? open[0];
  let note = p.note;
  if (named) note = note.replace(new RegExp(`\\s*\\b(?:pakai|pake|dari|lewat|via|ke)\\s+${named.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu'), '').trim();
  const business = (b.data as { name: string }[]).map((x) => x.name).sort((x, y) => y.length - x.length).find((x) => mentions(note, x)), category = business ? null : categoryOf(note, p.type, (c.data as { name: string }[]).map((x) => x.name));
  const { error } = await db.rpc('_save_transaction', { p_user: user, p_id: id, p_date: p.date, p_type: p.type, p_amount: p.amount, p_wallet: wallet.id, p_category: category, p_business: business ?? null, p_notes: note, p_edit: false });
  if (error) return /LANGGANAN_HABIS/.test(error.message) ? EXPIRED : DOWN;
  await db.from('telegram_links').update({ last_transaction_id: id }).eq('user_id', user);
  const rest = p.type === 'expense' && category ? left(await budgets(category), category + ' ') : '';
  return `Tercatat sebagai ${p.type === 'income' ? 'pemasukan' : 'pengeluaran'}${p.date === today ? '' : ' kemarin'}: ${note ? note + ', ' : ''}${rp(p.amount)}. ${business ? 'Bisnis ' + business : 'Kategori ' + category}, rekening ${wallet.name}.${rest}\n\nSalah catat? Balas: batal`;
}

export async function send(token: string, chat: string | number, text: string) {
  return await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) });
}
/** Perbandingan rahasia dengan waktu tetap. */
export async function same(a: string | null, b: string | undefined) {
  if (!a || !b) return false; const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); const [x, y] = [await h(a), await h(b)]; let d = 0; x.forEach((v, i) => (d |= v ^ y[i])); return d === 0;
}
