import { afterEach, describe, expect, it, vi } from 'vitest';
import { amounts, categoryOf, dueOf, parse } from '../supabase/functions/_shared/parse.ts';
import { monthOf, todayIn } from '../supabase/functions/_shared/kalender.ts';
import { addDays, dayNumber, dueText, hijri, monday, monthShort, shortDate, yearStart, periodOf, shiftPeriod, today } from '../src/lib/dates.ts';
import { digits, rp, short, signed, waLabel, waLink, withDots } from '../src/lib/format.ts';
import { isDue, logDate, scheduleText, type Routine } from '../src/lib/routines.ts';

const T = '2026-12-23'; // Rabu
const trx = (s: string) => { const p = parse(s, T); return p.kind === 'transaksi' ? [p.type, p.amount, p.note, p.date] : p.kind; };
afterEach(() => vi.useRealTimers());

describe('pesan Telegram', () => {
  it.each([
    ['Makan siang 25rb', ['expense', 25000, 'Makan siang', T]], ['kopi 20.000', ['expense', 20000, 'Kopi', T]], ['kopi 20,000', ['expense', 20000, 'Kopi', T]],
    ['sewa 1,5jt', ['expense', 1500000, 'Sewa', T]], ['sewa 1.5 juta', ['expense', 1500000, 'Sewa', T]], ['laptop 1.500rb', ['expense', 1500000, 'Laptop', T]],
    ['bensin Rp 20.000', ['expense', 20000, 'Bensin', T]], ['parkir rp2000', ['expense', 2000, 'Parkir', T]], ['snack 15k', ['expense', 15000, 'Snack', T]],
    ['makan 25000', ['expense', 25000, 'Makan', T]], ['beli 2 kopi 30rb', ['expense', 30000, 'Beli 2 kopi', T]], ['iuran 2026 50rb', ['expense', 50000, 'Iuran 2026', T]],
    ['masuk 500rb jualan', ['income', 500000, 'Jualan', T]], ['gaji 3jt', ['income', 3000000, 'Gaji', T]], ['gaji karyawan 1jt', ['expense', 1000000, 'Gaji karyawan', T]],
    ['kemarin makan 12rb', ['expense', 12000, 'Makan', '2026-12-22']], ['25rb', ['expense', 25000, '', T]], ['1.250.000 kontrakan', ['expense', 1250000, 'Kontrakan', T]],
  ])('%s', (s, want) => expect(trx(s)).toEqual(want));
  it.each(['makan 25', 'halo', 'makan 1,5', 'kopi 10rb roti 5rb', 'makan 0rb', 'bayar 20.00', 'beli 3000 dan 4000'])('bertanya, tidak menebak: %s', (s) => expect(trx(s)).toBe('tanya'));
  it('perintah', () => {
    expect(parse('Saldo', T).kind).toBe('saldo'); expect(parse('/saldo@bot_saya', T).kind).toBe('saldo'); expect(parse('batal', T).kind).toBe('batal');
    expect(parse('/start abc123', T)).toEqual({ kind: 'mulai', code: 'abc123' }); expect(parse('/start', T).kind).toBe('bantuan');
    expect(parse('todo: kirim proposal besok', T)).toEqual({ kind: 'todo', text: 'kirim proposal', due: '2026-12-24', amount: null });
    expect(parse('ide: konten 25rb', T)).toEqual({ kind: 'ide', text: 'konten 25rb' }); expect(parse('todo:', T).kind).toBe('tanya');
  });
  it('tenggat', () => {
    expect(dueOf('rapat senin', T)).toEqual({ text: 'rapat', due: '2026-12-28' }); expect(dueOf('bayar tanggal 5', T)).toEqual({ text: 'bayar', due: '2027-01-05' });
    expect(dueOf('rapat rabu', T).due).toBe('2026-12-30'); expect(dueOf('lusa', T)).toEqual({ text: 'lusa', due: null }); expect(dueOf('bahas besok pagi', T).due).toBe(null);
  });
  it('kategori', () => {
    const own = ['Jajan', 'Kebutuhan', 'Transport', 'Sedekah', 'Lain-lain', 'Anak'];
    expect(categoryOf('Makan siang', 'expense', own)).toBe('Jajan'); expect(categoryOf('Bensin', 'expense', own)).toBe('Transport'); expect(categoryOf('Baju anak', 'expense', own)).toBe('Anak');
    expect(categoryOf('Entah', 'expense', own)).toBe('Lain-lain'); expect(categoryOf('Makan', 'expense', ['Dapur'])).toBe('Lain-lain'); expect(categoryOf('Gaji', 'income', own)).toBe('Gaji');
  });
  it('angka menempel pada huruf bukan nominal', () => expect(amounts('kelas 7b dan covid19')).toEqual([]));
});

