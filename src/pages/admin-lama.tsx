import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { errorText, fetchAll, rpc, supabase } from '../lib/supabase.ts';
import { digits, rp } from '../lib/format.ts';
import { dateText, iso } from '../lib/dates.ts';
import { lihatFoto } from '../lib/gambar.ts';
import type { PaymentRequest, Profile, Subscription } from '../types.ts';
import { isActive, useAuth } from '../state/auth.tsx';
import { useQuery } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Card, Empty, Failed, Field, Loading, MoneyField, Row, Seg, Stat, Toggle, Two } from '../ui/kit.tsx';
import { FormError, Sheet } from '../ui/forms.tsx';
import { Do, Grid, Page } from '../ui/shell.tsx';

type Kind = 'semua' | 'aktif' | 'trial' | 'habis';
const kindOf = (p: Profile): Kind => (!isActive(p) ? 'habis' : p.status === 'premium' || p.role === 'admin' ? 'aktif' : 'trial');
const label = (p: Profile) => (p.role === 'admin' ? 'Admin' : { aktif: 'Berbayar', trial: 'Trial', habis: 'Habis', semua: '' }[kindOf(p)]);
const until = (p: Profile) => { const t = p.status === 'premium' ? p.premium_ends_at : p.trial_ends_at; return p.role === 'admin' || (p.status === 'premium' && !t) ? 'tanpa batas' : t ? dateText(iso(new Date(t))) : '–'; };

/** Bukti transfer yang menunggu. Menyetujui langsung menambah masa aktif sesuai paketnya. */
function Bukti({ people, done }: { people: Profile[]; done: () => void }) {
  const toast = useToast(), [open, setOpen] = useState<{ r: PaymentRequest; url: string } | null>(null), [no, setNo] = useState<PaymentRequest | null>(null), [note, setNote] = useState('');
  const q = useQuery(async () => { const { data, error } = await supabase.from('payment_requests').select('*').eq('status', 'menunggu').order('created_at'); return (error ? [] : data) as PaymentRequest[]; }, []);
  if (!q.data?.length) return null;
  const who = (r: PaymentRequest) => people.find((p) => p.id === r.user_id), plan = (r: PaymentRequest) => (r.plan === 'year' ? 'Tahunan' : 'Bulanan');
  const accept = async (r: PaymentRequest) => { const e = await rpc<string>('admin_decide_payment', { p_id: r.id, p_ok: true }); q.retry(); done(); return `Aktif sampai ${dateText(iso(new Date(e)))}.`; };
  return (
    <Card title={`Bukti transfer menunggu (${q.data.length})`}>
      {q.data.map((r) => <div key={r.id} className="border-line py-2 [&+&]:border-t"><Row title={who(r)?.full_name || who(r)?.email || 'Pengguna'} sub={`${who(r)?.email ?? ''}, ${dateText(iso(new Date(r.created_at)))}`} right={<span className="text-right"><span className="block">{rp(r.amount)}</span><span className="muted font-normal">{plan(r)}</span></span>} />
        <div className="grid grid-cols-3 gap-2 lg:flex"><Do className="btn-2 min-h-[44px] px-2 text-sm lg:px-4" run={async () => { try { setOpen({ r, url: await lihatFoto('bukti', r.path) }); } catch { toast('Bukti belum bisa dibuka. Coba lagi.', true); } }}>Lihat bukti</Do><Do className="btn min-h-[44px] px-2 text-sm lg:px-4" confirm={`Setujui paket ${plan(r).toLowerCase()} ${rp(r.amount)} untuk ${who(r)?.full_name || who(r)?.email}? Pastikan uangnya sudah masuk.`} run={async () => { try { toast(await accept(r)); } catch (e) { toast(errorText(e), true); } }}>Setujui</Do><button type="button" className="btn-2 min-h-[44px] px-2 text-sm text-down lg:px-4" onClick={() => { setNote(''); setNo(r); }}>Tolak</button></div></div>)}
      {open && <Sheet title={`Bukti ${who(open.r)?.full_name || who(open.r)?.email || ''}`} submit={`Setujui, ${rp(open.r.amount)} sudah masuk`} onClose={() => setOpen(null)} onSubmit={() => accept(open.r)}><img src={open.url} alt="Bukti transfer" className="mx-auto max-h-[62vh] rounded-xl object-contain" /><p className="muted">Paket {plan(open.r).toLowerCase()}. Cocokkan jumlah, tanggal, dan nama pengirim dengan mutasi rekening Anda.</p></Sheet>}
      {no && <Sheet title="Tolak bukti transfer" submit="Tolak dan beri tahu" onClose={() => setNo(null)} onSubmit={async () => { if (!note.trim()) throw new FormError('Isi alasannya supaya pelanggan tahu apa yang perlu diperbaiki.'); await rpc('admin_decide_payment', { p_id: no.id, p_ok: false, p_note: note }); q.retry(); return 'Bukti ditolak.'; }}><Field label="Alasan untuk pelanggan" value={note} maxLength={300} autoFocus placeholder="Contoh: jumlah transfer kurang Rp5.000" onChange={(e) => setNote(e.target.value)} /></Sheet>}
    </Card>
  );
}

