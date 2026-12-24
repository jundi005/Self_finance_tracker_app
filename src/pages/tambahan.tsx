import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorText, rpc, supabase } from '../lib/supabase.ts';
import { rp } from '../lib/format.ts';
import { dateText, diffDays, dueText, shortDate, toDate, today } from '../lib/dates.ts';
import { toExcel } from '../lib/export.ts';
import { bacaBerkas, KOLOM, olah, tebak, type Kolom, type Peta, type Sel } from '../lib/impor.ts';
import type { Goal, Recurring } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { sum, useData, useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Bar, Card, Empty, Failed, Loading, Money, Pick, Row, Seg, Stat, Toggle, Two } from '../ui/kit.tsx';
import { Do, Grid, Mobile, Page, useForm } from '../ui/shell.tsx';

const KERAP = { weekly: 'Setiap pekan', monthly: 'Setiap bulan', yearly: 'Setiap tahun' }, PER_BULAN = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };
const jadwal = (r: Recurring) => (r.frequency === 'monthly' ? `Setiap tanggal ${r.anchor}` : KERAP[r.frequency]);
const Belum = ({ title }: { title: string }) => <Page title={title} back="/lainnya"><Card><Empty>Fitur ini sedang disiapkan. Coba lagi nanti.</Empty></Card></Page>;

export function Berulang() {
  const d = useData(), form = useForm(), toast = useToast(), { settings } = useAuth();
  if (!d.extra) return <Belum title="Transaksi berulang" />;
  const on = d.recurring.filter((r) => r.is_active), off = d.recurring.filter((r) => !r.is_active), per = (t: Recurring['type']) => Math.round(sum(on.filter((r) => r.type === t), (r) => r.amount * PER_BULAN[r.frequency]));
  const add = <button type="button" className="btn" onClick={() => form.open('berulang')}>Tambah transaksi berulang</button>;
  const act = (r: Recurring, skip: boolean) => async () => { try { const next = await rpc<string>('record_recurring', { p_id: r.id, p_date: r.next_date, p_skip: skip }); await d.reload(); toast(`${skip ? 'Dilewati' : 'Tercatat'}. Berikutnya ${dateText(next, settings.calendar)}.`); } catch (e) { toast(errorText(e), true); } };
  const item = (r: Recurring) => { const due = r.is_active && r.next_date <= today() && (!r.auto || r.next_date < today());
    return <div key={r.id} className="border-line py-1 [&+&]:border-t"><Row label={`Ubah ${r.name}`} title={r.name} sub={`${jadwal(r)}, ${!r.is_active ? 'dihentikan' : `${due ? 'jatuh' : 'berikutnya'} ${shortDate(r.next_date, settings.calendar)}${r.auto ? ', otomatis' : ''}`}`} right={<Money n={r.type === 'income' ? r.amount : -r.amount} />} onClick={() => form.open('berulang', { id: r.id })} />
      {due && <div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm text-warn">{r.auto ? 'Belum tercatat. Periksa rekeningnya.' : `Waktunya dicatat, ${dueText(r.next_date)}`}</span><span className="flex gap-2"><Do className="btn-text px-2 text-sm" confirm={`Lewati ${r.name} kali ini?`} run={act(r, true)}>Lewati</Do><Do className="btn min-h-[44px] px-4 text-[15px]" run={act(r, false)}>Catat</Do></span></div>}</div>; };
  return (
    <Page title="Transaksi berulang" sub="Gaji, kos, cicilan, dan langganan" back="/lainnya" actions={add}>
      {on.length > 0 && <div className="grid grid-cols-2 gap-2.5 lg:gap-5"><Stat label="Masuk rutin per bulan" value={rp(per('income'))} tone="up" /><Stat label="Keluar rutin per bulan" value={rp(per('expense'))} tone="down" /></div>}
      <Card>{on.length ? on.map(item) : <Empty>Belum ada. Tambahkan pemasukan atau pengeluaran yang datang setiap bulan, lalu biarkan Kashari mengingatkan atau mencatatnya.</Empty>}</Card>
      <Mobile>{add}</Mobile>
      {off.length > 0 && <Card title="Dihentikan">{off.map(item)}</Card>}
    </Page>
  );
}

export function Target() {
  const d = useData(), form = useForm(), { settings } = useAuth();
  const q = useQuery(async () => { const { data, error } = await supabase.from('goals').select('*').order('created_at'); if (error) throw error; return data as Goal[]; }, []);
  if (!d.extra) return <Belum title="Target tabungan" />;
  const add = <button type="button" className="btn" onClick={() => form.open('target')}>Tambah target</button>;
  const bulan = (g: Goal) => { if (!g.due_date) return 0; const a = toDate(today()), b = toDate(g.due_date); return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()); };
  return (
    <Page title="Target tabungan" back="/lainnya" actions={add}>
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : q.data.length ? <Grid>{q.data.map((g) => { const left = g.target - g.saved, late = !!g.due_date && diffDays(g.due_date, today()) < 0;
        return <section key={g.id} className="card flex flex-col gap-2"><div className="flex justify-between gap-3"><h2 className="min-w-0 text-base [overflow-wrap:anywhere]">{g.name}</h2><span className="shrink-0 font-semibold">{Math.min(100, Math.floor((g.saved * 100) / g.target))}%</span></div>
          <Bar thick pct={(g.saved * 100) / g.target} name={rp(g.saved)} right={`dari ${rp(g.target)}`} />
          <p className={`text-sm ${left <= 0 ? 'text-up' : late ? 'text-warn' : 'text-body'}`}>{left <= 0 ? 'Tercapai, alhamdulillah.' : !g.due_date ? `Kurang ${rp(left)}` : late ? `Kurang ${rp(left)}, lewat dari ${dateText(g.due_date, settings.calendar)}` : `Sisihkan ${rp(Math.ceil(left / bulan(g) / 1000) * 1000)} per bulan sampai ${dateText(g.due_date, settings.calendar)}`}</p>
          <div className="flex items-center justify-end gap-2"><button type="button" aria-label={`Ubah ${g.name}`} className="btn-text px-2" onClick={() => form.open('target', { id: g.id })}>Ubah</button><button type="button" aria-label={`Tambah tabungan ${g.name}`} className="btn min-h-[44px] px-4 text-[15px]" onClick={() => form.open('target-isi', { id: g.id })}>Isi tabungan</button></div></section>; })}</Grid>
        : <Card><Empty>Belum ada target. Buat satu, misalnya dana darurat, umrah, atau laptop baru.</Empty></Card>}
      <Mobile>{add}</Mobile>
      <p className="muted">Target adalah catatan niat. Mengisinya tidak mengubah saldo rekening Anda.</p>
    </Page>
  );
}

