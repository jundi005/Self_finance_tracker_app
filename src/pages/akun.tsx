import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorText, publicConfig, rpc, supabase } from '../lib/supabase.ts';
import { hargaOf } from '../lib/harga.ts';
import { hargaKini, hemat, per, urutPaket } from '../lib/paket.ts';
import { newId, rp, waLabel, waLink } from '../lib/format.ts';
import { dateText, diffDays, iso, today } from '../lib/dates.ts';
import { biometricAvailable, clearDevice, disableBiometric, enableBiometric, hasBiometric, hasPin, removePin, setPin } from '../lib/pin.ts';
import { exportAll } from '../lib/export.ts';
import { kirimFoto, shrink } from '../lib/gambar.ts';
import { disablePush, enablePush, forgetPush, lepasPerangkatLain, pushState, rememberWidget, type PushState } from '../lib/push.ts';
import type { Paket, PaymentRequest, Settings, Subscription } from '../types.ts';
import { peranOf, useAuth } from '../state/auth.tsx';
import { sum, useData, useQuery } from '../state/data.tsx';
import { useAlerts } from '../state/alerts.ts';
import { useToast } from '../state/toast.tsx';
import { Card, ChatSample, Empty, Failed, Field, Icon, Loading, Password, Pick, Row, Seg, Toggle } from '../ui/kit.tsx';
import { FormError, need, Sheet } from '../ui/forms.tsx';
import { Do, Grid, Page } from '../ui/shell.tsx';
import { useTasks } from './produktivitas.tsx';

const localDate = (t: string) => iso(new Date(t));
export const daysLeft = (t: string) => Math.max(0, Math.ceil((new Date(t).getTime() - Date.now()) / 864e5));
const Chevron = <span className="text-muted"><Icon name="next" size={18} /></span>;
interface TgLink { telegram_name: string | null; reminders: boolean; linked_at: string }
const loadLink = async (uid: string) => { const { data, error } = await supabase.from('telegram_links').select('telegram_name,reminders,linked_at').eq('user_id', uid).maybeSingle(); if (error) throw error; return { link: data as TgLink | null }; };

function useDownload() {
  const toast = useToast();
  return async () => { try { await exportAll(); toast('Data sudah diunduh.'); } catch (e) { toast(errorText(e), true); } };
}
function useStatusText() {
  const { profile, active, endsAt } = useAuth();
  if (profile?.nonaktif_sejak) return 'Akun dinonaktifkan';
  if (profile?.role === 'admin') return 'Anggota tim, aktif tanpa batas waktu';
  const kind = profile?.status === 'premium' ? 'Aktif' : 'Trial';
  return !active ? (kind === 'Trial' ? 'Trial sudah berakhir' : 'Masa aktif sudah berakhir') : endsAt ? `${kind}, sisa ${daysLeft(endsAt)} hari` : 'Aktif tanpa batas waktu';
}

