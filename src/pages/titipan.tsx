import { useEffect, useId, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { rpc, supabase } from '../lib/supabase.ts';
import { newId, rp, waLink } from '../lib/format.ts';
import { dateText, dayLabel, shortDate, today } from '../lib/dates.ts';
import { JENIS, pecahNama, rincian, sebutan } from '../lib/titipan.ts';
import type { JenisTitipan, Penitip, Titipan } from '../types.ts';
import { useAuth } from '../state/auth.tsx';
import { sum, useData, useQuery } from '../state/data.tsx';
import { Amount, Card, Centang, Empty, Failed, Field, Icon, Loading, Money, Pick, Row, Seg, Two } from '../ui/kit.tsx';
import { need, Sheet } from '../ui/forms.tsx';
import { Mobile, Page, useForm } from '../ui/shell.tsx';

const Belum = () => <Page title="Titipan" back="/lainnya"><Card><Empty>Fitur ini sedang disiapkan. Coba lagi nanti.</Empty></Card></Page>;
const PILIHAN = Object.entries(JENIS) as [JenisTitipan, string][];
const useNama = () => (useData().penitip ?? []).filter((p) => !p.arsip);
const kelompokOf = (p: Penitip[]) => [...new Set(p.map((x) => x.kelompok).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-sm font-semibold ${on ? 'border-accent bg-active text-ink' : 'border-line bg-card text-body'}`}>{children}</button>;
const Saring = ({ list, value, onChange }: { list: string[]; value: string; onChange: (v: string) => void }) => list.length ? <div role="group" aria-label="Kelompok" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0"><Chip on={!value} onClick={() => onChange('')}>Semua</Chip>{list.map((k) => <Chip key={k} on={value === k} onClick={() => onChange(k)}>{k}</Chip>)}</div> : null;

export function DaftarTitipan() {
  const d = useData(), form = useForm(), { settings } = useAuth(), semua = useNama(); const [s, setS] = useState(''), [k, setK] = useState(''), [batas, setBatas] = useState(60);
  if (!d.penitip) return <Belum />;
  const kel = kelompokOf(semua), pilih = kel.includes(k) ? k : '', list = semua.filter((p) => (!pilih || p.kelompok === pilih) && p.nama.toLowerCase().includes(s.trim().toLowerCase())).sort((a, b) => (b.terakhir ?? '').localeCompare(a.terakhir ?? '') || a.nama.localeCompare(b.nama));
  const talang = -sum(semua, (p) => Math.min(0, Number(p.sisa))), pegang = semua.filter((p) => Number(p.sisa) > 0).length;
  const catat = <button type="button" className="btn" onClick={() => form.open('titipan')}>Catat</button>, banyak = semua.length > 1 && <button type="button" className="btn-2" onClick={() => form.open('titipan-banyak', pilih ? { jenis: pilih } : {})}>Catat sekaligus</button>, tambah = <button type="button" className="btn-text self-start text-sm" onClick={() => form.open('penitip-banyak')}>Tambah banyak nama sekaligus</button>;
  return (
    <Page title="Titipan" back="/lainnya" actions={<>{banyak}{catat}</>}>
      {semua.length > 0 && <section className="rounded-[20px] bg-hero px-[18px] py-4 lg:p-[22px]"><div className="text-sm text-[#ede9fe]">Titipan yang Anda pegang</div><div className="text-[30px] font-bold leading-10">{rp(d.titipan)}</div><div className="text-sm text-[#ede9fe]">{pegang ? `Dari ${pegang} nama, tidak dihitung sebagai uang Anda` : 'Tidak ada titipan yang tersisa'}{talang > 0 && `. Anda menalangi ${rp(talang)}`}</div></section>}
      {d.titipan > 0 && d.saldo < 0 && <section className="card border border-warn/40"><h2 className="font-semibold text-warn">Titipan terpakai {rp(-d.saldo)}</h2><p className="mt-1 text-body">Isi semua rekening {rp(d.saldo + d.titipan)}, sedangkan titipan orang lain {rp(d.titipan)}.</p></section>}
      <Mobile>{catat}{banyak}</Mobile>
      {semua.length === 0 ? <Card><Empty>Catat uang orang lain yang sedang Anda pegang, misalnya titip belanja, iuran, atau uang acara. Uangnya boleh bercampur di rekening Anda, sisanya tetap jelas.</Empty>{tambah}</Card> : <>
        {semua.length > 6 && <input type="search" aria-label="Cari nama" placeholder="Cari nama" value={s} onChange={(e) => setS(e.target.value)} className="field" />}
        <Saring list={kel} value={pilih} onChange={setK} />
        <section className="card !py-1">{list.length ? list.slice(0, batas).map((p) => { const n = Number(p.sisa); return <Link key={p.id} to={`/titipan/${p.id}`} className="flex min-h-[60px] items-center gap-3 border-line py-2 text-ink [&+&]:border-t"><span className="min-w-0 flex-1"><span className="block [overflow-wrap:anywhere]">{p.nama}</span><span className="muted block truncate">{[p.kelompok, p.terakhir ? shortDate(p.terakhir, settings.calendar) : p.kelompok ? 'belum ada catatan' : 'Belum ada catatan'].filter(Boolean).join(', ')}</span></span><span className="shrink-0 text-right"><span className={`block font-semibold ${n < 0 ? 'text-warn' : n ? '' : 'text-muted'}`}>{rp(Math.abs(n))}</span>{n < 0 && <span className="muted block">Anda talangi</span>}</span><span className="text-muted"><Icon name="next" size={18} /></span></Link>; }) : <Empty>Tidak ada nama yang cocok.</Empty>}</section>
        {list.length > batas && <button type="button" className="btn-2" onClick={() => setBatas(batas + 60)}>Tampilkan lebih banyak</button>}{tambah}</>}
    </Page>
  );
}

export function DetailTitipan() {
  const { id } = useParams(), d = useData(), form = useForm(), { settings } = useAuth(), [n, setN] = useState(30), p = d.penitip?.find((x) => x.id === id);
  const q = useQuery(async () => { const { data, error } = await supabase.from('titipan').select('id,penitip_id,jenis,jumlah,wallet_account_id,date,catatan,created_at').eq('penitip_id', id).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(n + 1); if (error) throw error; return data as Titipan[]; }, [id, n]);
  if (!d.penitip) return <Belum />;
  if (!p || p.arsip) return <Navigate to="/titipan" replace />;
  const sisa = Number(p.sisa), list = q.data?.slice(0, n) ?? [], ubah = <button type="button" className="btn-2" onClick={() => form.open('penitip', { id: p.id })}>Ubah nama</button>;
  const teks = list.length ? rincian(p, list, (x) => shortDate(x, settings.calendar), dateText(today(), settings.calendar)) : '', wa = teks && <a className="btn-2" target="_blank" rel="noopener noreferrer" href={waLink(p.wa, teks)}>Kirim rincian ke WhatsApp</a>;
  return (
    <Page title={p.nama} sub={p.kelompok || undefined} back="/titipan" actions={<>{ubah}{wa}</>}>
      <section className="rounded-[20px] bg-hero px-[18px] py-4 lg:p-[22px]"><div className="text-sm text-[#ede9fe]">{sisa < 0 ? 'Anda talangi' : 'Sisa titipan'}</div><div className="text-[30px] font-bold leading-10">{rp(Math.abs(sisa))}</div><div className="text-sm text-[#ede9fe]">Diterima {rp(p.terima)}, terpakai {rp(p.pakai)}{Number(p.kembali) > 0 && `, dikembalikan ${rp(p.kembali)}`}</div></section>
      <div className="grid grid-cols-3 gap-2 lg:max-w-[560px]">{PILIHAN.map(([j, t]) => <button key={j} type="button" disabled={j === 'kembali' && sisa <= 0} className={`${j === 'terima' ? 'btn' : 'btn-2'} px-1 text-[15px]`} onClick={() => form.open('titipan', { id: p.id, arah: j })}>{t}</button>)}</div>
      <Card title="Riwayat">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : list.length ? <>{list.map((x) => <Row key={x.id} label={`Ubah catatan ${x.catatan || JENIS[x.jenis]}`} title={x.catatan || (x.jenis === 'terima' ? 'Terima titipan' : x.jenis === 'pakai' ? 'Dipakai' : 'Dikembalikan')} sub={[dayLabel(x.date, settings.calendar), x.wallet_account_id ? d.walletName(x.wallet_account_id) : 'Sudah ada di saldo'].join(', ')} right={<Money n={x.jenis === 'terima' ? Number(x.jumlah) : -Number(x.jumlah)} />} onClick={() => form.open('titipan-ubah', { id: x.id })} />)}{q.data.length > n && <button type="button" className="btn-2 mt-2 w-full" onClick={() => setN(n + 50)}>Tampilkan lebih banyak</button>}</> : <Empty>Belum ada catatan.</Empty>}</Card>
      <div className="flex flex-col gap-2.5 lg:hidden">{wa}{ubah}</div>
    </Page>
  );
}

// ---------------------------------------------------------------- Formulir
export function FormTitipan() {
  const f = useForm(), d = useData(); if (!d.penitip) return null;
  return f.name === 'titipan' ? <Catat /> : f.name === 'titipan-ubah' ? <MuatUbah /> : f.name === 'titipan-banyak' ? <Sekaligus /> : f.name === 'penitip' ? <UbahNama /> : <BanyakNama />;
}
const TEMPAT = { terima: 'Masuk ke', pakai: 'Dibayar dari', kembali: 'Diambil dari' };
/** Rekening terakhir dipakai terpilih sendiri, sama seperti saat mencatat transaksi. */
function useRekening(awal?: string | null) { const d = useData(), last = localStorage.getItem('sft_rekening'); return useState(awal ?? d.open.find((w) => w.id === last)?.id ?? d.open[0]?.id ?? ''); }
const Uangnya = ({ ada, set }: { ada: boolean; set: (v: boolean) => void }) => <div className="flex flex-col gap-1.5"><Seg title="Uangnya" label="Uangnya" value={ada ? 'ada' : 'baru'} onChange={(v) => set(v === 'ada')} options={[['baru', 'Baru masuk'], ['ada', 'Sudah ada di saldo']]} /><p className="muted">{ada ? 'Uangnya sudah terhitung di salah satu rekening Anda.' : 'Uangnya belum tercatat di rekening mana pun.'}</p></div>;
function Saran({ label, value, onChange, daftar, ...p }: { label: string; value: string; onChange: (v: string) => void; daftar: string[]; placeholder?: string; hint?: string; maxLength?: number; autoFocus?: boolean }) { const id = useId(); return <><Field label={label} value={value} onChange={(e) => onChange(e.target.value)} list={id} autoComplete="off" {...p} /><datalist id={id}>{daftar.map((x) => <option key={x} value={x} />)}</datalist></>; }
const TanpaRekening = () => { const f = useForm(); return <div className="rounded-2xl bg-inset px-4 py-3"><p className="mb-1">Anda belum punya rekening. Buat dulu tempat uang Anda disimpan, misalnya Tunai.</p><button type="button" className="btn-text" onClick={() => f.open('rekening')}>Buat rekening</button></div>; };

/** Hitungan sebelum disimpan: isi rekening dan uang sendiri, supaya pengaruh pilihannya terlihat. */
function Hitungan({ ada, wallet, masuk, titipan }: { ada: boolean; wallet: string; masuk: number; titipan: number }) {
  const d = useData(), rek = d.open.find((w) => w.id === wallet), milik = d.saldo + (ada ? 0 : masuk) - titipan;
  return <>{ada ? <Row title="Isi semua rekening" sub="Tidak berubah" right={rp(d.saldo + d.titipan)} /> : rek && <Row title={`Isi ${rek.name}`} sub={`Sebelumnya ${rp(Number(rek.balance))}`} right={rp(Number(rek.balance) + masuk)} />}<Row title="Uang Anda sendiri" sub={milik === d.saldo ? 'Tidak berubah' : `Sebelumnya ${rp(d.saldo)}`} right={<span className={milik < 0 ? 'text-warn' : ''}>{rp(milik)}</span>} /></>;
}
function Catat() {
  const f = useForm(), d = useData(), semua = useNama(), tetap = d.penitip!.find((p) => p.id === f.id), arah = f.get('arah') as JenisTitipan | null; const [id] = useState(newId), [baru] = useState(newId);
  const [jenis, setJenis] = useState<JenisTitipan>(arah && arah in JENIS ? arah : 'terima'), [nama, setNama] = useState(''), [kelompok, setKelompok] = useState(''), [jumlah, setJumlah] = useState(jenis === 'kembali' && tetap ? String(Math.max(0, Number(tetap.sisa))) : ''), [ada, setAda] = useState(false), [wallet, setWallet] = useRekening(), [catatan, setCatatan] = useState(''), [date, setDate] = useState(today());
  const p = tetap ?? semua.find((x) => sebutan(x, semua).toLowerCase() === nama.trim().toLowerCase()), n = Number(jumlah || 0), kini = Number(p?.sisa ?? 0), nanti = kini + (jenis === 'terima' ? n : -n), tanpa = jenis === 'terima' && ada;
  const ganti = (j: JenisTitipan) => { setJenis(j); if (j === 'kembali' && !jumlah && kini > 0) setJumlah(String(kini)); };
  return (
    <Sheet title={tetap ? `Catat titipan ${tetap.nama}` : 'Catat titipan'} submit="Simpan" onClose={f.close} onSubmit={async () => {
      need(p || nama.trim(), 'Isi namanya lebih dulu.'); need(n > 0, 'Isi jumlahnya lebih dulu.'); need(tanpa || wallet, 'Pilih rekening lebih dulu.'); need(date, 'Isi tanggal lebih dulu.'); need(jenis !== 'kembali' || n <= kini, kini > 0 ? `Sisa titipannya hanya ${rp(kini)}.` : 'Tidak ada titipan yang bisa dikembalikan.');
      await rpc('catat_titipan', { p_items: [{ id, penitip: p?.id ?? baru, nama: p?.nama ?? nama.trim(), kelompok: p?.kelompok ?? kelompok.trim() }], p_jenis: jenis, p_jumlah: n, p_wallet: tanpa ? null : wallet, p_date: date, p_catatan: catatan.trim() });
      if (!tanpa) localStorage.setItem('sft_rekening', wallet); await d.reload(); return `Tersimpan. ${nanti < 0 ? `Anda menalangi ${rp(-nanti)}` : `Sisa titipan ${rp(nanti)}`}.`;
    }}>
      <Seg label="Jenis catatan" value={jenis} onChange={ganti} options={PILIHAN} />
      {!tetap && <><Saran label="Nama" value={nama} onChange={setNama} maxLength={60} daftar={semua.map((x) => sebutan(x, semua))} placeholder="Orang atau keperluan" autoFocus />{!p && nama.trim() && <Saran label="Kelompok, boleh dikosongkan" value={kelompok} onChange={setKelompok} maxLength={40} daftar={kelompokOf(semua)} placeholder="Contoh: Belanja" hint="Nama baru, akan ditambahkan ke daftar" />}</>}
      <Amount label="Jumlah" value={jumlah} onChange={setJumlah} autoFocus={!!tetap} />
      {jenis === 'terima' && <Uangnya ada={ada} set={setAda} />}
      {!d.open.length && !tanpa && <TanpaRekening />}
      <Two>{!tanpa && <Pick label={TEMPAT[jenis]} value={wallet} onChange={setWallet} options={d.open.map((w) => [w.id, w.name])} />}<Field label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Two>
      <Field label={jenis === 'pakai' ? 'Untuk apa, boleh dikosongkan' : 'Catatan, boleh dikosongkan'} value={catatan} maxLength={200} placeholder={jenis === 'pakai' ? 'Contoh: beli buku' : undefined} onChange={(e) => setCatatan(e.target.value)} />
      {n > 0 && (p || nama.trim()) && <div role="status" className="rounded-2xl bg-inset px-4 py-1">{jenis === 'terima' && <Hitungan ada={ada} wallet={wallet} masuk={n} titipan={Math.max(0, nanti) - Math.max(0, kini)} />}<Row title={nanti < 0 ? 'Anda menalangi' : `Sisa titipan ${p?.nama ?? nama.trim()}`} sub={kini ? `Sebelumnya ${kini < 0 ? `ditalangi ${rp(-kini)}` : rp(kini)}` : undefined} right={<span className={nanti < 0 ? 'text-warn' : ''}>{rp(Math.abs(nanti))}</span>} /></div>}
    </Sheet>
  );
}
function MuatUbah() {
  const f = useForm(), [t, setT] = useState<Titipan | null>(null);
  useEffect(() => { let on = true; supabase.from('titipan').select('*').eq('id', f.id).maybeSingle().then(({ data }) => { if (!on) return; if (data) setT(data as Titipan); else f.close(); }, () => { if (on) f.close(); }); return () => { on = false; }; }, [f.id]); // eslint-disable-line
  return t ? <Ubah t={t} /> : null;
}
function Ubah({ t }: { t: Titipan }) {
  const f = useForm(), d = useData(), nama = d.penitip!.find((p) => p.id === t.penitip_id)?.nama ?? ''; const [jumlah, setJumlah] = useState(String(t.jumlah)), [ada, setAda] = useState(t.jenis === 'terima' && !t.wallet_account_id), [wallet, setWallet] = useRekening(t.wallet_account_id), [catatan, setCatatan] = useState(t.catatan), [date, setDate] = useState(t.date);
  return (
    <Sheet title={`${JENIS[t.jenis]}, ${nama}`} submit="Simpan perubahan" onClose={f.close} danger={{ text: 'Hapus catatan', ask: 'Hapus catatan ini? Sisa titipan dan saldo rekening dikembalikan seperti sebelumnya.', run: async () => { await rpc('hapus_titipan', { p_id: t.id }); await d.reload(); return 'Catatan dihapus.'; } }} onSubmit={async () => {
      need(Number(jumlah) > 0, 'Isi jumlahnya lebih dulu.'); need(ada || wallet, 'Pilih rekening lebih dulu.'); need(date, 'Isi tanggal lebih dulu.');
      await rpc('ubah_titipan', { p_id: t.id, p_jumlah: Number(jumlah), p_wallet: ada ? null : wallet, p_date: date, p_catatan: catatan.trim() }); await d.reload(); return 'Perubahan tersimpan.';
    }}>
      <Amount label="Jumlah" value={jumlah} onChange={setJumlah} />{t.jenis === 'terima' && <Uangnya ada={ada} set={setAda} />}
      <Two>{!ada && <Pick label={TEMPAT[t.jenis]} value={wallet} onChange={setWallet} options={d.wallets.filter((w) => !w.is_archived || w.id === t.wallet_account_id).map((w) => [w.id, w.name])} />}<Field label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Two>
      <Field label="Catatan, boleh dikosongkan" value={catatan} maxLength={200} onChange={(e) => setCatatan(e.target.value)} />
    </Sheet>
  );
}
function Sekaligus() {
  const f = useForm(), d = useData(), semua = useNama(), kel = kelompokOf(semua); const [ids] = useState(() => new Map(semua.map((p) => [p.id, newId()])));
  const [jenis, setJenis] = useState<JenisTitipan>('pakai'), [k, setK] = useState(f.get('jenis') ?? ''), [jumlah, setJumlah] = useState(''), [ada, setAda] = useState(false), [wallet, setWallet] = useRekening(), [catatan, setCatatan] = useState(''), [on, setOn] = useState<Set<string>>(new Set());
  const list = semua.filter((p) => !k || p.kelompok === k), n = Number(jumlah || 0), tanpa = jenis === 'terima' && ada, pilih = semua.filter((p) => on.has(p.id)), penuh = list.length > 0 && list.every((p) => on.has(p.id)), kurang = jenis === 'kembali' ? pilih.filter((p) => Number(p.sisa) < n) : [];
  const ubah = (id: string) => { const x = new Set(on); if (!x.delete(id)) x.add(id); setOn(x); }, semuaList = () => { const x = new Set(on); for (const p of list) if (penuh) x.delete(p.id); else x.add(p.id); setOn(x); };
  return (
    <Sheet title="Catat sekaligus" submit={pilih.length && n ? `Simpan untuk ${pilih.length} nama, ${rp(n * pilih.length)}` : 'Simpan'} onClose={f.close} onSubmit={async () => {
      need(n > 0, 'Isi jumlah tiap orang lebih dulu.'); need(tanpa || wallet, 'Pilih rekening lebih dulu.'); need(pilih.length, 'Centang namanya lebih dulu.'); need(pilih.length <= 300, 'Paling banyak 300 nama sekali simpan.'); need(!kurang.length, `Sisa titipan ${kurang[0]?.nama} hanya ${rp(Math.max(0, Number(kurang[0]?.sisa)))}.`);
      await rpc('catat_titipan', { p_items: pilih.map((p) => ({ id: ids.get(p.id) ?? newId(), penitip: p.id })), p_jenis: jenis, p_jumlah: n, p_wallet: tanpa ? null : wallet, p_date: today(), p_catatan: catatan.trim() }); if (!tanpa) localStorage.setItem('sft_rekening', wallet); await d.reload(); return `Tersimpan untuk ${pilih.length} nama.`;
    }}>
      <Seg label="Jenis catatan" value={jenis} onChange={setJenis} options={PILIHAN} />
      <Amount label="Jumlah tiap orang" value={jumlah} onChange={setJumlah} autoFocus />
      {jenis === 'terima' && <Uangnya ada={ada} set={setAda} />}{!d.open.length && !tanpa && <TanpaRekening />}
      <Two>{!tanpa && <Pick label={TEMPAT[jenis]} value={wallet} onChange={setWallet} options={d.open.map((w) => [w.id, w.name])} />}<Field label="Catatan" placeholder="Opsional" value={catatan} maxLength={200} onChange={(e) => setCatatan(e.target.value)} /></Two>
      <Saring list={kel} value={k} onChange={setK} />
      <section className="card !py-1 lg:bg-inset"><div className="flex items-center justify-between"><span className="text-sm text-muted">{pilih.length} dari {semua.length} dipilih</span><button type="button" className="btn-text text-sm" onClick={semuaList}>{penuh ? 'Kosongkan' : 'Pilih semua'}</button></div>
        {list.map((p) => { const s = Number(p.sisa); return <div key={p.id} className="flex min-h-[50px] items-center gap-1 border-t border-line"><Centang on={on.has(p.id)} title={sebutan(p, semua)} onToggle={() => ubah(p.id)} /><button type="button" tabIndex={-1} aria-hidden="true" onClick={() => ubah(p.id)} className="min-h-[44px] min-w-0 flex-1 text-left [overflow-wrap:anywhere]">{sebutan(p, semua)}</button><span className={`muted shrink-0 ${s < 0 ? '!text-warn' : ''}`}>{s < 0 ? `ditalangi ${rp(-s)}` : `sisa ${rp(s)}`}</span></div>; })}</section>
      {jenis === 'terima' && n > 0 && pilih.length > 0 && <div role="status" className="rounded-2xl bg-inset px-4 py-1"><Hitungan ada={ada} wallet={wallet} masuk={n * pilih.length} titipan={pilih.reduce((a, p) => a + Math.max(0, Number(p.sisa) + n) - Math.max(0, Number(p.sisa)), 0)} /></div>}
    </Sheet>
  );
}
function UbahNama() {
  const f = useForm(), d = useData(), semua = useNama(), p = d.penitip!.find((x) => x.id === f.id); const [nama, setNama] = useState(p?.nama ?? ''), [kelompok, setKelompok] = useState(p?.kelompok ?? ''), [wa, setWa] = useState(p?.wa ?? ''); if (!p) return null;
  return (
    <Sheet title="Ubah nama" submit="Simpan" onClose={f.close} danger={Number(p.sisa) === 0 ? { text: 'Hapus dari daftar', ask: `Hapus ${p.nama} dari daftar?`, run: async () => { await rpc('hapus_penitip', { p_id: p.id }); await d.reload(); return 'Dihapus dari daftar.'; } } : undefined} onSubmit={async () => {
      need(nama.trim(), 'Isi namanya lebih dulu.'); need(/^[0-9+ ()-]{0,20}$/.test(wa.trim()), 'Nomor WhatsApp hanya berisi angka.');
      const { error } = await supabase.from('penitip').update({ nama: nama.trim(), kelompok: kelompok.trim(), wa: wa.trim() }).eq('id', p.id).select('id').single(); need(error?.code !== '23505', 'Nama ini sudah ada di kelompok yang sama.'); if (error) throw error; await d.reload(); return 'Tersimpan.';
    }}>
      <Field label="Nama" value={nama} maxLength={60} onChange={(e) => setNama(e.target.value)} /><Saran label="Kelompok, boleh dikosongkan" value={kelompok} onChange={setKelompok} maxLength={40} daftar={kelompokOf(semua)} placeholder="Contoh: Belanja" /><Field label="WhatsApp, boleh dikosongkan" type="tel" inputMode="tel" value={wa} maxLength={20} hint="Dipakai saat mengirim rincian" onChange={(e) => setWa(e.target.value)} />
      {Number(p.sisa) !== 0 && <p className="muted">Nama ini bisa dihapus setelah sisa titipannya nol.</p>}
    </Sheet>
  );
}
function BanyakNama() {
  const f = useForm(), d = useData(), semua = useNama(); const [t, setT] = useState(''), [kelompok, setKelompok] = useState(''), nama = pecahNama(t), id = useId();
  return (
    <Sheet title="Tambah banyak nama" submit={nama.length ? `Tambahkan ${nama.length} nama` : 'Tambahkan'} onClose={f.close} onSubmit={async () => { need(nama.length, 'Tulis namanya lebih dulu.'); need(nama.length <= 300, 'Paling banyak 300 nama sekaligus.'); const n = await rpc<number>('tambah_penitip', { p_nama: nama, p_kelompok: kelompok.trim() }); await d.reload(); return n < nama.length ? `${n} nama ditambahkan, ${nama.length - n} sudah ada.` : `${n} nama ditambahkan.`; }}>
      <div className="flex flex-col gap-1.5"><label htmlFor={id} className="text-sm">Daftar nama</label><textarea id={id} rows={8} value={t} onChange={(e) => setT(e.target.value)} placeholder={'Ahmad\nDewi\nFajar'} className="field min-h-[180px] py-3" /><span className="muted">Satu nama per baris. Bisa ditempel dari Excel atau WhatsApp.</span></div>
      <Saran label="Kelompok, boleh dikosongkan" value={kelompok} onChange={setKelompok} maxLength={40} daftar={kelompokOf(semua)} placeholder="Contoh: Belanja" />
    </Sheet>
  );
}
