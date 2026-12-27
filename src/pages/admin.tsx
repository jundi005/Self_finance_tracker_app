import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { errorText, fetchAll, rpc, supabase } from '../lib/supabase.ts';
import { digits, rp } from '../lib/format.ts';
import { addDays, dateText, diffDays, iso, monthShort, periodOf, today } from '../lib/dates.ts';
import { hargaOf } from '../lib/harga.ts';
import { hargaKini, urutPaket } from '../lib/paket.ts';
import { lihatFoto } from '../lib/gambar.ts';
import type { Paket as TPaket, Peran, Profile } from '../types.ts';
import { isActive, peranOf, useAuth } from '../state/auth.tsx';
import { useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Card, Empty, Failed, Field, Icon, Loading, MoneyField, Pick, Row, Seg, Stat, Toggle, Two } from '../ui/kit.tsx';
import { FormError, need, Sheet } from '../ui/forms.tsx';
import { Lembar } from '../ui/lembar.tsx';
import { Do, Grid, Page } from '../ui/shell.tsx';
import * as Lama from './admin-lama.tsx';

const NAMA: Record<Peran, string> = { super: 'Super admin', admin: 'Admin', petugas: 'Petugas' };
const tgl = (t: string) => iso(new Date(t)), Panah = <span className="text-muted"><Icon name="next" size={18} /></span>;
/** "Hari ini", "Kemarin", "4 hari lalu" */
const kapan = (t: string | null | undefined) => { if (!t) return 'Belum tercatat'; const n = diffDays(today(), tgl(t)); return n <= 0 ? 'Hari ini' : n === 1 ? 'Kemarin' : n < 14 ? `${n} hari lalu` : n < 60 ? `${Math.floor(n / 7)} pekan lalu` : dateText(tgl(t)); };
const lebar = () => window.matchMedia('(min-width: 1024px)').matches;
const tolak = (e: unknown) => errorText(e).replace('Masa aktif sudah habis. Pilih paket untuk mencatat lagi.', 'Peran Anda tidak diizinkan melakukan ini.');