export function Lainnya() {
  const d = useData(), { app, session, profile, signOut } = useAuth(), status = useStatusText(), nav = useNavigate();
  const tg = useQuery(() => loadLink(session!.user.id), []);
  const live = d.debts.filter((x) => x.remaining_amount > 0), soon = live.filter((x) => x.due_date && diffDays(x.due_date, today()) <= 3).length, budget = sum(d.budgets, (b) => Number(b.amount));
  const item = (to: string, title: string, sub: string) => <Link key={to} to={to} className="block text-ink"><Row title={title} sub={sub} right={Chevron} /></Link>;
  return (
    <Page title="Lainnya">
      <Grid>
        <section><h2 className="mb-1.5 px-1 text-sm text-muted">Keuangan</h2><div className="card">
          {item('/rekening', 'Rekening', d.open.length ? `${d.open.length} rekening, ${rp(d.saldo)}` : 'Belum ada rekening')}
          {item('/hutang', 'Hutang dan piutang', soon ? `${soon} perlu diperhatikan` : live.length ? `${live.length} masih berjalan` : 'Tidak ada yang berjalan')}
          {item('/laporan', 'Laporan', 'Ringkasan dan ekspor')}
          {item('/budget', 'Budget dan kategori', budget ? `${rp(budget)} untuk ${d.period.label}` : 'Belum diatur')}
          {d.extra && <>{item('/berulang', 'Transaksi berulang', d.recurring.length ? `${d.recurring.filter((x) => x.is_active).length} aktif` : 'Gaji, kos, dan langganan')}{d.plus && item('/tabungan', 'Tabungan', 'Terpisah dari saldo harian')}{d.penitip && item('/titipan', 'Titipan', d.titipan > 0 ? `${rp(d.titipan)} milik orang lain` : 'Uang orang lain yang Anda pegang')}{item('/impor', 'Impor dari Excel', 'Pindahkan catatan lama')}</>}
          {item('/bisnis', 'Bisnis', d.businesses.length ? d.businesses.slice(0, 3).map((b) => b.name).join(', ') : 'Belum ada bisnis')}
        </div></section>
        <section><h2 className="mb-1.5 px-1 text-sm text-muted">Akun</h2><div className="card">
          {item('/telegram', 'Telegram', tg.data ? (tg.data.link ? 'Terhubung' : 'Belum terhubung') : 'Catat lewat chat')}
          {item('/widget', 'Widget HP', 'Tugas, ide, dan saldo di layar utama')}
          {item('/langganan', 'Langganan', status)}
          {item('/profil', 'Profil dan keamanan', 'Kata sandi, PIN, kalender Hijriah')}
          {item('/panduan', 'Panduan', 'Cara memakai, dengan gambar')}
          <a href={waLink(app.whatsapp, 'Assalamu’alaikum, saya butuh bantuan soal Kashari.')} target="_blank" rel="noopener noreferrer" className="block text-ink"><Row title="Bantuan" sub={`WhatsApp ${waLabel(app.whatsapp)}`} right={Chevron} /></a>
          {app.versi ? peranOf(profile) && item('/admin', 'Admin', peranOf(profile) === 'petugas' ? 'Periksa bukti transfer' : peranOf(profile) === 'super' ? 'Pengguna, paket, dan tim' : 'Bukti transfer dan pengguna') : profile?.role === 'admin' && <>{item('/admin', 'Admin: pengguna', 'Perpanjang masa aktif')}{item('/admin/pembayaran', 'Admin: pembayaran', 'Rekening, harga, dan bot')}</>}
        </div></section>
      </Grid>
      <Do className="btn-danger lg:hidden" run={async () => { await signOut(); nav('/masuk', { replace: true }); }}>Keluar</Do>
    </Page>
  );
}