const CONTOH = { name: 'Transaksi', head: ['Tanggal', 'Catatan', 'Kategori', 'Untuk', 'Rekening', 'Masuk', 'Keluar'], rows: [['2026-12-01', 'Gaji Desember', 'Gaji', 'Pribadi', 'Bank', 3500000, null], ['2026-12-02', 'Makan siang', 'Makanan', 'Pribadi', 'Tunai', null, 25000], ['2026-12-03', 'Jual sambal', 'Penjualan', 'Toko Sambal', 'Tunai', 150000, null]] as (string | number | null)[][] };
export function Impor() {
  const d = useData(), toast = useToast(), { active } = useAuth(), pick = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ nama: string; rows: Sel[][]; kepala: number } | null>(null), [peta, setPeta] = useState<Peta>({}), [mode, setMode] = useState<'pisah' | 'satu'>('pisah'), [wallet, setWallet] = useState(d.open[0]?.id ?? ''), [keep, setKeep] = useState(true), [prog, setProg] = useState(0), [done, setDone] = useState<{ masuk: number; lewat: number } | null>(null);
  const hasil = useMemo(() => (file ? olah(file.rows, file.kepala, peta) : null), [file, peta]);
  if (!d.extra) return <Belum title="Impor dari Excel" />;
  const read = async (f?: File) => {
    if (!f) return; setDone(null);
    try { const rows = await bacaBerkas(f), t = tebak(rows); if (rows.length < 2) throw new Error('BERKAS_KOSONG'); setFile({ nama: f.name, rows, kepala: t.kepala }); setPeta(t.peta); setMode(t.peta.nominal !== undefined && t.peta.masuk === undefined && t.peta.keluar === undefined ? 'satu' : 'pisah'); }
    catch (e) { const m = e instanceof Error ? e.message : ''; toast(m === 'BERKAS_BESAR' ? 'Berkas lebih dari 5 MB. Bagi menjadi beberapa berkas.' : m === 'BERKAS_JENIS' ? 'Pakai berkas .xlsx atau .csv. Berkas .xls lama bisa disimpan ulang sebagai .xlsx dari Excel.' : m === 'BERKAS_KOSONG' ? 'Berkas ini tidak berisi data.' : 'Berkas tidak bisa dibaca. Coba simpan ulang dari Excel.', true); }
    finally { if (pick.current) pick.current.value = ''; }
  };
  const cari = (n: string) => d.open.find((w) => w.name.trim().toLowerCase() === n.toLowerCase())?.id;
  const asing = hasil ? [...new Set(hasil.baris.filter((b) => b.rekening && !cari(b.rekening)).map((b) => b.rekening))] : [], perlu = !!hasil && hasil.baris.some((b) => !b.rekening || !cari(b.rekening));
  const kolom = file ? file.rows[file.kepala].map((v, i) => [String(i), `${String(v ?? '').trim() || 'Kolom ' + (i + 1)}`] as [string, string]) : [];
  const pilih = (k: Kolom) => <Pick key={k} label={KOLOM.find((x) => x[0] === k)![1]} value={peta[k] === undefined ? '' : String(peta[k])} onChange={(v) => setPeta({ ...peta, [k]: v === '' ? undefined : Number(v) })} options={[['', 'Tidak ada'], ...kolom]} />;
  const ganti = (m: 'pisah' | 'satu') => { setMode(m); setPeta(m === 'satu' ? { ...peta, masuk: undefined, keluar: undefined } : { ...peta, nominal: undefined, jenis: undefined }); };
  const run = async () => {
    if (!hasil?.baris.length) { toast('Belum ada baris yang bisa diimpor. Periksa pilihan kolomnya.', true); return; } if (perlu && !wallet) { toast('Pilih rekening lebih dulu.', true); return; }
    const kali = new Map<string, number>(), rows = hasil.baris.map((b) => { const w = cari(b.rekening) ?? wallet, key = [b.d, b.t, b.a, w, b.c.toLowerCase(), b.b.toLowerCase(), b.n].join('|'), k = kali.get(key) ?? 0; kali.set(key, k + 1); return { d: b.d, t: b.t, a: b.a, w, c: b.b ? '' : b.c, b: b.b, n: b.n, k }; });
    const r = { masuk: 0, lewat: 0 };
    try { for (let i = 0; i < rows.length; i += 200) { setProg(Math.round((i * 100) / rows.length)); const x = await rpc<{ masuk: number; lewat: number }>('import_transactions', { p_rows: rows.slice(i, i + 200), p_keep: keep }); r.masuk += x.masuk; r.lewat += x.lewat; } setDone(r); setFile(null); }
    catch (e) { toast(`${r.masuk ? `${r.masuk} transaksi sudah masuk, sisanya belum. Ulangi berkas yang sama, yang sudah masuk akan dilewati. ` : ''}${errorText(e)}`, true); }
    finally { setProg(0); await d.reload(); }
  };
  const contoh = <Do className="btn-2" run={() => toExcel('contoh-impor-kashari', [CONTOH]).catch(() => toast('Berkas gagal dibuat. Coba lagi.', true))}>Unduh contoh berkas</Do>;
  const input = <input ref={pick} type="file" accept=".xlsx,.csv,.txt" className="sr-only" tabIndex={-1} aria-label="Pilih berkas Excel atau CSV" onChange={(e) => void read(e.target.files?.[0])} />;
  return (
    <Page title="Impor dari Excel" sub={file?.nama} back="/lainnya" actions={!file && contoh}>
      {input}
      {done && <Card title="Impor selesai"><p className="text-body">{done.masuk} transaksi masuk{done.lewat ? `, ${done.lewat} dilewati karena sudah ada` : ''}.</p><Link to="/transaksi" className="btn-text">Lihat transaksi</Link></Card>}
      {!file ? <Grid>
        <Card title="Pindahkan catatan lama"><p className="mb-3 text-body">Pilih berkas Excel (.xlsx) atau CSV berisi tanggal dan nominal. Kashari menebak kolomnya, lalu Anda memeriksa sebelum disimpan.</p><button type="button" className="btn w-full" disabled={!active} onClick={() => pick.current?.click()}>Pilih berkas</button><div className="mt-2.5 grid lg:hidden">{contoh}</div></Card>
        <Card title="Supaya hasilnya rapi"><ul className="list-inside list-disc text-body [&>li]:py-0.5"><li>Baris pertama berisi judul kolom</li><li>Tanggal ditulis hari lebih dulu, misalnya 31/12/2026</li><li>Nama rekening sama dengan yang ada di Kashari</li><li>Berkas yang sama aman diulang, tidak akan dobel</li></ul></Card>
      </Grid> : <>
        <Grid>
          <Card title="Cocokkan kolom"><div className="flex flex-col gap-3"><Two>{pilih('tanggal')}{pilih('catatan')}</Two><Seg label="Bentuk nominal" value={mode} onChange={ganti} options={[['pisah', 'Dua kolom'], ['satu', 'Satu kolom']]} />{mode === 'pisah' ? <Two>{pilih('masuk')}{pilih('keluar')}</Two> : <Two>{pilih('nominal')}{pilih('jenis')}</Two>}<Two>{pilih('kategori')}{pilih('bisnis')}</Two>{pilih('rekening')}</div></Card>
          <Card title="Rekening dan saldo"><div className="flex flex-col gap-3">{perlu && <Pick label={asing.length ? `Rekening untuk ${asing.slice(0, 3).join(', ')}${asing.length > 3 ? ` dan ${asing.length - 3} lainnya` : ''}` : 'Masukkan ke rekening'} value={wallet} onChange={setWallet} options={d.open.map((w) => [w.id, w.name])} />}<Toggle title="Saldo sekarang sudah benar" sub={keep ? 'Catatan lama masuk ke riwayat, saldo tidak berubah' : 'Saldo rekening ikut bertambah atau berkurang'} on={keep} onChange={setKeep} /></div></Card>
        </Grid>
        <Card title={`${hasil!.baris.length} transaksi siap masuk`}>
          {hasil!.baris.slice(0, 5).map((b, i) => <Row key={i} title={b.n || b.b || b.c} sub={[dateText(b.d), b.b || b.c, b.rekening].filter(Boolean).join(', ')} right={<Money n={b.t === 'income' ? b.a : -b.a} />} />)}
          {hasil!.baris.length > 5 && <p className="muted pt-1">Masuk {rp(sum(hasil!.baris.filter((b) => b.t === 'income'), (b) => b.a))}, keluar {rp(sum(hasil!.baris.filter((b) => b.t === 'expense'), (b) => b.a))}</p>}
          {hasil!.gagal.length > 0 && <p className="pt-2 text-sm text-warn">{hasil!.gagal.length} baris dilewati: {hasil!.gagal.slice(0, 4).map((g) => `baris ${g.no} ${g.sebab}`).join(', ')}{hasil!.gagal.length > 4 ? ', dan lainnya' : ''}.</p>}
        </Card>
        <div className="flex flex-col gap-2.5 lg:flex-row"><Do className="btn" run={run}>{`Impor ${hasil!.baris.length} transaksi`}</Do><button type="button" className="btn-2" onClick={() => setFile(null)}>Pilih berkas lain</button></div>
        {prog > 0 && <p role="status" className="muted">Menyimpan, {prog}%</p>}</>}
    </Page>
  );
}