describe('tanggal', () => {
  it('awal tahun tidak mundur sehari', () => { vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 1, 1, 0)); expect(today()).toBe('2027-01-01'); expect(periodOf(today(), 'gregorian').label).toBe('Januari 2027'); expect(dueText('2027-01-02')).toBe('besok'); });
  it('zona waktu bot', () => { const n = new Date('2026-12-31T17:30:00Z'); expect(todayIn('Asia/Jakarta', n)).toBe('2027-01-01'); expect(todayIn('Asia/Jayapura', new Date('2026-12-31T15:30:00Z'))).toBe('2027-01-01'); expect(todayIn('Asia/Jakarta', new Date('2026-12-31T15:30:00Z'))).toBe('2026-12-31'); });
  it('bulan Hijriah tidak rancu', () => {
    const p = periodOf('2026-10-01', 'hijri'); let q = periodOf(yearStart('2026-12-23', 'hijri'), 'hijri'); const names = new Set<string>();
    for (let i = 0; i < 12; i++) { names.add(monthShort(q.start, 'hijri')); q = shiftPeriod(q, 1); }
    expect(names.size).toBe(12); expect(shortDate(p.start, 'hijri')).toBe('1 Rabiul Akhir'.replace('Akhir', p.label.includes('Akhir') ? 'Akhir' : 'Awal')); expect(dayNumber('2026-12-23', 'hijri')).toBe(14);
    expect(hijri(yearStart('2026-12-23', 'hijri'))).toEqual({ day: 1, month: 1, year: 1448 }); expect(yearStart('2026-12-23', 'gregorian')).toBe('2026-01-01');
  });
  it('Senin', () => { expect(monday('2026-12-27')).toBe('2026-12-21'); expect(monday('2026-12-21')).toBe('2026-12-21'); });
  it('bulan Hijriah utuh dan sama antara aplikasi dan bot, 6 tahun', () => {
    let p = periodOf('2024-07-10', 'hijri');
    for (let i = 0; i < 74; i++) {
      const n = periodOf(addDays(p.end, 1), 'hijri'); expect(hijri(p.start).day).toBe(1); expect(hijri(n.start).day).toBe(1); expect(n.start).toBe(addDays(p.end, 1)); expect(shiftPeriod(n, -1)).toEqual(p);
      const b = monthOf(addDays(p.start, 15), 'hijri'); expect([b.month, b.year, b.start]).toEqual([p.month, p.year, p.start]); p = n;
    }
  });
});

describe('format dan rutinitas', () => {
  it('rupiah', () => { expect(rp(1234567)).toBe('Rp1.234.567'); expect(signed(-5000)).toBe('−Rp5.000'); expect(signed(0)).toBe('Rp0'); expect(digits('Rp 1.200')).toBe('1200'); expect(digits('007')).toBe('7'); expect(withDots('1200000')).toBe('1.200.000'); expect(short(1500000)).toBe('1,5 jt'); expect(short(20000)).toBe('20 rb'); });
  it('WhatsApp', () => { expect(waLabel('082134342089')).toBe('0821 3434 2089'); expect(waLink('0821 3434 2089', 'a b')).toBe('https://wa.me/6282134342089?text=a%20b'); });
  const r = (x: Partial<Routine>): Routine => ({ id: '1', name: 'x', frequency: 'daily', days: null, day_of_month: null, time: null, remind: true, is_active: true, ...x });
  it('jatuh tempo rutinitas', () => {
    expect(isDue(r({ frequency: 'monthly', day_of_month: 31 }), '2027-02-28')).toBe(true); expect(isDue(r({ frequency: 'monthly', day_of_month: 31 }), '2027-02-27')).toBe(false);
    expect(isDue(r({ frequency: 'weekly', days: [0, 3] }), T)).toBe(true); expect(isDue(r({ frequency: 'weekly', days: [0] }), T)).toBe(false);
    expect(logDate(r({ frequency: 'weekly' }), T)).toBe('2026-12-21'); expect(logDate(r({ frequency: 'monthly' }), T)).toBe('2026-12-01'); expect(scheduleText(r({ frequency: 'weekly', days: [0, 1] }))).toBe('Sen, Ahd');
  });
});