export function Telegram() {
  const { session, app, settings, saveSettings } = useAuth(), toast = useToast(); const uid = session!.user.id;
  const q = useQuery(() => loadLink(uid), [uid]); const link = q.data?.link;
  const [code, setCode] = useState(''), [waiting, setWaiting] = useState(false), [failed, setFailed] = useState(false); const bot = app.bot_username.replace(/^@/, '');
  const needCode = !!q.data && !link && !!bot;
  // Kode disiapkan lebih dulu supaya tombolnya tautan biasa: browser ponsel memblokir jendela yang dibuka belakangan.
  useEffect(() => { if (!needCode) return; const get = () => rpc<string>('create_telegram_code').then((c) => { setCode(c); setFailed(false); }, () => setFailed(true)); void get(); const t = setInterval(() => void get(), 13 * 60000); return () => clearInterval(t); }, [needCode]);
  const { set } = q;
  useEffect(() => { if (!waiting || link) return; const t = setInterval(() => { loadLink(uid).then((r) => { if (r.link) { set(r); setWaiting(false); toast('Telegram terhubung.'); } }, () => {}); }, 3000); return () => clearInterval(t); }, [waiting, link, uid]); // eslint-disable-line
  if (q.failed) return <Page title="Telegram" back="/lainnya"><Failed retry={q.retry} /></Page>;
  if (!q.data) return <Page title="Telegram" back="/lainnya"><Loading /></Page>;
  if (link) return (
    <Page title="Telegram" back="/lainnya">
      <Grid>
        <div className="flex flex-col gap-3 lg:gap-5">
          <Card><Row title="Terhubung ke Telegram" sub={`${link.telegram_name ? link.telegram_name + ', sejak ' : 'Sejak '}${dateText(localDate(link.linked_at), settings.calendar)}`} right={<span className="text-up">Aktif</span>} />{bot && <a href={`https://t.me/${bot}`} target="_blank" rel="noopener noreferrer" className="btn-2 mt-2 w-full">Buka @{bot}</a>}</Card>
          <Card>
            <Toggle title="Kirim pengingat ke Telegram" sub="Rutinitas, tugas, budget, dan jatuh tempo" on={link.reminders} onChange={async (on) => { set({ link: { ...link, reminders: on } }); const { error } = await supabase.from('telegram_links').update({ reminders: on }).eq('user_id', uid); if (error) { set({ link }); toast(errorText(error), true); } }} />
            <Toggle title="Ringkasan mingguan" sub="Setiap Ahad jam 20.00" on={settings.weekly_summary && link.reminders} disabled={!link.reminders} onChange={(on) => void saveSettings({ weekly_summary: on }).catch((e) => toast(errorText(e), true))} />
          </Card>
          <Do className="btn-danger" confirm="Putuskan Telegram? Anda tidak bisa mencatat lewat chat sampai dihubungkan lagi." run={async () => { const { error } = await supabase.from('telegram_links').delete().eq('user_id', uid); if (error) toast(errorText(error), true); else { set({ link: null }); toast('Telegram diputuskan.'); } }}>Putuskan Telegram</Do>
        </div>
        <Card title="Contoh pesan">{[['makan siang 25rb', 'Mencatat pengeluaran'], ['bensin 20rb pakai Bank', 'Memilih rekening'], ['beli buku 40rb kategori Kebutuhan', 'Memilih budget atau kategori'], ['tugas kirim laporan besok', 'Menambah tugas'], ['saldo', 'Melihat saldo dan sisa budget'], ['batal', 'Membatalkan catatan terakhir dari chat']].map(([a, b]) => <Row key={a} title={a} sub={b} />)}<Link to="/panduan-telegram" className="btn-2 mt-2 w-full">Lihat semua contoh pesan</Link></Card>
      </Grid>
    </Page>
  );
  return (
    <Page title="Telegram" back="/lainnya">
      <Grid>
        <div className="flex flex-col gap-3">
          <h2 className="text-[22px] leading-7">Catat pengeluaran lewat chat</h2>
          {bot ? <><p className="text-body">Tekan tombol di bawah, lalu tekan Start di Telegram. Akun langsung terhubung.</p>
            {failed ? <p role="alert" className="text-down">Tautan belum bisa dibuat. Muat ulang halaman ini.</p> : <a href={code ? `https://t.me/${bot}?start=${code}` : undefined} aria-disabled={!code} target="_blank" rel="noopener noreferrer" onClick={() => setWaiting(true)} className="btn">Hubungkan Telegram</a>}
            {waiting && <p role="status" className="muted">Menunggu Anda menekan Start di Telegram…</p>}
            <p className="muted">Bot resmi: @{bot}. Bila nominal tidak jelas, bot bertanya dulu sebelum mencatat.</p><Link to="/panduan-telegram" className="btn-text self-start">Lihat semua contoh pesan</Link></>
            : <p className="text-body">Bot Telegram sedang disiapkan. Sementara ini, catat langsung dari aplikasi.</p>}
        </div>
        <ChatSample />
      </Grid>
    </Page>
  );
}

interface Device { id: string; name: string; created_at: string; last_used: string }
/** Dibuka dari widget di HP. Aplikasi menerima kode sekali pakai, lalu menukarnya sendiri dengan kunci widget. */
export function Widget() {
  const { settings, profile } = useAuth(), toast = useToast(), [params] = useSearchParams(), [link, setLink] = useState('');
  const challenge = params.get('c') ?? '', state = params.get('s') ?? '', name = params.get('n') ?? '', asked = /^[0-9a-f]{64}$/.test(challenge) && /^[0-9a-f]{32}$/.test(state);
  const q = useQuery(async () => { const { data, error } = await supabase.from('widget_devices').select('id,name,created_at,last_used').order('created_at', { ascending: false }); if (error) throw error; return data as Device[]; }, []);
  useEffect(() => { sessionStorage.removeItem('sft_tujuan'); }, []);
  const connect = async () => {
    try {
      const r = await rpc<{ kode: string; id: string }>('create_widget_code', { p_challenge: challenge, p_name: name });
      rememberWidget(r.id);
      const extra = Object.entries({ kode: r.kode, s: state, url: publicConfig.url, kunci: publicConfig.key }).map(([k, v]) => `S.${k}=${encodeURIComponent(v)};`).join('');
      const to = `intent://widget#Intent;scheme=kashari;package=id.kashari.app;${extra}end`; setLink(to); window.location.href = to;
    } catch (e) { toast(errorText(e), true); }
  };
  return (
    <Page title="Widget HP" back="/lainnya">
      <Grid>
        {asked ? <Card title="Hubungkan widget"><p className="mb-3 text-body">Widget di HP ini akan menampilkan tugas, rutinitas, ide, dan saldo akun {profile?.email}. Siapa pun yang memegang HP ini bisa melihat dan mencentang tugas Anda, serta menambah ide.</p><Do run={connect} className="btn w-full">Hubungkan widget</Do>{link && <p className="mt-3 text-body">Kalau aplikasi tidak terbuka sendiri, <a href={link} className="underline">buka aplikasi Kashari</a>. Kodenya berlaku 5 menit.</p>}</Card>
          : <Card title="Cara memasang"><ol className="list-inside list-decimal text-body [&>li]:py-0.5"><li>Pasang aplikasi Android dari <Link to="/unduh">halaman unduhan</Link></li><li>Tekan lama layar utama HP, lalu pilih Widget</li><li>Cari Kashari dan pilih ukurannya</li><li>Tekan Hubungkan akun di widget itu</li></ol></Card>}
        <Card title="HP yang terhubung">{q.failed ? <Failed retry={q.retry} /> : !q.data ? <Loading /> : q.data.length ? q.data.map((d) => <Row key={d.id} title={d.name} sub={`Terhubung ${dateText(localDate(d.created_at), settings.calendar)}`} right={<Do className="btn-text text-sm font-normal text-down" confirm={`Putuskan widget di ${d.name}?`} run={async () => { const { error } = await supabase.from('widget_devices').delete().eq('id', d.id); if (error) toast(errorText(error), true); else { q.set(q.data!.filter((x) => x.id !== d.id)); toast('Widget diputuskan.'); } }}>Putuskan</Do>} />) : <Empty>Belum ada widget yang terhubung.</Empty>}</Card>
      </Grid>
    </Page>
  );
}

