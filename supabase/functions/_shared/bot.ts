import { categoryOf, mentions, parse, transaksi, type Parsed } from './parse.ts';
import { monthOf, todayIn } from './kalender.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
export interface Update { update_id: number; message?: { text?: string; chat: { id: number; type: string }; from?: { first_name?: string; username?: string } } }

export const rp = (n: number) => (n < 0 ? '-' : '') + 'Rp' + String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+$)/g, '.');
const HELP = `Contoh pesan:
makan siang 25rb
bensin 20rb pakai Bank
buku 40rb kategori Kebutuhan
masuk 500rb jualan
tarik tunai 200rb dari Bank
hutang ke Hasan 100rb
nabung 50rb umrah
tugas bayar listrik besok
selesai bayar listrik
ide konten reels

saldo, tugas, dan hutang untuk melihat daftarnya
batal untuk membatalkan yang terakhir

Panduan lengkap: https://kashari.web.id/panduan-telegram`;
const EXPIRED = 'Masa aktif akun Anda sudah habis. Buka aplikasi, menu Langganan, untuk memilih paket.';
const DOWN = 'Belum tersimpan karena ada gangguan. Coba kirim lagi sebentar lagi.';

/** Id tetap untuk tiap pesan: bila Telegram mengirim ulang pesan yang sama, tidak tercatat dua kali. */
const kunci = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get('TELEGRAM_BOT_TOKEN') ?? 'sft-telegram';
async function idOf(user: string, update: number) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${kunci}:${user}:${update}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const kapan = (d: string, today: string) => { const n = Math.round((Date.parse(d) - Date.parse(today)) / 864e5); return n === 0 ? 'hari ini' : n === 1 ? 'besok' : n < 0 ? `lewat ${-n} hari` : d.split('-').reverse().map(Number).join('/'); };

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
    const t = await db.from('penitip').select('sisa').eq('user_id', user).gt('sisa', 0), titipan = t.error ? 0 : t.data.reduce((n: number, x: { sisa: number }) => n + Number(x.sisa), 0);
    return `Total saldo ${rp(open.reduce((n: number, x: { balance: number }) => n + Number(x.balance), 0) - titipan)}${titipan ? `, di luar titipan ${rp(titipan)}` : ''}.${left(await budgets())}\n\n${open.map((x: { name: string; balance: number }) => `${x.name}: ${rp(Number(x.balance))}`).join('\n')}`;
  }
  if (!access.data) return EXPIRED;
  const id = await idOf(user, u.update_id);

  const aksi = (jenis: string, isi: Record<string, unknown> = {}) => db.rpc('_bot_aksi', { p_user: user, p_id: id, p_jenis: jenis, p: isi });
  const ingat = (jenis: string) => db.from('telegram_links').update({ last_transaction_id: id, last_kind: jenis }).eq('user_id', user);
  const salah = (m: string) => (/LANGGANAN_HABIS/.test(m) ? EXPIRED : /tidak cukup/.test(m) ? 'Belum dicatat, saldo rekening itu tidak cukup.' : /terkunci/.test(m) ? 'Tabungan itu masih terkunci.' : DOWN);
  if (p.kind === 'daftar') {
    if (p.apa === 'tugas') {
      const { data, error } = await db.from('todos').select('text,due_date,amount').eq('user_id', user).not('is_completed', 'is', true).order('due_date', { nullsFirst: false }).order('created_at').limit(15); if (error) return DOWN;
      return data.length ? `Tugas Anda:\n${data.map((t: { text: string; due_date: string | null; amount: number | null }) => `- ${t.text}${t.amount ? ` ${rp(Number(t.amount))}` : ''}${t.due_date ? `, ${kapan(t.due_date, today)}` : ''}`).join('\n')}\n\nSudah beres? Balas: selesai ${data[0].text}` : 'Tidak ada tugas yang belum selesai.';
    }
    const { data, error } = await db.from('debts').select('type,person_name,remaining_amount,due_date').eq('user_id', user).gt('remaining_amount', 0).order('due_date', { nullsFirst: false }).limit(20); if (error) return DOWN;
    const baris = (t: string) => data.filter((d: { type: string }) => d.type === t).map((d: { person_name: string; remaining_amount: number; due_date: string | null }) => `- ${d.person_name}: ${rp(Number(d.remaining_amount))}${d.due_date ? `, ${kapan(d.due_date, today)}` : ''}`).join('\n');
    return data.length ? [baris('payable') && `Hutang Anda:\n${baris('payable')}`, baris('receivable') && `Piutang Anda:\n${baris('receivable')}`].filter(Boolean).join('\n\n') : 'Tidak ada hutang atau piutang yang belum lunas.';
  }
  if (p.kind === 'selesai') {
    const { data, error } = await aksi('selesai', { text: p.text.slice(0, 200) }); if (error) return salah(error.message);
    if (data.kosong) return `Tugas "${p.text}" tidak ditemukan. Ketik "tugas" untuk melihat daftarnya.`;
    if (data.banyak) return `Ada beberapa yang mirip:\n${data.banyak.map((x: string) => '- ' + x).join('\n')}\n\nTulis namanya lebih lengkap.`;
    return `Selesai: ${data.text}.${data.amount ? `\n\nUntuk mencatat pengeluarannya, kirim: ${data.text} ${rp(Number(data.amount))}` : ''}`;
  }
  if (p.kind === 'todo' || p.kind === 'ide') {
    const row = p.kind === 'todo' ? { id, user_id: user, text: p.text.slice(0, 200), due_date: p.due, ...(p.amount ? { amount: p.amount } : {}) } : { id, user_id: user, title: p.text.slice(0, 200) };
    const { error } = await db.from(p.kind === 'todo' ? 'todos' : 'ideas').upsert(row, { onConflict: 'id', ignoreDuplicates: true }); if (error) return DOWN; await ingat(p.kind);
    if (p.kind === 'ide') return `Ide tersimpan: ${p.text}.`;
    return `Tugas tersimpan: ${p.text}${p.amount ? ` ${rp(p.amount)}` : ''}${p.due ? `, tenggat ${kapan(p.due, today)}` : ''}.`;
  }
  if (p.kind === 'batal') {
    const { data, error } = await aksi('batal'); if (error) return /24 jam/.test(error.message) ? 'Setoran tabungan yang lebih dari 24 jam tidak bisa dibatalkan dari sini.' : salah(error.message);
    if (data.kosong) return 'Tidak ada catatan dari chat yang bisa dibatalkan.'; if (data.hilang) return 'Catatan terakhir sudah tidak ada.';
    return data.jenis === 'todo' ? 'Tugas terakhir dihapus.' : data.jenis === 'ide' ? 'Ide terakhir dihapus.' : 'Catatan terakhir dibatalkan. Saldo dikembalikan.';
  }

  const [w, c, b] = await Promise.all([db.from('wallet_accounts').select('id,name,kind,is_archived').eq('user_id', user).order('created_at'), db.from('finance_categories').select('name').eq('user_id', user), db.from('business_names').select('name').eq('user_id', user)]);
  if (w.error || c.error || b.error) return DOWN;
  type W = { id: string; name: string; kind: string; is_archived: boolean }; const open = (w.data as W[]).filter((x) => !x.is_archived);
  if (!open.length) return 'Belum ada rekening. Buat dulu di aplikasi, lalu kirim lagi.';
  const names = [...open].sort((x, y) => y.name.length - x.name.length), tunai = open.find((x) => x.kind === 'cash') ?? open.find((x) => /^tunai$/i.test(x.name)) ?? open[0], daftar = open.map((x) => x.name).join(', ');
  const pola = (depan: string, nama: string) => new RegExp(`\\s*(?:^|\\b)(?:${depan})\\s+${nama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu');
  /** Mencari "pakai Bank" dan sejenisnya, lalu membuangnya dari kalimat. */
  const cabut = (teks: string, depan: string): [string, W | undefined] => { for (const x of names) { const re = pola(depan, x.name); if (re.test(teks)) return [teks.replace(re, '').replace(/\s+/g, ' ').trim(), x]; } return [teks, undefined]; };

  let t: Parsed = p;
  if (p.kind === 'pindah') {
    let [sisa, ke] = p.tunai ? [p.rest, tunai as W | undefined] : cabut(p.rest, 'ke'), dari: W | undefined; [sisa, dari] = cabut(sisa, 'dari|pakai|pake|lewat|via');
    if (!ke) ke = names.find((x) => x.id !== dari?.id && mentions(sisa, x.name));
    if (p.tunai && !dari) { dari = names.find((x) => x.id !== ke?.id && mentions(sisa, x.name)); const bank = open.filter((x) => x.kind === 'bank'); if (!dari && bank.length === 1) dari = bank[0]; }
    if (dari && ke && dari.id !== ke.id) {
      const { error } = await aksi('pindah', { wallet: dari.id, to: ke.id, amount: p.amount, date: p.date }); if (error) return salah(error.message);
      return `Saldo dipindah: ${rp(p.amount)} dari ${dari.name} ke ${ke.name}. Tidak dihitung sebagai pengeluaran.\n\nSalah catat? Balas: batal`;
    }
    if (!p.longgar) return `Dari rekening mana ke mana? Contoh: ${p.tunai ? 'tarik tunai 200rb dari' : 'pindah 100rb dari'} ${(open.find((x) => x.id !== tunai.id) ?? open[0]).name}${p.tunai ? '' : ' ke ' + tunai.name}\n\nRekening Anda: ${daftar}`;
    t = transaksi(p.amount, msg.text.replace(/\s+/g, ' ').trim().replace(/\s*(rp\.?\s*)?\d[\d.,]*\s*(ribu|rb|k|juta|jt)?(?![\p{L}\d])/iu, ''), today);
  }
  if (p.kind === 'hutang' || p.kind === 'bayar') {
    const aku = p.type === 'payable', masuk = (p.kind === 'hutang') === aku; let [orang, rek] = cabut(p.rest, 'pakai|pake|dari|lewat|via|ke|masuk ke|masuk'); orang = orang.replace(/^[\s,:-]+|[\s,:-]+$/g, ''); orang = orang && orang[0].toUpperCase() + orang.slice(1);
    if (!orang) return `${p.kind === 'hutang' ? 'Dengan siapa' : 'Kepada siapa'}? Contoh: ${p.kind === 'bayar' ? (aku ? 'bayar hutang Hasan 50rb' : 'terima piutang Umar 50rb') : aku ? 'hutang ke Hasan 100rb' : 'piutang Umar 100rb'}`;
    if (p.kind === 'hutang') {
      const { error } = await aksi('hutang', { type: p.type, person: orang, amount: p.amount, wallet: rek?.id ?? null, due: p.due, date: p.date }); if (error) return salah(error.message);
      return `${aku ? 'Hutang ke' : 'Piutang'} ${orang} tercatat: ${rp(p.amount)}${p.due ? `, jatuh tempo ${kapan(p.due, today)}` : ''}. ${rek ? `Uangnya ${masuk ? 'masuk ke' : 'keluar dari'} ${rek.name}.` : `Saldo tidak berubah. Bila uangnya ${masuk ? 'masuk ke' : 'diambil dari'} rekening, tambahkan "${masuk ? 'ke' : 'dari'} ${tunai.name}".`}\n\nSalah catat? Balas: batal`;
    }
    rek ??= tunai; const { data, error } = await aksi('bayar', { type: p.type, person: orang, amount: p.amount, wallet: rek.id, date: p.date }); if (error) return salah(error.message);
    if (data.kosong) return `Tidak ada ${aku ? 'hutang ke' : 'piutang dari'} ${orang} yang belum lunas. Ketik "hutang" untuk melihat daftarnya.`; if (data.lebih) return `Sisa ${aku ? 'hutang ke' : 'piutang'} ${data.person} hanya ${rp(Number(data.lebih))}. Belum dicatat.`;
    if (data.person === undefined) return 'Pembayaran itu sudah tercatat.';
    return `${aku ? 'Pembayaran hutang ke' : 'Pembayaran piutang dari'} ${data.person} tercatat: ${rp(p.amount)}, ${aku ? 'dari' : 'ke'} ${rek.name}. ${Number(data.sisa) > 0 ? `Sisa ${rp(Number(data.sisa))}.` : 'Lunas, alhamdulillah.'}\n\nSalah catat? Balas: batal`;
  }
  if (p.kind === 'tabung') {
    const g = await db.from('goals').select('id,name').eq('user_id', user).order('created_at'); if (g.error) return DOWN; if (!g.data.length) return 'Belum ada tabungan. Buat dulu di aplikasi, menu Tabungan.';
    const [sisa, rek] = cabut(p.rest, 'dari|pakai|pake|lewat|via'), tujuan = (g.data as { id: string; name: string }[]).sort((x, y) => y.name.length - x.name.length).find((x) => mentions(sisa, x.name) || (sisa.length >= 3 && mentions(x.name, sisa))) ?? (g.data.length === 1 && !sisa ? g.data[0] : null);
    if (!tujuan) return `Untuk tabungan yang mana? Contoh: nabung 50rb ${g.data[0].name}\n\nTabungan Anda: ${g.data.map((x: { name: string }) => x.name).join(', ')}`;
    const { error } = await aksi('tabung', { goal: tujuan.id, wallet: (rek ?? tunai).id, amount: p.amount }); if (error) return salah(error.message);
    return `Masuk tabungan ${tujuan.name}: ${rp(p.amount)} dari ${(rek ?? tunai).name}. Uangnya sudah terpisah dari saldo.\n\nSalah catat? Balas: batal`;
  }
  if (t.kind !== 'transaksi') return DOWN;
  const cats = [...new Set((c.data as { name: string }[]).map((x) => x.name))], named = names.find((x) => mentions(t.note, x.name)), wallet = named ?? tunai; let note = named ? cabut(t.note, 'pakai|pake|dari|lewat|via|ke')[0] : t.note;
  // "kategori Kebutuhan" atau "budget Kebutuhan" memilih kategori secara tegas.
  const minta = note.match(/\s*(?:^|\b)(?:kategori|budget|anggaran)\s+(.+)$/i); let pilihan: string | undefined;
  if (minta && t.type === 'expense') { pilihan = [...cats].sort((x, y) => y.length - x.length).find((x) => minta[1].toLowerCase().startsWith(x.toLowerCase())); if (!pilihan) return `Kategori "${minta[1]}" belum ada, belum saya catat.\n\nKategori Anda: ${cats.join(', ')}`; note = note.replace(minta[0], ' ' + minta[1].slice(pilihan.length)).replace(/\s+/g, ' ').trim(); }
  const business = (b.data as { name: string }[]).map((x) => x.name).sort((x, y) => y.length - x.length).find((x) => mentions(note, x)), category = business && !pilihan ? null : pilihan ?? categoryOf(note, t.type, cats);
  const { error } = await db.rpc('_save_transaction', { p_user: user, p_id: id, p_date: t.date, p_type: t.type, p_amount: t.amount, p_wallet: wallet.id, p_category: category, p_business: category ? null : business ?? null, p_notes: note, p_edit: false });
  if (error) return /LANGGANAN_HABIS/.test(error.message) ? EXPIRED : DOWN;
  await ingat('transaksi'); const gaji = category === 'Gaji' ? await aksi('gaji') : null, disisihkan = Number(gaji?.data?.tabung ?? 0);
  const rest = t.type === 'expense' && category ? left(await budgets(category), category + ' ') : '';
  return `Tercatat sebagai ${t.type === 'income' ? 'pemasukan' : 'pengeluaran'}${t.date === today ? '' : ' kemarin'}: ${note ? note + ', ' : ''}${rp(t.amount)}. ${category ? 'Kategori ' + category : 'Bisnis ' + business}, rekening ${wallet.name}.${rest}${disisihkan > 0 ? ` ${rp(disisihkan)} otomatis masuk tabungan.` : ''}\n\nSalah catat? Balas: batal`;
}

export async function send(token: string, chat: string | number, text: string) {
  return await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) });
}
/** Perbandingan rahasia dengan waktu tetap. */
export async function same(a: string | null, b: string | undefined) {
  if (!a || !b) return false; const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); const [x, y] = [await h(a), await h(b)]; let d = 0; x.forEach((v, i) => (d |= v ^ y[i])); return d === 0;
}