export function Admin() {
  const { profile } = useAuth(), toast = useToast(); const [f, setF] = useState<Kind>('semua'), [s, setS] = useState('');
  const q = useQuery(() => fetchAll<Profile>((a, b) => supabase.from('profiles').select('id,email,full_name,role,status,trial_ends_at,premium_ends_at,created_at').order('created_at', { ascending: false }).order('id').range(a, b)), []);
  if (profile?.role !== 'admin') return <Navigate to="/beranda" replace />;
  const all = q.data ?? [], count = (k: Kind) => all.filter((p) => p.role !== 'admin' && kindOf(p) === k).length;
  const rows = all.filter((p) => (f === 'semua' || kindOf(p) === f) && `${p.full_name} ${p.email}`.toLowerCase().includes(s.trim().toLowerCase()));
  const extend = (p: Profile, plan: 'month' | 'year') => <Do className="btn-2 min-h-[44px] whitespace-nowrap px-3.5 text-sm" confirm={`Tambah ${plan === 'year' ? '1 tahun' : '1 bulan'} untuk ${p.full_name || p.email}? Pembayarannya ikut tercatat.`} run={async () => { try { const e = await rpc<string>('admin_extend', { p_user: p.id, p_plan: plan }); toast(`Aktif sampai ${dateText(iso(new Date(e)))}.`); q.retry(); } catch (e) { toast(errorText(e), true); } }}>{plan === 'year' ? '+1 tahun' : '+1 bulan'}</Do>;
  return (
    <Page title="Pengguna" back="/lainnya" actions={<Link to="/admin/pembayaran" className="btn-2">Pengaturan pembayaran</Link>}>
      <Bukti people={all} done={q.retry} />
      <div className="grid grid-cols-3 gap-2.5 lg:gap-5"><Stat label="Berbayar" value={count('aktif')} tone="up" /><Stat label="Trial" value={count('trial')} /><Stat label="Habis" value={count('habis')} tone="down" /></div>
      <div className="flex flex-col gap-3 lg:flex-row"><input type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email" value={s} onChange={(e) => setS(e.target.value)} className="field lg:flex-1" /><div className="lg:w-[420px]"><Seg label="Status" value={f} onChange={setF} options={[['semua', 'Semua'], ['aktif', 'Berbayar'], ['trial', 'Trial'], ['habis', 'Habis']]} /></div></div>
      {q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : !rows.length ? <Card><Empty>Tidak ada pengguna yang cocok.</Empty></Card> : <>
        <div className="flex flex-col gap-3 lg:hidden">{rows.map((p) => <Card key={p.id}><Row title={p.full_name || 'Tanpa nama'} sub={p.email} right={<span className="text-right"><span className="block">{label(p)}</span><span className="muted font-normal">{until(p)}</span></span>} />{p.role !== 'admin' && <div className="mt-1 grid grid-cols-2 gap-2.5">{extend(p, 'month')}{extend(p, 'year')}</div>}</Card>)}</div>
        <div className="card hidden overflow-x-auto lg:block"><table className="t"><thead><tr><th scope="col">Nama</th><th scope="col">Email</th><th scope="col">Paket</th><th scope="col">Berlaku sampai</th><th scope="col">Perpanjang</th></tr></thead><tbody>{rows.map((p) => <tr key={p.id}><td className="font-semibold [overflow-wrap:anywhere]">{p.full_name || 'Tanpa nama'}</td><td className="[overflow-wrap:anywhere]">{p.email}</td><td className={kindOf(p) === 'habis' ? 'text-down' : ''}>{label(p)}</td><td>{until(p)}</td><td>{p.role !== 'admin' && <div className="flex gap-2">{extend(p, 'month')}{extend(p, 'year')}</div>}</td></tr>)}</tbody></table></div></>}
      <p className="muted">Admin hanya melihat data akun dan masa aktif, bukan catatan keuangan pengguna.</p>
    </Page>
  );
}