export function Langganan() {
  const { app, paket, active, profile, session, settings, reload, endsAt } = useAuth(); useEffect(() => { void reload(); }, [reload]); const status = useStatusText(), download = useDownload(); const [pilih, setPilih] = useState('');
  const q = useQuery(async () => { const { data, error } = await supabase.from('payments').select('id,plan,amount,ends_at,created_at').eq('user_id', session!.user.id).order('created_at', { ascending: false }).limit(24); if (error) throw error; return data as Subscription[]; }, []);
  // Kiriman bukti terakhir. "null" berarti server belum mendukung, jadi hanya WhatsApp yang ditawarkan.
  const req = useQuery(async () => { const { data, error } = await supabase.from('payment_requests').select('id,plan,amount,status,note,created_at').eq('user_id', session!.user.id).neq('status', 'diganti').order('created_at', { ascending: false }).limit(1); return { ready: !error, last: (data?.[0] ?? null) as PaymentRequest | null }; }, []);
  const toast = useToast(), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), last = req.data?.last, wait = last?.status === 'menunggu', upload = !!req.data?.ready && !!app.bank_account && !profile?.nonaktif_sejak;
  const send = async (f?: File) => {
    if (!f) return; setBusy(true);
    try { const path = await kirimFoto('bukti', session!.user.id, f); await rpc('request_payment', { p_id: newId(), p_plan: plan.id, p_path: path }); req.retry(); toast('Bukti terkirim. Admin akan memeriksanya.'); }
    catch (e) { toast(errorText(e), true); } finally { setBusy(false); if (pick.current) pick.current.value = ''; }
  };
  // Harga pribadi dari server: bisa lebih murah dari harga umum bila mendaftar saat promo.
  const mine = useQuery(() => rpc<{ month: number; year: number; tetap: boolean; harga?: Record<string, number> | null }>('my_prices', {}).catch(() => null), [app.monthly_price, app.yearly_price, app.promo_until, paket.map((p) => `${p.id}${p.harga}${p.harga_promo}`).join()]).data, h = hargaOf(app);
  const harga = (p: Paket) => Number(mine?.harga?.[p.id] ?? (p.id === 'month' ? mine?.month : p.id === 'year' ? mine?.year : undefined) ?? hargaKini(p, h.promo));
  const daftar = urutPaket(paket.filter((p) => p.tampil)).reverse(), plan = daftar.find((p) => p.id === pilih) ?? daftar.find((p) => p.paling_hemat) ?? daftar[0], price = harga(plan), name = plan.nama, namaPaket = (id: string) => paket.find((p) => p.id === id)?.nama ?? (id === 'khusus' ? 'Masa aktif khusus' : 'Langganan');
  const murah = daftar.some((p) => harga(p) < p.harga), khusus = daftar.some((p) => harga(p) < hargaKini(p, false)) && !!mine?.tetap;
  const card = (p: Paket) => { const n = harga(p), x = hemat(p, daftar, harga), on = p.id === plan.id; return <label key={p.id} className={`flex cursor-pointer items-center gap-3.5 rounded-[18px] border-2 bg-card px-4 py-3.5 ${on ? 'border-accent' : 'border-line2'}`}><input type="radio" name="paket" checked={on} onChange={() => setPilih(p.id)} className="h-5 w-5 shrink-0 accent-[#a78bfa]" /><span className="min-w-0 flex-1"><span className="block text-base font-semibold [overflow-wrap:anywhere]">{p.nama}</span>{p.paling_hemat && <span className="block text-[13px] font-semibold leading-[18px] text-up">Paling hemat</span>}<span className="muted">{p.keterangan || (x > 0 ? `Hemat ${rp(x)}` : `Sekali bayar, ${p.lama} ${p.satuan}`)}</span></span><span className="shrink-0 text-right">{p.harga > n && <span className="muted block"><span className="sr-only">Harga normal </span><s>{rp(p.harga)}</s></span>}<span className="block text-lg font-bold">{rp(n)}</span><span className="muted">{per(p)}</span></span></label>; };
  const wa = <a className={upload ? 'btn-2' : 'btn'} target="_blank" rel="noopener noreferrer" href={waLink(app.whatsapp, `Assalamu’alaikum, saya ingin mengaktifkan paket ${name} (${rp(price)}) Kashari. Email akun: ${profile?.email ?? ''}`)}>{upload ? 'Tanya admin' : `Konfirmasi ke ${waLabel(app.whatsapp)}`}</a>;
  return (
    <Page title="Langganan" sub={active ? (endsAt && profile?.role !== 'admin' ? `${status}, sampai ${dateText(localDate(endsAt), settings.calendar)}` : status) : undefined} back="/lainnya" actions={<Do className="btn-2" run={download}>Unduh data saya</Do>}>
      {!active && <div><h2 className="text-[22px] leading-7">{status}</h2><p className="mt-1 text-body">{profile?.nonaktif_sejak ? 'Data Anda tetap bisa dilihat dan diunduh. Hubungi admin untuk mengaktifkannya lagi.' : 'Data Anda tetap aman. Pilih paket untuk mencatat lagi.'}</p></div>}
      <Grid>
        <fieldset className="flex flex-col gap-3"><legend className="sr-only">Pilih paket</legend>{daftar.map(card)}<p className="muted">Semua paket berisi semua fitur.{murah && (khusus ? ' Harga ini tetap berlaku untuk Anda saat memperpanjang.' : h.promo ? ` Harga promo sampai ${dateText(h.until!, settings.calendar)}.` : '')}</p></fieldset>
        <div className="flex flex-col gap-3">
          <Card title="Cara membayar"><ol className="list-inside list-decimal text-body [&>li]:py-0.5">{app.bank_account ? <><li>Transfer {rp(price)} ke {app.bank_name} <strong className="select-all text-ink">{app.bank_account}</strong>{app.bank_holder ? `, atas nama ${app.bank_holder}` : ''}</li><li>{upload ? 'Kirim foto atau tangkapan layar bukti transfer' : 'Kirim bukti lewat WhatsApp'}</li></> : <li>Hubungi admin lewat WhatsApp untuk cara pembayaran</li>}<li>{upload ? 'Paket aktif setelah admin memeriksa' : 'Admin mengaktifkan paket'}</li></ol></Card>
          {last && wait && <div role="status" className="rounded-2xl bg-active px-4 py-3"><p className="font-semibold">Bukti sedang diperiksa</p><p className="text-sm text-body">Paket {namaPaket(last.plan)}, {rp(last.amount)}, dikirim {dateText(localDate(last.created_at), settings.calendar)}.</p></div>}
          {last?.status === 'ditolak' && <div role="status" className="rounded-2xl bg-[#3b1a2b] px-4 py-3 text-down"><p className="font-semibold">Bukti belum bisa diterima</p><p className="text-sm">{last.note || 'Kirim ulang bukti yang terbaca jelas.'}</p></div>}
          {upload && <><input ref={pick} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Pilih bukti transfer" onChange={(e) => void send(e.target.files?.[0])} /><button type="button" disabled={busy} className={wait ? 'btn-2' : 'btn'} onClick={() => pick.current?.click()}>{busy ? 'Mengirim…' : wait ? 'Ganti bukti transfer' : 'Kirim bukti transfer'}</button></>}
          {wa}<p className="muted">Masa aktif baru ditambahkan ke sisa masa aktif Anda.</p>
        </div>
      </Grid>
      <Card title="Riwayat pembayaran">{q.failed ? <Failed retry={q.retry} /> : q.data?.length ? q.data.map((p) => <Row key={p.id} title={p.plan === 'khusus' ? namaPaket(p.plan) : `Paket ${namaPaket(p.plan)}`} sub={`${dateText(localDate(p.created_at), settings.calendar)}, berlaku sampai ${dateText(localDate(p.ends_at), settings.calendar)}`} right={rp(p.amount)} />) : <Empty>Belum ada pembayaran.</Empty>}</Card>
      <Do className="btn-text lg:hidden" run={download}>Unduh data saya</Do>
    </Page>
  );
}