/** Server lama (sebelum 8_admin_paket_widget.sql) memakai halaman admin yang lama. */
function Jaga({ min, lama, children }: { min: Peran; lama?: ReactNode; children: ReactNode }) {
  const { app, profile } = useAuth(), p = peranOf(profile); if (!p) return <Navigate to="/beranda" replace />;
  if (!app.versi) return <>{lama ?? <Navigate to="/admin" replace />}</>;
  const t = { petugas: 0, admin: 1, super: 2 }; return t[p] >= t[min] ? <>{children}</> : <Navigate to="/admin" replace />;
}
const TAB: [string, string, Peran][] = [['/admin', 'Ringkasan', 'admin'], ['/admin/pengguna', 'Pengguna', 'admin'], ['/admin/paket', 'Paket', 'super'], ['/admin/tim', 'Tim', 'super']];
function Kerangka({ tab, children }: { tab: string; children: ReactNode }) {
  const { profile } = useAuth(), nav = useNavigate(), sup = peranOf(profile) === 'super', isi = TAB.filter((x) => sup || x[2] === 'admin').map(([a, b]) => [a, b] as const);
  const seg = <Seg label="Bagian admin" value={tab} options={isi} onChange={(v) => nav(v, { replace: true })} />;
  return <Page title="Admin" back="/lainnya" side={<div className={`hidden lg:block ${sup ? 'w-[460px]' : 'w-[260px]'}`}>{seg}</div>}><div className="lg:hidden">{seg}</div>{children}</Page>;
}
/** Formulir singkat dari bawah layar. */
function Isian({ title, submit, onSubmit, onClose, children }: { title: string; submit: string; onSubmit: () => Promise<string>; onClose: () => void; children: ReactNode }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), toast = useToast();
  const kirim = async (e: FormEvent) => { e.preventDefault(); if (busy) return; setBusy(true); setError(''); try { const t = await onSubmit(); onClose(); toast(t); } catch (x) { setError(x instanceof FormError ? x.message : tolak(x)); setBusy(false); } };
  return <Lembar title={title} onClose={onClose}><form noValidate onSubmit={kirim} className="flex flex-col gap-3.5">{children}{error && <p role="alert" className="rounded-xl bg-[#3b1a2b] px-3.5 py-2.5 text-down">{error}</p>}<button type="submit" className="btn mt-1" disabled={busy}>{busy ? 'Menyimpan…' : submit}</button><button type="button" className="btn-text" onClick={onClose}>Batal</button></form></Lembar>;
}
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-sm font-semibold ${on ? 'border-accent bg-active text-ink' : 'border-line bg-card text-body'}`}>{children}</button>;

// ---------------------------------------------------------------- Pengguna
type Jenis = 'semua' | 'segera' | 'aktif' | 'trial' | 'habis' | 'nonaktif';
type Orang = Pick<Profile, 'status' | 'trial_ends_at' | 'premium_ends_at' | 'nonaktif_sejak' | 'role'>;
const habisPada = (p: Orang) => (p.status === 'premium' ? p.premium_ends_at : p.trial_ends_at);
const sisa = (p: Orang) => { const t = habisPada(p); return t ? diffDays(tgl(t), today()) : null; };
const jenisOf = (p: Orang): Exclude<Jenis, 'semua' | 'segera'> => (p.nonaktif_sejak ? 'nonaktif' : !isActive(p as Profile) ? 'habis' : p.status === 'premium' ? 'aktif' : 'trial');
const segera = (p: Orang) => { const k = jenisOf(p), n = sisa(p); return (k === 'aktif' || k === 'trial') && n !== null && n <= 7; };
const LABEL = { aktif: 'Berbayar', trial: 'Gratis', habis: 'Habis', nonaktif: 'Nonaktif' };
const sisaText = (p: Orang) => { const k = jenisOf(p), t = habisPada(p), n = sisa(p); return k === 'nonaktif' ? 'Dinonaktifkan' : !t ? 'Tanpa batas' : k === 'habis' ? `Sejak ${dateText(tgl(t))}` : n! <= 0 ? 'Habis hari ini' : n! <= 7 ? `Sisa ${n} hari` : dateText(tgl(t)); };
const warna = (p: Orang) => (segera(p) ? 'text-warn' : ['habis', 'nonaktif'].includes(jenisOf(p)) ? 'text-down' : 'text-muted');
const namaOf = (p: { full_name: string | null; email: string }) => p.full_name || p.email || 'Tanpa nama';
const useOrang = () => useQuery(async () => (await fetchAll<Profile>((a, b) => supabase.from('profiles').select('id,email,full_name,role,peran,status,trial_ends_at,premium_ends_at,nonaktif_sejak,terakhir_dibuka,created_at').order('created_at', { ascending: false }).order('id').range(a, b))).filter((p) => p.role !== 'admin'), []);

export const Pengguna = () => <Jaga min="admin"><DaftarPengguna /></Jaga>;
function DaftarPengguna() {
  const q = useOrang(), [f, setF] = useState<Jenis>('semua'), [s, setS] = useState(''), [pilih, setPilih] = useState(''), [batas, setBatas] = useState(50);
  const all = q.data ?? [], cocok = (p: Profile, k: Jenis) => k === 'semua' || (k === 'segera' ? segera(p) : jenisOf(p) === k), n = (k: Jenis) => all.filter((p) => cocok(p, k)).length;
  const rows = all.filter((p) => cocok(p, f) && `${p.full_name} ${p.email}`.toLowerCase().includes(s.trim().toLowerCase())); if (f === 'segera') rows.sort((a, b) => (habisPada(a) ?? '').localeCompare(habisPada(b) ?? ''));
  const chips: [Jenis, string][] = [['semua', 'Semua'], ['segera', 'Segera habis'], ['aktif', 'Berbayar'], ['trial', 'Gratis'], ['habis', 'Habis'], ['nonaktif', 'Nonaktif']];
  return <Kerangka tab="/admin/pengguna">
    <div className="flex flex-col gap-3 lg:flex-row"><input type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email" value={s} onChange={(e) => { setS(e.target.value); setBatas(50); }} className="field lg:flex-1" /><div role="group" aria-label="Saring pengguna" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 lg:pb-0">{chips.filter(([k]) => k !== 'nonaktif' || n(k) > 0 || f === k).map(([k, t]) => <Chip key={k} on={f === k} onClick={() => { setF(k); setBatas(50); }}>{t} {q.data ? n(k) : ''}</Chip>)}</div></div>
    {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : !rows.length ? <Card><Empty>{all.length ? 'Tidak ada pengguna yang cocok.' : 'Belum ada pengguna yang mendaftar.'}</Empty></Card> :
      <div className={`grid items-start gap-5 ${pilih ? 'lg:grid-cols-[minmax(0,1fr)_360px]' : ''}`}>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="card !py-1 lg:hidden">{rows.slice(0, batas).map((p) => <Link key={p.id} to={`/admin/pengguna/${p.id}`} className="flex min-h-[64px] items-center gap-3 border-line py-2 text-ink [&+&]:border-t"><span className="min-w-0 flex-1"><span className="block [overflow-wrap:anywhere]">{p.full_name || 'Tanpa nama'}</span><span className="muted block truncate">{p.email}</span></span><span className="shrink-0 text-right"><span className="block text-sm font-semibold">{LABEL[jenisOf(p)]}</span><span className={`block text-[13px] leading-[18px] ${warna(p)}`}>{sisaText(p)}</span></span>{Panah}</Link>)}</div>
          <div className="card hidden overflow-x-auto lg:block"><table className="t"><thead><tr><th scope="col">Nama</th><th scope="col">Email</th><th scope="col">Paket</th><th scope="col">Berlaku sampai</th><th scope="col">Terakhir dibuka</th></tr></thead><tbody>{rows.slice(0, batas).map((p) => <tr key={p.id} className={pilih === p.id ? 'bg-active/50' : ''}><td className="h-[52px] pl-2 font-semibold [overflow-wrap:anywhere]"><Link to={`/admin/pengguna/${p.id}`} onClick={(e) => { if (lebar() && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setPilih(p.id); } }} className="flex min-h-[44px] items-center text-ink hover:underline">{p.full_name || 'Tanpa nama'}</Link></td><td className="[overflow-wrap:anywhere]">{p.email}</td><td className={['habis', 'nonaktif'].includes(jenisOf(p)) ? 'text-down' : ''}>{LABEL[jenisOf(p)]}</td><td className={segera(p) ? 'text-warn' : ''}>{habisPada(p) ? dateText(tgl(habisPada(p)!)) : 'Tanpa batas'}</td><td>{kapan(p.terakhir_dibuka)}</td></tr>)}</tbody></table></div>
          {rows.length > batas && <button type="button" className="btn-2" onClick={() => setBatas(batas + 50)}>Tampilkan lagi</button>}
        </div>
        {pilih && <div className="hidden flex-col gap-3 lg:flex"><Isi id={pilih} panel berubah={q.retry} hilang={() => { setPilih(''); q.retry(); }} /></div>}
      </div>}
    <p className="muted">Admin hanya melihat data akun dan masa aktif, bukan catatan keuangan pengguna.</p>
  </Kerangka>;
}

interface TDetail extends Profile { harga: Record<string, number>; khusus: Record<string, number>; catatan: string | null; pembayaran: { id: string; paket: string; amount: number; ends_at: string; created_at: string }[] }
export function DetailPengguna() {
  const { id = '' } = useParams(), nav = useNavigate(), [nama, setNama] = useState<[string, string] | null>(null);
  return <Jaga min="admin"><Page title={nama?.[0] ?? 'Pengguna'} sub={nama?.[1]} back="/admin/pengguna"><div className="flex w-full max-w-[560px] flex-col gap-3"><Isi id={id} namai={setNama} hilang={() => nav('/admin/pengguna', { replace: true })} /></div></Page></Jaga>;
}
function Isi({ id, panel, namai, berubah, hilang }: { id: string; panel?: boolean; namai?: (n: [string, string]) => void; berubah?: () => void; hilang: () => void }) {
  const { profile, paket } = useAuth(), sup = peranOf(profile) === 'super', toast = useToast(); const [buka, setBuka] = useState<'' | 'masa' | 'catatan' | 'harga' | 'hapus'>('');
  const q = useQuery(async () => { const x = await rpc<TDetail | null>('admin_detail', { p_user: id }); if (!x) throw new Error('tidak ada'); return x; }, [id]), d = q.data;
  useEffect(() => { if (d && namai) namai([namaOf(d), d.email]); }, [d?.full_name, d?.email]);
  if (q.failed) return <Failed retry={q.retry} />; if (!q.data) return <Loading />;
  const p = q.data, ulang = () => { q.retry(); berubah?.(); }, utama = urutPaket(paket.filter((x) => x.tampil)), t = habisPada(p), k = jenisOf(p), tutup = () => setBuka('');
  const status = k === 'nonaktif' ? 'Dinonaktifkan' : k === 'habis' ? (p.status === 'premium' ? 'Paket sudah habis' : 'Masa gratis sudah habis') : !t ? 'Aktif tanpa batas' : `${k === 'aktif' ? 'Berbayar' : 'Masa gratis'}, ${sisa(p)! <= 0 ? 'habis hari ini' : `sisa ${sisa(p)} hari`}`;
  const harga = <span className="text-right">{utama.slice(0, 3).map((x) => <span key={x.id} className="block">{x.nama} {rp(Number(p.harga[x.id]))}</span>)}</span>;
  return <>
    <Card title={panel ? namaOf(p) : undefined} action={panel ? <Link to={`/admin/pengguna/${id}`} className="btn-text min-h-[28px] text-sm">Buka</Link> : undefined}>{panel && <p className="muted -mt-1 mb-1 [overflow-wrap:anywhere]">{p.email}</p>}
      <Row title="Status" right={<span className={warna(p) === 'text-muted' ? '' : warna(p)}>{status}</span>} />{t && <Row title={k === 'habis' ? 'Berakhir' : 'Berlaku sampai'} right={dateText(tgl(t))} />}
      <Row title="Harga untuknya" sub={Object.keys(p.khusus).length ? 'Harga khusus' : 'Harga umum'} right={sup ? <button type="button" aria-label="Ubah harga khusus" onClick={() => setBuka('harga')} className="flex min-h-[44px] items-center gap-2 text-link">{harga}</button> : harga} />
      <Row title="Terdaftar" right={dateText(tgl(p.created_at))} /><Row title="Terakhir dibuka" right={kapan(p.terakhir_dibuka)} /></Card>
    {p.role === 'admin' ? <p className="muted">Anggota tim selalu aktif. Atur dari tab Tim.</p> : <button type="button" className="btn" onClick={() => setBuka('masa')}>Atur masa aktif</button>}
    <Card title="Pembayaran">{p.pembayaran.length ? p.pembayaran.map((x) => <Row key={x.id} title={x.paket} sub={`${dateText(tgl(x.created_at))}, sampai ${dateText(tgl(x.ends_at))}`} right={rp(Number(x.amount))} />) : <p className="py-2 text-body">Belum pernah membayar.</p>}</Card>
    <Card title="Catatan admin" action={<button type="button" className="btn-text min-h-[28px] text-sm" onClick={() => setBuka('catatan')}>{p.catatan ? 'Ubah' : 'Tambah'}</button>}><p className="whitespace-pre-wrap text-body [overflow-wrap:anywhere]">{p.catatan || 'Belum ada catatan. Hanya terlihat oleh admin.'}</p></Card>
    {p.role !== 'admin' && <div className={`grid gap-2.5 ${sup ? 'grid-cols-2' : ''}`}><Do className="btn-2 px-2 text-[15px]" confirm={p.nonaktif_sejak ? `Aktifkan lagi akun ${namaOf(p)}?` : `Nonaktifkan akun ${namaOf(p)}? Ia masih bisa melihat dan mengunduh datanya, tetapi tidak bisa mencatat.`} run={async () => { try { await rpc('admin_nonaktif', { p_user: id, p_nonaktif: !p.nonaktif_sejak }); toast(p.nonaktif_sejak ? 'Akun aktif lagi.' : 'Akun dinonaktifkan.'); ulang(); } catch (e) { toast(tolak(e), true); } }}>{p.nonaktif_sejak ? 'Aktifkan lagi' : 'Nonaktifkan'}</Do>{sup && <button type="button" className="btn-2 px-2 text-[15px] text-down" onClick={() => setBuka('hapus')}>Hapus akun</button>}</div>}
    {buka === 'masa' && <Masa p={p} onClose={tutup} selesai={ulang} />}
    {buka === 'catatan' && <Catatan p={p} onClose={tutup} selesai={ulang} />}
    {buka === 'harga' && <HargaKhusus p={p} daftar={utama} onClose={tutup} selesai={ulang} />}
    {buka === 'hapus' && <Hapus p={p} onClose={tutup} selesai={hilang} />}
  </>;
}
function Masa({ p, onClose, selesai }: { p: TDetail; onClose: () => void; selesai: () => void }) {
  const { paket } = useAuth(), daftar = urutPaket(paket), t = habisPada(p); const [cara, setCara] = useState<'hari' | 'tanggal' | 'paket'>('hari'), [hari, setHari] = useState('7'), [tanggal, setTanggal] = useState(''), [pk, setPk] = useState(daftar.find((x) => x.tampil)?.id ?? daftar[0].id), [bayar, setBayar] = useState<'gratis' | 'dibayar'>('gratis'), [jumlah, setJumlah] = useState(''), [alasan, setAlasan] = useState('');
  const awal = t && new Date(t) > new Date() ? tgl(t) : today(), k = daftar.find((x) => x.id === pk)!;
  const tambahBulan = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number), akhir = new Date(y, m - 1 + n + 1, 0); return iso(new Date(akhir.getFullYear(), akhir.getMonth(), Math.min(d, akhir.getDate()))); };
  const sampai = cara === 'hari' ? (Number(hari) ? addDays(awal, Number(hari)) : '') : cara === 'tanggal' ? tanggal : k.satuan === 'bulan' ? tambahBulan(awal, k.lama) : addDays(awal, k.lama);
  const ganti = (v: typeof cara) => { setCara(v); setBayar(v === 'paket' ? 'dibayar' : 'gratis'); if (v === 'paket') setJumlah(String(p.harga[pk] ?? '')); };
  return <Isian title={`Atur masa aktif ${namaOf(p)}`} submit="Simpan" onClose={onClose} onSubmit={async () => {
    need(sampai, cara === 'hari' ? 'Isi jumlah harinya.' : 'Pilih tanggalnya.'); need(cara !== 'tanggal' || tanggal >= today(), 'Pilih tanggal mulai hari ini.'); need(bayar === 'gratis' || Number(jumlah) > 0, 'Isi jumlah yang dibayar.');
    const e = await rpc<string>('admin_atur_masa', { p_user: p.id, p_hari: cara === 'hari' ? Number(hari) : null, p_tanggal: cara === 'tanggal' ? tanggal : null, p_paket: cara === 'paket' ? pk : null, p_jumlah: bayar === 'dibayar' ? Number(jumlah) : null, p_alasan: alasan.trim() || null }); selesai(); return `Berlaku sampai ${dateText(tgl(e))}.`;
  }}>
    <Seg label="Cara mengatur" value={cara} onChange={ganti} options={[['hari', 'Tambah hari'], ['tanggal', 'Pilih tanggal'], ['paket', 'Paket']]} />
    {cara === 'hari' && <><div className="grid grid-cols-4 gap-2 [&>*]:px-1">{['3', '7', '14', '30'].map((n) => <Chip key={n} on={hari === n} onClick={() => setHari(n)}>{n} hari</Chip>)}</div><Field label="Jumlah hari" inputMode="numeric" value={hari} onChange={(e) => setHari(digits(e.target.value).slice(0, 4))} /></>}
    {cara === 'tanggal' && <Field label="Berlaku sampai tanggal" type="date" min={today()} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />}
    {cara === 'paket' && <Pick label="Paket" value={pk} onChange={(v) => { setPk(v); setJumlah(String(p.harga[v] ?? '')); }} options={daftar.map((x) => [x.id, `${x.nama}, ${x.lama} ${x.satuan}`])} />}
    <Seg label="Dicatat sebagai" title="Dicatat sebagai" value={bayar} onChange={setBayar} options={[['gratis', 'Gratis'], ['dibayar', 'Dibayar']]} />
    {bayar === 'dibayar' && <MoneyField label="Jumlah yang dibayar" value={jumlah} onChange={setJumlah} />}
    <Field label="Alasan, boleh dikosongkan" value={alasan} maxLength={200} placeholder="Contoh: menunggu gajian" onChange={(e) => setAlasan(e.target.value)} />
    <div className="rounded-2xl bg-inset px-4 py-1"><Row title="Berlaku sampai" sub={t ? `Sebelumnya ${dateText(tgl(t))}` : undefined} right={sampai ? dateText(sampai) : '–'} /></div>
  </Isian>;
}
function Catatan({ p, onClose, selesai }: { p: TDetail; onClose: () => void; selesai: () => void }) {
  const [v, setV] = useState(p.catatan ?? '');
  return <Isian title={`Catatan untuk ${namaOf(p)}`} submit="Simpan" onClose={onClose} onSubmit={async () => { await rpc('admin_catatan', { p_user: p.id, p_isi: v }); selesai(); return 'Catatan tersimpan.'; }}><textarea aria-label="Catatan" value={v} maxLength={1000} rows={5} onChange={(e) => setV(e.target.value)} className="field py-3" /><p className="muted">Hanya terlihat oleh Admin dan Super admin.</p></Isian>;
}
function HargaKhusus({ p, daftar, onClose, selesai }: { p: TDetail; daftar: TPaket[]; onClose: () => void; selesai: () => void }) {
  const { app } = useAuth(), promo = hargaOf(app).promo; const [v, setV] = useState<Record<string, string>>(Object.fromEntries(Object.entries(p.khusus).map(([a, b]) => [a, String(b)])));
  return <Isian title={`Harga khusus ${namaOf(p)}`} submit="Simpan" onClose={onClose} onSubmit={async () => { await rpc('admin_harga', { p_user: p.id, p_harga: Object.fromEntries(Object.entries(v).filter(([, n]) => Number(n) > 0).map(([a, n]) => [a, Number(n)])) }); selesai(); return 'Harga khusus tersimpan.'; }}>
    {daftar.map((x) => <MoneyField key={x.id} label={`${x.nama}, harga umum ${rp(hargaKini(x, promo))}`} value={v[x.id] ?? ''} onChange={(n) => setV({ ...v, [x.id]: n })} />)}<p className="muted">Kosongkan untuk memakai harga umum. Bila harga umum lebih murah, yang dipakai harga umum.</p></Isian>;
}
function Hapus({ p, onClose, selesai }: { p: TDetail; onClose: () => void; selesai: () => void }) {
  const [v, setV] = useState('');
  return <Isian title={`Hapus akun ${namaOf(p)}`} submit="Hapus selamanya" onClose={onClose} onSubmit={async () => {
    need(v.trim().toLowerCase() === p.email.toLowerCase(), 'Email yang ditulis belum sama.');
    const { error } = await supabase.functions.invoke('hapus-pengguna', { body: { id: p.id } }); if (error) throw new FormError('Akun belum terhapus. Pastikan fungsi hapus-pengguna sudah dipasang di Supabase, lalu coba lagi.'); selesai(); return 'Akun terhapus.';
  }}><p className="text-body">Semua catatan, foto, dan riwayat {namaOf(p)} terhapus dan tidak bisa dikembalikan. Untuk menghentikan sementara, pakai Nonaktifkan.</p><Field label={`Tulis ${p.email} untuk melanjutkan`} autoComplete="off" autoCapitalize="none" value={v} onChange={(e) => setV(e.target.value)} /></Isian>;
}

// ---------------------------------------------------------------- Bukti transfer
interface TBukti { id: string; nama: string; email: string; paket: string | null; amount: number; path: string; created_at: string }
const useBukti = () => useQuery(() => rpc<TBukti[]>('admin_bukti'), []);
export const BuktiTransfer = () => <Jaga min="petugas"><Page title="Bukti transfer" back="/admin"><DaftarBukti /></Page></Jaga>;
function DaftarBukti() {
  const q = useBukti(), toast = useToast(), [buka, setBuka] = useState<{ r: TBukti; url: string } | null>(null), [no, setNo] = useState<TBukti | null>(null), [note, setNote] = useState('');
  const terima = async (r: TBukti) => { try { const e = await rpc<string>('admin_decide_payment', { p_id: r.id, p_ok: true }); return `Aktif sampai ${dateText(tgl(e))}.`; } finally { q.retry(); } };
  if (q.failed) return <Failed retry={q.retry} />; if (!q.data) return <Loading />;
  if (!q.data.length) return <Card><Empty>Tidak ada bukti transfer yang menunggu.</Empty></Card>;
  return <><div className="grid gap-3 lg:grid-cols-2 lg:gap-5">{q.data.map((r) => <Card key={r.id}><Row title={r.nama} sub={`${r.email}, ${kapan(r.created_at).toLowerCase()}`} right={<span className="text-right"><span className="block">{rp(Number(r.amount))}</span><span className="muted font-normal">{r.paket}</span></span>} />
    <div className="mt-1 grid grid-cols-3 gap-2"><Do className="btn-2 min-h-[44px] px-2 text-sm" run={async () => { try { setBuka({ r, url: await lihatFoto('bukti', r.path) }); } catch { toast('Bukti belum bisa dibuka. Coba lagi.', true); } }}>Lihat bukti</Do><Do className="btn min-h-[44px] px-2 text-sm" confirm={`Setujui ${r.paket ?? 'paket'} ${rp(Number(r.amount))} untuk ${r.nama}? Pastikan uangnya sudah masuk.`} run={async () => { try { toast(await terima(r)); } catch (e) { toast(tolak(e), true); } }}>Setujui</Do><button type="button" className="btn-2 min-h-[44px] px-2 text-sm text-down" onClick={() => { setNote(''); setNo(r); }}>Tolak</button></div></Card>)}</div>
    {buka && <Sheet title={`Bukti ${buka.r.nama}`} submit={`Setujui, ${rp(Number(buka.r.amount))} sudah masuk`} onClose={() => setBuka(null)} onSubmit={() => terima(buka.r)}><img src={buka.url} alt="Bukti transfer" className="mx-auto max-h-[62vh] rounded-xl object-contain" /><p className="muted">Paket {buka.r.paket}. Cocokkan jumlah, tanggal, dan nama pengirim dengan mutasi rekening Kashari.</p></Sheet>}
    {no && <Isian title="Tolak bukti transfer" submit="Tolak dan beri tahu" onClose={() => setNo(null)} onSubmit={async () => { need(note.trim(), 'Isi alasannya supaya pelanggan tahu apa yang perlu diperbaiki.'); await rpc('admin_decide_payment', { p_id: no.id, p_ok: false, p_note: note }); q.retry(); return 'Bukti ditolak.'; }}><Field label="Alasan untuk pelanggan" value={note} maxLength={300} placeholder="Contoh: jumlah transfer kurang Rp5.000" onChange={(e) => setNote(e.target.value)} /></Isian>}</>;
}

// ---------------------------------------------------------------- Ringkasan
interface TRingkas { bulan: { bulan: string; jumlah: number }[]; pendaftar: number; membayar: number; selesai: number; dipakai: Record<string, number> }
const useRingkas = (on: boolean) => useQuery(() => (on ? rpc<TRingkas>('admin_ringkasan') : Promise.resolve(null)), [on]);
export function Admin() {
  const { profile } = useAuth();
  return <Jaga min="petugas" lama={<Lama.Admin />}>{peranOf(profile) === 'petugas' ? <Page title="Bukti transfer" back="/lainnya"><DaftarBukti /></Page> : <Ringkasan sup={peranOf(profile) === 'super'} />}</Jaga>;
}
function Ringkasan({ sup }: { sup: boolean }) {
  const b = useBukti(), q = useOrang(), r = useRingkas(sup), all = q.data ?? [], n = (f: (p: Profile) => boolean) => (q.data ? all.filter(f).length : '…');
  return <Kerangka tab="/admin">
    {!!b.data?.length && <section className="card border border-accent/40"><Row title={`${b.data.length} bukti transfer menunggu`} sub={`Paling lama sejak ${kapan(b.data[0].created_at).toLowerCase()}`} right={<Link to="/admin/bukti" className="btn min-h-[44px] px-4 text-sm">Periksa</Link>} /></section>}
    {q.failed ? <Failed retry={q.retry} /> : <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-5"><Stat label="Berbayar" value={n((p) => jenisOf(p) === 'aktif')} tone="up" /><Stat label="Masa gratis" value={n((p) => jenisOf(p) === 'trial')} /><Stat label="Habis dalam 7 hari" value={n(segera)} /><Stat label="Sudah habis" value={n((p) => jenisOf(p) === 'habis')} tone="down" /></div>}
    {sup && (r.failed ? <Failed retry={r.retry} /> : !r.data ? <Loading /> : <Grid><Pendapatan d={r.data} /><Card title="Dari gratis menjadi berbayar"><div className="text-[26px] font-bold leading-9">{r.data.pendaftar ? `${Math.round((r.data.membayar * 100) / r.data.pendaftar)}%` : '–'}</div><p className="text-body">{r.data.membayar} dari {r.data.pendaftar} pendaftar pernah membayar.</p><p className="muted mt-1">Bila hanya dihitung dari {r.data.selesai} orang yang sudah selesai mencoba: {r.data.selesai ? Math.round((r.data.membayar * 100) / r.data.selesai) : 0}%.</p></Card></Grid>)}
  </Kerangka>;
}
function Pendapatan({ d }: { d: TRingkas }) {
  const b = d.bulan.slice(-6).map((x) => ({ ...x, jumlah: Number(x.jumlah) })), kini = b[b.length - 1], lalu = b[b.length - 2], top = Math.max(1, ...b.map((x) => x.jumlah)), beda = kini.jumlah - lalu.jumlah, nm = (s: string) => periodOf(s, 'gregorian').label;
  return <Card title="Pendapatan" action={<Link to="/admin/pembayaran" className="btn-text min-h-[28px] text-sm">Semua pembayaran</Link>}><div className="text-[26px] font-bold leading-9">{rp(kini.jumlah)}</div><p className="muted">{nm(kini.bulan)}{beda ? `, ${beda > 0 ? 'naik' : 'turun'} ${rp(Math.abs(beda))} dari ${nm(lalu.bulan).split(' ')[0]}` : ''}</p>
    <ul className="mt-3 flex h-[116px] items-end gap-2.5">{b.map((x, i) => <li key={x.bulan} className="flex flex-1 flex-col items-center gap-1.5"><span aria-hidden="true" className={`w-full rounded-md ${i === b.length - 1 ? 'bg-accent' : 'bg-edge'}`} style={{ height: Math.max(3, (x.jumlah * 88) / top) }} /><span className="text-xs text-muted" title={rp(x.jumlah)}>{monthShort(x.bulan, 'gregorian')}<span className="sr-only">: {rp(x.jumlah)}</span></span></li>)}</ul></Card>;
}
interface Bayar { id: string; user_id: string; plan: string; amount: number; created_at: string }
export const Pembayaran = () => <Jaga min="super" lama={<Lama.AdminBayar />}><SemuaBayar /></Jaga>;
function SemuaBayar() {
  const { paket } = useAuth(), toast = useToast(); const q = useQuery(async () => { const { data, error } = await supabase.from('payments').select('id,user_id,plan,amount,created_at').order('created_at', { ascending: false }).limit(200); if (error) throw error; const ids = [...new Set(data.map((x) => x.user_id))], o = new Map<string, string>(); for (let i = 0; i < ids.length; i += 50) { const p = await supabase.from('profiles').select('id,full_name,email').in('id', ids.slice(i, i + 50)); if (p.error) throw p.error; for (const y of p.data) o.set(y.id, namaOf(y)); } return (data as Bayar[]).map((x) => ({ ...x, nama: o.get(x.user_id) ?? 'Pengguna' })); }, []);
  return <Page title="Pembayaran" sub="200 pembayaran terakhir" back="/admin">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <Card>{q.data.length ? q.data.map((p) => <Row key={p.id} title={<Link to={`/admin/pengguna/${p.user_id}`} className="text-ink">{p.nama}</Link>} sub={`${paket.find((x) => x.id === p.plan)?.nama ?? 'Masa aktif khusus'}, ${dateText(tgl(p.created_at))}`} right={<span className="flex items-center gap-3">{rp(Number(p.amount))}<Do className="btn-text text-sm font-normal text-down" confirm={`Batalkan pembayaran ${p.nama}? Masa aktifnya ikut dikurangi.`} run={async () => { try { await rpc('admin_undo_payment', { p_id: p.id }); q.retry(); toast('Pembayaran dibatalkan.'); } catch (e) { toast(tolak(e), true); } }}>Batalkan</Do></span>} />) : <Empty>Belum ada pembayaran.</Empty>}</Card>}</Page>;
}

// ---------------------------------------------------------------- Paket
export const Paket = () => <Jaga min="super"><DaftarPaket /></Jaga>;
function DaftarPaket() {
  const { app, paket, reload } = useAuth(), r = useRingkas(true), promo = hargaOf(app).promo, [ubah, setUbah] = useState<TPaket | 'baru' | null>(null), [setelan, setSetelan] = useState(false), daftar = urutPaket(paket), rapi = [...daftar.filter((p) => p.tampil), ...daftar.filter((p) => !p.tampil)];
  return <Kerangka tab="/admin/paket"><Grid>
    <div className="flex flex-col gap-3"><section className="card !py-1">{rapi.map((p) => <button key={p.id} type="button" aria-label={`Ubah paket ${p.nama}`} onClick={() => setUbah(p)} className="flex min-h-[68px] w-full items-center gap-3 border-line py-2 text-left [&+&]:border-t"><span className="min-w-0 flex-1"><span className={`block font-semibold [overflow-wrap:anywhere] ${p.tampil ? '' : 'text-muted'}`}>{p.nama}</span><span className="muted block">{p.tampil ? `${p.lama} ${p.satuan}` : 'Disembunyikan'}{r.data ? `, dipakai ${r.data.dipakai[p.id] ?? 0} orang` : ''}{p.paling_hemat ? ', paling hemat' : ''}</span></span><span className="shrink-0 text-right">{hargaKini(p, promo) < p.harga && <s className="muted block">{rp(p.harga)}</s>}<span className={`block font-semibold ${p.tampil ? '' : 'text-muted'}`}>{rp(hargaKini(p, promo))}</span></span>{Panah}</button>)}</section><button type="button" className="btn" onClick={() => setUbah('baru')}>Tambah paket</button></div>
    <div className="flex flex-col gap-3 lg:gap-5"><Card title="Promo"><Row title={promo ? 'Harga promo menyala' : 'Harga promo mati'} sub={promo ? `Sampai ${dateText(app.promo_until!)}` : 'Semua paket memakai harga normal'} right={<button type="button" className="btn-text text-sm" onClick={() => setSetelan(true)}>{promo ? 'Ubah' : 'Nyalakan'}</button>} /></Card>
      <Card title="Pembayaran"><Link to="/admin/setelan" className="block text-ink"><Row title="Tujuan transfer" sub="Bank, nomor rekening, dan WhatsApp" right={Panah} /></Link><Link to="/admin/setelan" className="block text-ink"><Row title="Masa gratis" sub="Untuk pendaftar baru" right={<span className="flex items-center gap-2">{app.trial_days} hari{Panah}</span>} /></Link></Card></div></Grid>
    {ubah && <UbahPaket p={ubah === 'baru' ? null : ubah} onClose={() => setUbah(null)} selesai={async () => { await reload(); r.retry(); }} />}
    {setelan && <Promo onClose={() => setSetelan(false)} />}
  </Kerangka>;
}
function UbahPaket({ p, onClose, selesai }: { p: TPaket | null; onClose: () => void; selesai: () => Promise<void> }) {
  const [nama, setNama] = useState(p?.nama ?? ''), [lama, setLama] = useState(String(p?.lama ?? '')), [satuan, setSatuan] = useState<string>(p?.satuan ?? 'bulan'), [harga, setHarga] = useState(p ? String(p.harga) : ''), [promo, setPromo] = useState(p?.harga_promo ? String(p.harga_promo) : ''), [ket, setKet] = useState(p?.keterangan ?? ''), [tampil, setTampil] = useState(p?.tampil ?? true), [hemat, setHemat] = useState(p?.paling_hemat ?? false);
  return <Sheet title={p ? 'Ubah paket' : 'Tambah paket'} submit="Simpan" onClose={onClose} onSubmit={async () => {
    need(nama.trim(), 'Isi nama paketnya.'); need(Number(lama) > 0 && Number(lama) <= (satuan === 'bulan' ? 120 : 3650), 'Isi lama paketnya, paling lama 10 tahun.'); need(Number(harga) > 0, 'Isi harga normalnya.'); need(!Number(promo) || Number(promo) < Number(harga), 'Harga promo harus lebih murah dari harga normal.');
    await rpc('admin_simpan_paket', { p_id: p?.id ?? null, p_nama: nama.trim(), p_lama: Number(lama), p_satuan: satuan, p_harga: Number(harga), p_promo: Number(promo) || null, p_keterangan: ket.trim(), p_tampil: tampil, p_hemat: hemat && tampil }); await selesai(); return 'Paket tersimpan.';
  }}><Field label="Nama" value={nama} maxLength={40} placeholder="Contoh: 3 bulan" onChange={(e) => setNama(e.target.value)} /><Two><Field label="Lama" inputMode="numeric" value={lama} onChange={(e) => setLama(digits(e.target.value).slice(0, 4))} /><Pick label="Satuan" value={satuan} onChange={setSatuan} options={[['bulan', 'Bulan'], ['hari', 'Hari']]} /></Two><Two><MoneyField label="Harga normal" value={harga} onChange={setHarga} /><MoneyField label="Harga promo" value={promo} onChange={setPromo} /></Two><p className="muted -mt-1.5">Harga promo boleh dikosongkan. Dipakai hanya selama promo menyala.</p>
    <Field label="Keterangan singkat" value={ket} maxLength={80} hint="Tampil di bawah nama paket. Bila kosong, tampil selisih hematnya." onChange={(e) => setKet(e.target.value)} /><section className="card !py-1 lg:bg-inset"><Toggle title="Tampil di halaman Langganan" sub="Pelanggan bisa memilih paket ini" on={tampil} onChange={setTampil} /><div className="border-t border-line" /><Toggle title="Tandai “Paling hemat”" sub="Hanya satu paket yang bisa ditandai" on={hemat && tampil} disabled={!tampil} onChange={setHemat} /></section><p className="muted">Bila harga normalnya naik, pelanggan yang pernah membeli paket ini tetap membayar harga lama.</p></Sheet>;
}
function Promo({ onClose }: { onClose: () => void }) {
  const { app, paket, reload } = useAuth(), nyala = hargaOf(app).promo; const [on, setOn] = useState(true), [t, setT] = useState(nyala ? app.promo_until! : ''), ada = urutPaket(paket.filter((p) => p.tampil && p.harga_promo));
  return <Isian title="Harga promo" submit="Simpan" onClose={onClose} onSubmit={async () => { need(!on || t >= today(), 'Pilih tanggal berakhir mulai hari ini.'); need(!on || ada.length, 'Isi dulu harga promo di salah satu paket.'); const { error } = await supabase.from('app_settings').update({ promo_until: on ? t : null }).eq('id', true).select('id').single(); if (error) throw error; await reload(); return on ? 'Promo menyala.' : 'Promo dimatikan.'; }}>
    <Toggle title="Harga promo" sub={on ? 'Harga normal tampil dicoret' : 'Semua membayar harga normal'} on={on} onChange={setOn} />{on && <><Field label="Berlaku sampai" type="date" min={today()} value={t} onChange={(e) => setT(e.target.value)} /><p className="muted">{ada.length ? `Berlaku untuk ${ada.map((p) => `${p.nama} ${rp(Number(p.harga_promo))}`).join(', ')}. ` : ''}Setelah tanggal ini harga kembali normal sendiri. Yang mendaftar selama promo tetap membayar harga promo.</p></>}</Isian>;
}
export const Setelan = () => <Jaga min="super"><IsiSetelan /></Jaga>;
function IsiSetelan() {
  const { app, reload } = useAuth(), toast = useToast(), [v, setV] = useState(app);
  const t = (k: 'bank_name' | 'bank_account' | 'bank_holder' | 'whatsapp' | 'bot_username') => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const save = async () => {
    if (v.whatsapp.replace(/\D/g, '').length < 9) { toast('Nomor WhatsApp belum lengkap.', true); return; }
    const { error } = await supabase.from('app_settings').update({ trial_days: v.trial_days, whatsapp: v.whatsapp.trim(), bank_name: v.bank_name?.trim() ?? '', bank_account: v.bank_account?.trim() ?? '', bank_holder: v.bank_holder?.trim() ?? '', bot_username: v.bot_username.trim().replace(/^@|^https:\/\/t\.me\//, '') }).eq('id', true).select('id').single();
    if (error) toast(tolak(error), true); else { await reload(); toast('Pengaturan tersimpan.'); }
  };
  return <Page title="Pengaturan pembayaran" back="/admin/paket" actions={<Do run={save}>Simpan</Do>}><Grid>
    <Card title="Tujuan transfer"><div className="flex flex-col gap-3"><Field label="Nama bank" {...t('bank_name')} /><Field label="Nomor rekening" inputMode="numeric" {...t('bank_account')} /><Field label="Atas nama" {...t('bank_holder')} /><Field label="WhatsApp konfirmasi" inputMode="tel" {...t('whatsapp')} /><p className="muted">Selama nomor rekening kosong, halaman Langganan hanya menampilkan tombol WhatsApp.</p></div></Card>
    <div className="flex flex-col gap-3 lg:gap-5"><Card title="Masa gratis"><Field label="Lama masa gratis (hari)" inputMode="numeric" value={v.trial_days} hint="Berlaku untuk pendaftar berikutnya" onChange={(e) => setV({ ...v, trial_days: Math.min(365, Number(digits(e.target.value) || 0)) })} /></Card><Card title="Bot Telegram resmi"><Field label="Username bot" placeholder="contoh_bot" hint="Tanpa @. Token bot tidak diisi di sini, tetapi di Supabase." {...t('bot_username')} /></Card></div>
  </Grid><Do className="btn lg:hidden" run={save}>Simpan</Do></Page>;
}

// ---------------------------------------------------------------- Tim
interface TRiwayat { id: number; waktu: string; pelaku: string | null; pelaku_nama: string; sasaran_nama: string; isi: string; rinci: string }
const IZIN: [string, Peran][] = [['Periksa bukti', 'petugas'], ['Lihat pengguna', 'admin'], ['Atur masa aktif', 'admin'], ['Nonaktifkan akun', 'admin'], ['Lihat pendapatan', 'super'], ['Ubah harga', 'super'], ['Hapus akun', 'super'], ['Atur tim', 'super']];
const useRiwayat = (n: number) => useQuery(async () => { const { data, error } = await supabase.from('riwayat_admin').select('*').order('id', { ascending: false }).limit(n); if (error) throw error; return data as TRiwayat[]; }, [n]);
function BarisRiwayat({ r }: { r: TRiwayat }) {
  const { profile } = useAuth(), w = new Date(r.waktu), jam = `${String(w.getHours()).padStart(2, '0')}.${String(w.getMinutes()).padStart(2, '0')}`;
  return <Row title={`${r.pelaku === profile?.id ? 'Anda' : r.pelaku_nama} ${r.isi.replace('{n}', () => r.sasaran_nama)}`} sub={`${r.rinci ? `${r.rinci}, ` : ''}${kapan(r.waktu).toLowerCase()} ${jam}`} />;
}
export const Tim = () => <Jaga min="super"><DaftarTim /></Jaga>;
function DaftarTim() {
  const { profile } = useAuth(), q = useQuery(async () => { const { data, error } = await supabase.from('profiles').select('id,email,full_name,role,peran,terakhir_dibuka,created_at').eq('role', 'admin').order('created_at'); if (error) throw error; return data as Profile[]; }, []), r = useRiwayat(5), [ubah, setUbah] = useState<Profile | 'baru' | null>(null);
  return <Kerangka tab="/admin/tim"><Grid><div className="flex flex-col gap-3">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <section className="card !py-1">{q.data.map((p) => { const aku = p.id === profile?.id, isi = <><span className="min-w-0 flex-1"><span className="block [overflow-wrap:anywhere]">{p.full_name || 'Tanpa nama'}</span><span className="muted block truncate">{p.email}</span></span><span className="shrink-0 text-right"><span className="block text-sm font-semibold">{NAMA[peranOf(p)!]}</span><span className="muted block">{aku ? 'Anda' : kapan(p.terakhir_dibuka)}</span></span></>, c = 'flex min-h-[64px] w-full items-center gap-3 border-line py-2 text-left [&+&]:border-t'; return aku ? <div key={p.id} className={`${c} border-t first:border-t-0`}>{isi}</div> : <button key={p.id} type="button" aria-label={`Ubah peran ${namaOf(p)}`} className={`${c} border-t first:border-t-0`} onClick={() => setUbah(p)}>{isi}{Panah}</button>; })}</section>}<button type="button" className="btn" onClick={() => setUbah('baru')}>Tambah anggota tim</button></div>
    <Card title="Riwayat tindakan" action={<Link to="/admin/riwayat" className="btn-text min-h-[28px] text-sm">Lihat semua</Link>}>{r.data?.length ? r.data.map((x) => <BarisRiwayat key={x.id} r={x} />) : <Empty>{r.data ? 'Belum ada tindakan.' : 'Memuat…'}</Empty>}</Card></Grid>
    {ubah && <Anggota p={ubah === 'baru' ? null : ubah} onClose={() => setUbah(null)} selesai={() => { q.retry(); r.retry(); }} />}
  </Kerangka>;
}
function Anggota({ p, onClose, selesai }: { p: Profile | null; onClose: () => void; selesai: () => void }) {
  const [email, setEmail] = useState(p?.email ?? ''), [peran, setPeran] = useState<Peran>(p ? peranOf(p)! : 'petugas'), t = { petugas: 0, admin: 1, super: 2 };
  const isi: [Peran, string][] = [['petugas', 'Hanya memeriksa bukti transfer'], ['admin', 'Memeriksa bukti dan mengelola pengguna'], ['super', 'Semua hal, termasuk harga, paket, dan tim']];
  return <Sheet title={p ? `Peran ${namaOf(p)}` : 'Tambah anggota tim'} submit={p ? 'Simpan' : 'Tambahkan'} onClose={onClose} danger={p ? { text: 'Keluarkan dari tim', ask: `Keluarkan ${namaOf(p)} dari tim? Akunnya tetap ada sebagai pengguna biasa.`, run: async () => { await rpc('admin_tim', { p_email: p.email, p_peran: null }); selesai(); return 'Dikeluarkan dari tim.'; } } : undefined} onSubmit={async () => {
    need(email.includes('@'), 'Isi email akunnya.'); need(peran !== 'super' || (p && peranOf(p) === 'super') || window.confirm(`Jadikan ${email.trim()} Super admin? Ia bisa mengubah harga, tim, dan menghapus akun.`), 'Belum disimpan.'); await rpc('admin_tim', { p_email: email.trim(), p_peran: peran }); selesai(); return p ? 'Peran tersimpan.' : 'Anggota ditambahkan.';
  }}>{!p && <Field label="Email akun Kashari" type="email" autoCapitalize="none" placeholder="nama@email.com" hint="Orangnya harus sudah punya akun Kashari" value={email} onChange={(e) => setEmail(e.target.value)} />}
    <fieldset className="flex flex-col gap-2"><legend className="mb-1.5 text-sm">Peran</legend>{isi.map(([v, k]) => <label key={v} className={`flex cursor-pointer items-center gap-3.5 rounded-[18px] border-2 bg-card px-4 py-3 ${peran === v ? 'border-accent' : 'border-line2'}`}><input type="radio" name="peran" checked={peran === v} onChange={() => setPeran(v)} className="h-5 w-5 accent-[#a78bfa]" /><span><span className="block font-semibold">{NAMA[v]}</span><span className="muted block">{k}</span></span></label>)}</fieldset>
    <section className="card lg:bg-inset"><h3 className="h2 mb-1">Yang bisa dilakukan {NAMA[peran]}</h3><ul>{IZIN.map(([k, m]) => { const on = t[peran] >= t[m]; return <li key={k} className={`flex min-h-[38px] items-center justify-between border-line [&+&]:border-t ${on ? '' : 'text-muted'}`}>{k}<span className={on ? 'text-up' : 'text-muted'}>{on ? 'Bisa' : 'Tidak'}</span></li>; })}</ul></section></Sheet>;
}
export const Riwayat = () => <Jaga min="super"><SemuaRiwayat /></Jaga>;
function SemuaRiwayat() { const q = useRiwayat(200); return <Page title="Riwayat tindakan" sub="200 tindakan terakhir" back="/admin/tim">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : <Card>{q.data.length ? q.data.map((x) => <BarisRiwayat key={x.id} r={x} />) : <Empty>Belum ada tindakan.</Empty>}</Card>}</Page>; }