export function AdminBayar() {
  const { profile, app, reload } = useAuth(), toast = useToast(); const [v, setV] = useState(app), bisa = app.promo_until !== undefined, [promo, setPromo] = useState(!!app.promo_until);
  const q = useQuery(async () => { const { data, error } = await supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(50); if (error) throw error; const ids = [...new Set(data.map((x) => x.user_id))]; const p = await supabase.from('profiles').select('id,full_name,email').in('id', ids); if (p.error) throw p.error; return data.map((x) => ({ ...x, profiles: p.data.find((y) => y.id === x.user_id) })) as Paid[]; }, []);
  if (profile?.role !== 'admin') return <Navigate to="/beranda" replace />;
  const t = (k: 'bank_name' | 'bank_account' | 'bank_holder' | 'whatsapp' | 'bot_username') => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const save = async () => {
    if (promo && (!v.promo_until || !Number(v.promo_monthly) || !Number(v.promo_yearly) || Number(v.promo_monthly) >= v.monthly_price || Number(v.promo_yearly) >= v.yearly_price)) { toast('Isi tanggal berakhir, dan pastikan harga promo lebih murah dari harga normal.', true); return; }
    if (v.whatsapp.replace(/\D/g, '').length < 9) { toast('Nomor WhatsApp belum lengkap.', true); return; }
    const { error } = await supabase.from('app_settings').update({ monthly_price: v.monthly_price, yearly_price: v.yearly_price, ...(bisa ? { promo_monthly: promo ? v.promo_monthly : null, promo_yearly: promo ? v.promo_yearly : null, promo_until: promo ? v.promo_until : null } : {}), trial_days: v.trial_days, whatsapp: v.whatsapp.trim(), bank_name: v.bank_name?.trim() ?? '', bank_account: v.bank_account?.trim() ?? '', bank_holder: v.bank_holder?.trim() ?? '', bot_username: v.bot_username.trim().replace(/^@|^https:\/\/t\.me\//, '') }).eq('id', true).select().single();
    if (error) toast(errorText(error), true); else { await reload(); toast('Pengaturan tersimpan.'); }
  };
  return (
    <Page title="Pengaturan pembayaran" back="/admin" actions={<Do run={save}>Simpan</Do>}>
      <Grid>
        <Card title="Tujuan pembayaran"><div className="flex flex-col gap-3"><Field label="Nama bank" {...t('bank_name')} /><Field label="Nomor rekening" inputMode="numeric" {...t('bank_account')} /><Field label="Atas nama" {...t('bank_holder')} /><Field label="WhatsApp konfirmasi" inputMode="tel" {...t('whatsapp')} /><p className="muted">Selama nomor rekening kosong, halaman Langganan hanya menampilkan tombol WhatsApp.</p></div></Card>
        <div className="flex flex-col gap-3 lg:gap-5"><Card title="Harga dan trial"><div className="flex flex-col gap-3"><Two><MoneyField label={bisa ? 'Harga normal bulanan' : 'Harga bulanan'} value={String(v.monthly_price)} onChange={(x) => setV({ ...v, monthly_price: Number(x) })} /><MoneyField label={bisa ? 'Harga normal tahunan' : 'Harga tahunan'} value={String(v.yearly_price)} onChange={(x) => setV({ ...v, yearly_price: Number(x) })} /></Two>{bisa && <Toggle title="Harga promo" sub={promo ? 'Harga normal tampil dicoret' : 'Semua membayar harga normal'} on={promo} onChange={setPromo} />}{bisa && promo && <><Two><MoneyField label="Promo bulanan" value={String(v.promo_monthly ?? '')} onChange={(x) => setV({ ...v, promo_monthly: Number(x) })} /><MoneyField label="Promo tahunan" value={String(v.promo_yearly ?? '')} onChange={(x) => setV({ ...v, promo_yearly: Number(x) })} /></Two><Field label="Berlaku sampai" type="date" value={v.promo_until ?? ''} onChange={(e) => setV({ ...v, promo_until: e.target.value })} /><p className="muted">Setelah tanggal ini harga kembali normal sendiri. Yang mendaftar selama promo tetap membayar harga promo saat memperpanjang.</p></>}<Field label="Lama trial (hari)" inputMode="numeric" value={v.trial_days} onChange={(e) => setV({ ...v, trial_days: Math.min(365, Number(digits(e.target.value) || 0)) })} /><p className="muted">Harga ini dipakai di landing page dan halaman Langganan. Lama trial berlaku untuk pendaftar berikutnya.</p></div></Card>
          <Card title="Bot Telegram resmi"><Field label="Username bot" placeholder="contoh_bot" hint="Tanpa @. Token bot tidak diisi di sini, tetapi di Supabase." {...t('bot_username')} /></Card></div>
      </Grid>
      <Do className="btn lg:hidden" run={save}>Simpan</Do>
      <Card title="Pembayaran terakhir">{q.failed ? <Failed retry={q.retry} /> : q.data?.length ? q.data.map((p) => <Row key={p.id} title={p.profiles?.full_name || p.profiles?.email || 'Pengguna dihapus'} sub={`${p.plan === 'year' ? 'Tahunan' : 'Bulanan'}, ${dateText(iso(new Date(p.created_at)))}`} right={<span className="flex items-center gap-3">{rp(p.amount)}<Do className="btn-text text-sm font-normal text-down" confirm="Batalkan pembayaran ini? Masa aktif kembali seperti sebelumnya." run={async () => { try { await rpc('admin_undo_payment', { p_id: p.id }); q.retry(); toast('Pembayaran dibatalkan.'); } catch (e) { toast(errorText(e), true); } }}>Batalkan</Do></span>} />) : <Empty>Belum ada pembayaran.</Empty>}</Card>
    </Page>
  );
}
type Paid = Subscription & { profiles?: { full_name: string | null; email: string } };