type Dialog = '' | 'pin' | 'sandi' | 'hapus';
export function Profil() {
  const { profile, settings, saveSettings, reload, session } = useAuth(), toast = useToast(), download = useDownload(); const uid = session!.user.id;
  const [name, setName] = useState(profile?.full_name ?? ''), [open, setOpen] = useState<Dialog>(''), [, redraw] = useState(0), [bio, setBio] = useState(false), [busy, setBusy] = useState(false); const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { void biometricAvailable().then(setBio); }, []);
  const put = (s: Partial<Settings>) => void saveSettings(s).then(() => toast('Tersimpan.'), (e) => toast(errorText(e), true));
  const save = async () => { try { await rpc('save_profile', { p_name: name }); await reload(); toast('Tersimpan.'); } catch (e) { toast(errorText(e), true); } };
  const photo = async (f?: File) => {
    if (!f) return; setBusy(true);
    try {
      const blob = await shrink(f).catch(() => { throw new FormError('Gambar tidak bisa dibaca. Pakai JPG atau PNG.'); }), path = `${uid}/foto-${Date.now()}.jpg`, box = supabase.storage.from('avatars');
      const { data: old } = await box.list(uid); const { error } = await box.upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw new FormError('Foto gagal diunggah. Coba lagi.');
      await rpc('save_profile', { p_name: name.trim() || profile?.full_name || 'Pengguna', p_avatar: box.getPublicUrl(path).data.publicUrl });
      if (old?.length) await box.remove(old.map((o) => `${uid}/${o.name}`)); await reload(); toast('Foto diperbarui.');
    } catch (e) { toast(e instanceof FormError ? e.message : errorText(e), true); } finally { setBusy(false); if (pick.current) pick.current.value = ''; }
  };
  const pin = hasPin(uid);
  return (
    <Page title="Profil dan keamanan" back="/lainnya">
      <div className="grid items-start gap-3 lg:grid-cols-2 lg:gap-5">
        <div className="flex flex-col gap-3 lg:gap-5">
          <Card title="Data diri"><div className="flex flex-col gap-3">
            {profile?.avatar_url && <img src={profile.avatar_url} alt="Foto profil" width={72} height={72} className="h-[72px] w-[72px] rounded-full object-cover" />}
            <Field label="Nama" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
            <Field label="Email" value={profile?.email ?? session?.user.email ?? ''} readOnly className="field text-muted" />
            <input ref={pick} type="file" accept="image/*" aria-label="Pilih foto" className="hidden" onChange={(e) => void photo(e.target.files?.[0])} />
            {name.trim() !== (profile?.full_name ?? '') && <Do run={save}>Simpan nama</Do>}
            <button type="button" className="btn-2" disabled={busy} onClick={() => pick.current?.click()}>{busy ? 'Mengunggah…' : 'Ganti foto'}</button></div></Card>
          <Card title="Tampilan dan waktu"><div className="flex flex-col gap-3"><div><div className="mb-1.5 text-sm">Kalender</div><Seg label="Kalender" value={settings.calendar} onChange={(calendar) => put({ calendar })} options={[['gregorian', 'Masehi'], ['hijri', 'Hijriah']]} /></div>
            <Pick label="Zona waktu" value={settings.timezone} onChange={(timezone) => put({ timezone })} options={[['Asia/Jakarta', 'WIB'], ['Asia/Makassar', 'WITA'], ['Asia/Jayapura', 'WIT']]} /></div></Card>
        </div>
        <div className="flex flex-col gap-3 lg:gap-5">
          <Card title="Pengingat"><PushToggle /><Toggle title="Peringatan budget" sub="Saat terpakai 80% dan 100%" on={settings.remind_budget} onChange={(v) => put({ remind_budget: v })} /><Toggle title="Rutinitas harian" sub="Yang belum selesai, setiap jam 20.00" on={settings.remind_routine} onChange={(v) => put({ remind_routine: v })} />{settings.remind_task !== undefined && <Toggle title="Tugas" sub="Hari ini dan yang terlambat, setiap jam 07.00" on={settings.remind_task} onChange={(v) => put({ remind_task: v })} />}<Toggle title="Jatuh tempo hutang" sub="3 hari dan 1 hari sebelumnya, serta di harinya" on={settings.remind_debt} onChange={(v) => put({ remind_debt: v })} /></Card>
          <Card title="Keamanan">
            <Toggle title="Kunci dengan PIN" sub="Di perangkat ini, terkunci lagi setelah 5 menit" on={pin} onChange={(on) => { if (on) setOpen('pin'); else if (window.confirm('Matikan kunci PIN?')) { removePin(uid); redraw((n) => n + 1); toast('Kunci PIN dimatikan.'); } }} />
            {bio && <Toggle title="Sidik jari atau wajah" sub={pin ? 'Sebagai pengganti PIN' : 'Nyalakan PIN lebih dulu'} disabled={!pin} on={hasBiometric(uid)} onChange={async (on) => { if (on) { try { await enableBiometric(uid, profile?.email ?? 'akun'); } catch { toast('Sidik jari atau wajah belum bisa dinyalakan.', true); } } else disableBiometric(uid); redraw((n) => n + 1); }} />}
            <button type="button" className="btn-2 mt-2 w-full" onClick={() => setOpen('sandi')}>Ganti kata sandi</button></Card>
          <Card title="Data Anda"><div className="flex flex-col"><Do className="btn-2 mt-1" run={download}>Unduh semua data</Do><button type="button" className="btn-danger mt-1" onClick={() => setOpen('hapus')}>Hapus akun</button><div className="flex justify-center gap-5 text-sm"><Link to="/privasi" className="btn-text text-sm">Kebijakan privasi</Link><Link to="/ketentuan" className="btn-text text-sm">Ketentuan</Link></div></div></Card>
        </div>
      </div>
      {open === 'pin' && <PinSheet close={() => { setOpen(''); redraw((n) => n + 1); }} />}{open === 'sandi' && <PasswordSheet close={() => setOpen('')} />}{open === 'hapus' && <DeleteSheet close={() => setOpen('')} />}
    </Page>
  );
}
function PinSheet({ close }: { close: () => void }) {
  const { session } = useAuth(); const [a, setA] = useState(''), [b, setB] = useState(''); const p = { inputMode: 'numeric' as const, type: 'password', maxLength: 6, autoComplete: 'off' }, d = (s: string) => s.replace(/\D/g, '');
  return <Sheet title="Buat PIN" submit="Nyalakan PIN" onClose={close} onSubmit={async () => { need(a.length === 6, 'PIN harus 6 angka.'); need(a === b, 'Kedua PIN belum sama.'); await setPin(session!.user.id, a); return 'Kunci PIN dinyalakan.'; }}><Field label="PIN 6 angka" value={a} onChange={(e) => setA(d(e.target.value))} autoFocus {...p} /><Field label="Ulangi PIN" value={b} onChange={(e) => setB(d(e.target.value))} {...p} /><p className="muted">PIN hanya mengunci layar aplikasi di perangkat ini. Bila lupa, keluar lalu masuk lagi dengan kata sandi.</p></Sheet>;
}
function PasswordSheet({ close }: { close: () => void }) {
  const { session } = useAuth(); const [o, setO] = useState(''), [a, setA] = useState(''), [b, setB] = useState('');
  return <Sheet title="Ganti kata sandi" submit="Simpan kata sandi" onClose={close} onSubmit={async () => {
    need(o, 'Isi kata sandi sekarang.'); need(a.length >= 8, 'Kata sandi baru minimal 8 karakter.'); need(a === b, 'Kedua kata sandi baru belum sama.');
    const chk = await supabase.auth.signInWithPassword({ email: session!.user.email!, password: o }); if (chk.error) throw /credentials/i.test(chk.error.message) ? new FormError('Kata sandi sekarang salah.') : chk.error;
    const { error } = await supabase.auth.updateUser({ password: a }); if (error) throw error; await supabase.auth.signOut({ scope: 'others' }); await lepasPerangkatLain(); return 'Kata sandi diganti. Perangkat lain sudah keluar.';
  }}><Password label="Kata sandi sekarang" autoComplete="current-password" value={o} onChange={(e) => setO(e.target.value)} /><Password label="Kata sandi baru" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /><Password label="Ulangi kata sandi baru" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></Sheet>;
}
function DeleteSheet({ close }: { close: () => void }) {
  const [t, setT] = useState('');
  return <Sheet title="Hapus akun" submit="Hapus akun selamanya" onClose={close} onSubmit={async () => {
    need(t.trim().toUpperCase() === 'HAPUS', 'Ketik HAPUS untuk melanjutkan.'); const { error } = await supabase.functions.invoke('hapus-akun', { body: {} }); if (error) throw new FormError('Akun belum terhapus. Coba lagi, atau hubungi admin.');
    await forgetPush(); clearDevice(); await supabase.auth.signOut({ scope: 'local' }); window.location.assign('/');
  }}><p className="text-body">Semua catatan keuangan, rutinitas, dan sambungan Telegram dihapus dan tidak bisa dikembalikan. Unduh data Anda lebih dulu bila masih dibutuhkan.</p><Field label="Ketik HAPUS" value={t} autoComplete="off" onChange={(e) => setT(e.target.value)} /></Sheet>;
}