describe('impor', async () => {
  const { bacaCsv, nominal, olah, tanggal, tebak } = await import('../src/lib/impor.ts');
  it('membaca tanggal', () => {
    for (const [a, b] of [['31/12/2026', '2026-12-31'], ['2026-01-05', '2026-01-05'], ['5 Januari 2026', '2026-01-05'], ['Senin, 5 Agu 26', '2026-08-05'], ['05-12-26 10:33', '2026-12-05'], ['31/02/2026', null], ['abc', null], ['', null]] as const) expect(tanggal(a)).toBe(b);
    expect(tanggal(46022)).toBe('2025-12-31'); expect(tanggal(new Date('2026-03-01T00:00:00Z'))).toBe('2026-03-01');
  });
  it('membaca nominal', () => {
    for (const [a, b] of [['Rp25.000', 25000], ['25.000,00', 25000], ['25,000.00', 25000], ['1.250.000', 1250000], ['-Rp 5.000', -5000], ['(7.500)', -7500], [25000, 25000], ['12.500,50', 12501], ['gratis', null], ['', null], ['Rp 1.000,-', 1000]] as const) expect(nominal(a), String(a)).toBe(b);
  });
  it('menebak kolom ekspor sendiri dan mutasi bank', () => {
    const a = [['Laporan'], ['Tanggal', 'Catatan', 'Kategori', 'Untuk', 'Rekening', 'Masuk', 'Keluar'], ['2026-12-01', 'Gaji', 'Gaji', 'Pribadi', 'Bank', 100, null], ['2026-12-02', 'Es', 'Jajan', 'Toko', 'Tunai', null, 5000], [null], ['x', 'y', '', '', '', 1, null]];
    const t = tebak(a); expect(t.kepala).toBe(1); const h = olah(a, 1, t.peta);
    expect(h.baris).toEqual([{ d: '2026-12-01', t: 'income', a: 100, c: 'Gaji', b: '', n: 'Gaji', rekening: 'Bank' }, { d: '2026-12-02', t: 'expense', a: 5000, c: 'Jajan', b: 'Toko', n: 'Es', rekening: 'Tunai' }]); expect(h.gagal).toEqual([{ no: 6, sebab: 'tanggal tidak terbaca' }]);
    const b = bacaCsv('Tanggal;Keterangan;Jumlah\r\n01/12/2026;"Beli; roti";-15.000\r\n02/12/2026;Transfer;200.000\r\n'), p = tebak(b);
    expect(olah(b, 0, p.peta).baris.map((x) => [x.t, x.a, x.n])).toEqual([['expense', 15000, 'Beli; roti'], ['income', 200000, 'Transfer']]);
  });
});

import { pecahNama, rincian } from '../src/lib/titipan.ts';
it('titipan: daftar nama tempelan dirapikan', () => { expect(pecahNama('1. Ahmad\n2) Dewi, Fajar\n\nahmad\n')).toEqual(['Ahmad', 'Dewi', 'Fajar']); });
it('titipan: rincian meringkas catatan lama dan menyebut talangan', () => {
  const p = { id: 'x', nama: 'Ahmad', kelompok: '', wa: '', arsip: false, terima: 500000, pakai: 550000, kembali: 0, sisa: -50000, terakhir: null };
  const t = rincian(p, [{ id: '1', penitip_id: 'x', jenis: 'pakai', jumlah: 50000, wallet_account_id: null, date: '2026-12-28', catatan: 'beli buku', created_at: '' }], (d) => d.slice(8) + ' Des', '28 Desember 2026');
  expect(t).toContain('*Diterima*\nSebelumnya: Rp500.000'); expect(t).toContain('Sebelumnya: Rp500.000\n28 Des, beli buku: Rp50.000'); expect(t).toContain('*Kurang: Rp50.000*');
});