const PUSH: Record<PushState, string> = {
  memuat: 'Memeriksa perangkat…', nyala: 'Pengingat tetap masuk walau aplikasi ditutup', mati: 'Pengingat masuk walau aplikasi ditutup',
  'belum-siap': 'Sedang disiapkan. Coba lagi nanti.', ditolak: 'Diblokir di browser. Izinkan notifikasi untuk situs ini di pengaturan browser, lalu buka lagi halaman ini.',
  iphone: 'Di iPhone, tambahkan dulu Kashari ke layar utama lewat tombol Bagikan, lalu buka dari sana.', 'tidak-bisa': 'Browser ini belum mendukung notifikasi. Coba lewat Chrome.',
};
function PushToggle() {
  const { session } = useAuth(), toast = useToast(), uid = session!.user.id; const [s, setS] = useState<PushState>('memuat'), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; void pushState(uid).then((x) => { if (on) setS(x); }, () => { if (on) setS('belum-siap'); }); return () => { on = false; }; }, [uid]);
  const change = async (on: boolean) => {
    setBusy(true);
    try { if (on) { const r = await enablePush(uid); setS(r === 'ditolak' && Notification.permission === 'default' ? 'mati' : r); toast(r === 'nyala' ? 'Notifikasi dinyalakan.' : r === 'ditolak' ? 'Notifikasi belum diizinkan.' : 'Notifikasi sedang disiapkan.', r !== 'nyala'); } else { await disablePush(); setS('mati'); toast('Notifikasi dimatikan.'); } }
    catch { toast('Notifikasi belum bisa dinyalakan. Periksa internet, lalu coba lagi.', true); } finally { setBusy(false); }
  };
  const test = async () => { const { data, error } = await supabase.functions.invoke('pengingat', { body: { uji: true } }); toast(error || !data?.terkirim ? 'Contoh belum terkirim. Coba matikan lalu nyalakan lagi.' : 'Contoh dikirim. Lihat notifikasi HP Anda.', !!error || !data?.terkirim); };
  return <><Toggle title="Notifikasi di perangkat ini" sub={PUSH[s]} on={s === 'nyala'} disabled={busy || (s !== 'nyala' && s !== 'mati')} onChange={(v) => void change(v)} />{s === 'nyala' && <Do className="btn-text text-sm" run={test}>Kirim contoh</Do>}</>;
}

export function Notifikasi() {
  const alerts = useAlerts(), tasks = useTasks();
  const left = tasks.today.filter((x) => !x.on);
  return (
    <Page title="Notifikasi" back="/beranda">
      <Card title="Perlu diperhatikan">{alerts.length ? alerts.map((a) => <Link key={a.key} to={a.to} className="block text-ink"><Row title={a.title} sub={a.sub} right={Chevron} /></Link>) : <Empty>Tidak ada yang perlu diperhatikan sekarang.</Empty>}</Card>
      <Card title="Belum selesai hari ini">{left.length ? left.map((x) => <Link key={x.key} to="/produktivitas" className="block text-ink"><Row title={x.title} right={<span className="font-normal text-muted">{x.right}</span>} /></Link>) : <Empty>Semua rutinitas dan tugas hari ini sudah selesai.</Empty>}</Card>
      <Card title="Pengingat"><PushToggle /><Link to="/profil" className="btn-text text-sm">Atur jenis pengingat</Link></Card>
    </Page>
  );
}
