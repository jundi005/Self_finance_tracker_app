import { useEffect, useRef, useState } from 'react';
import { errorText, supabase } from '../lib/supabase.ts';
import { newId } from '../lib/format.ts';
import { clock, today } from '../lib/dates.ts';
import { pushOn } from '../lib/push.ts';
import { pecahIde } from '../lib/ide.ts';
import { hitungMundur, lamaTeks, menitAntara, menitJalan, saat, simpanJalan, sisaJalan, useJalan, useKini, type Jalan } from '../lib/fokus.ts';
import type { Blok } from '../types.ts';
import { notify } from '../state/alerts.ts';
import { useAuth } from '../state/auth.tsx';
import { useData } from '../state/data.tsx';
import { useToast } from '../state/toast.tsx';
import { Icon } from '../ui/kit.tsx';
import { useForm } from '../ui/shell.tsx';

let suara: AudioContext | null = null;
/** Browser hanya mengizinkan bunyi setelah layar disentuh, jadi disiapkan saat tombol Mulai ditekan. */
const siapkanSuara = () => { try { suara ??= new AudioContext(); void suara.resume(); } catch { /* tanpa bunyi */ } };
function bunyi() {
  try { if (suara) [0, 0.28, 0.56].forEach((t) => { const o = suara!.createOscillator(), g = suara!.createGain(), a = suara!.currentTime + t; o.frequency.value = 660; g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(0.25, a + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a + 0.24); o.connect(g).connect(suara!.destination); o.start(a); o.stop(a + 0.26); }); navigator.vibrate?.([200, 100, 200]); } catch { /* tanpa bunyi */ }
}

const kirim = async (j: Jalan, menit: number) => {
  const row = { id: j.id, user_id: j.uid, nama: j.nama, hari: j.hari, menit, blok_id: j.blok }, simpan = (r: typeof row) => supabase.from('fokus').upsert(r, { ignoreDuplicates: true });
  let { error } = await simpan(row); if (error?.code === '23503') ({ error } = await simpan({ ...row, blok_id: null })); // bloknya sudah dihapus
  return error;
};
/** Menghentikan fokus dan mencatat lamanya. Tanpa internet, catatannya menunggu di perangkat. */
export function useSelesaiFokus() {
  const d = useData(), toast = useToast();
  return async (j: Jalan, habis = false) => {
    const menit = menitJalan(j);
    if (!menit) { simpanJalan(null); toast('Kurang dari 1 menit, tidak dicatat.'); return; }
    if (habis) { bunyi(); if (document.visibilityState !== 'visible' && !pushOn()) void notify('Waktu fokus selesai', j.nama); }
    simpanJalan({ ...j, sisa: sisaJalan(j), sejak: null, usai: true });
    const error = await kirim(j, menit);
    if (!error || error.code) simpanJalan(null); // galat tanpa kode berarti internet terputus: simpan dulu, dikirim nanti
    if (error?.code) toast(errorText(error), true); else { toast(`${habis ? 'Waktunya habis. ' : ''}Fokus ${lamaTeks(menit)} ${error ? 'akan dikirim saat internet tersambung' : 'tercatat'}.`); if (!error) void d.reload(); }
  };
}
/** Berjalan di semua halaman: menutup fokus yang waktunya habis dan mengirim yang tertunda. */
export function useJagaFokus() {
  const { session } = useAuth(), d = useData(), j = useJalan(session?.user.id), selesai = useSelesaiFokus(), sibuk = useRef('');
  useEffect(() => {
    if (!j) return;
    const f = async () => {
      if (sibuk.current === j.id) return;
      if (j.usai) { if (!navigator.onLine) return; sibuk.current = j.id; const e = await kirim(j, menitJalan(j) || 1).catch(() => ({ code: '' })); if (!e || e.code) { simpanJalan(null); void d.reload(); } sibuk.current = ''; }
      else if (sisaJalan(j) <= 0) { sibuk.current = j.id; await selesai(j, true).catch(() => {}); sibuk.current = ''; }
    };
    if (!j.usai) void f(); const t = setInterval(() => void f(), j.usai ? 20000 : 1000); return () => clearInterval(t);
  }, [j]); // eslint-disable-line
}
export function useMulaiFokus() {
  const { session } = useAuth(), form = useForm();
  return (b: Blok) => {
    siapkanSuara(); const total = menitAntara(b.mulai, b.selesai) * 60000, awal = Math.max(60000, Math.min(total, saat(b.selesai) - Date.now()));
    simpanJalan({ id: newId(), uid: session!.user.id, blok: b.id, nama: b.nama, hari: today(), total, awal, sisa: awal, sejak: Date.now() }); form.open('fokus');
  };
}

/** Satu baris di dalam mode fokus, supaya ide tidak mengganggu dan tidak hilang. */
function IdeSelip() {
  const { session } = useAuth(), [t, setT] = useState(''), [ket, setKet] = useState(''), [sibuk, setSibuk] = useState(false);
  const simpan = async () => { const l = pecahIde(t); if (!l.length || sibuk) return; setSibuk(true); const { error } = await supabase.from('ideas').insert(l.map((title) => ({ title, user_id: session!.user.id }))); setSibuk(false); if (error) setKet(errorText(error)); else { setT(''); setKet('Ide tersimpan. Lanjutkan.'); } };
  return <form className="w-full" onSubmit={(e) => { e.preventDefault(); void simpan(); }}><div className="flex items-center gap-1.5 rounded-[14px] border border-edge bg-card pr-1.5"><input aria-label="Tulis ide" value={t} maxLength={1000} placeholder="Tiba-tiba ada ide? Tulis di sini" onChange={(e) => { setT(e.target.value); setKet(''); }} className="min-h-[50px] min-w-0 flex-1 bg-transparent px-3.5 text-base outline-none" />{t.trim() && <button type="submit" disabled={sibuk} className="min-h-[40px] rounded-xl bg-brand px-3.5 text-sm font-semibold text-white">Simpan</button>}</div><p aria-live="polite" className="muted mt-1 min-h-[18px] text-left">{ket}</p></form>;
}

export function FokusLayar() {
  const { session } = useAuth(), form = useForm(), j = useJalan(session?.user.id), selesai = useSelesaiFokus(), kini = useKini(500), ref = useRef<HTMLDialogElement>(null), ada = !!j && !j.usai;
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  useEffect(() => { if (!ada) form.close(); }, [ada]); // eslint-disable-line
  // Layar HP dibiarkan menyala selama fokus berjalan.
  const jalan = ada && j.sejak !== null;
  useEffect(() => { if (!jalan) return; let k: { release: () => Promise<void> } | undefined, batal = false; const minta = () => { if (document.visibilityState === 'visible') (navigator as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((x) => { if (batal) void x.release(); else k = x; }, () => {}); }; minta(); document.addEventListener('visibilitychange', minta); return () => { batal = true; document.removeEventListener('visibilitychange', minta); void k?.release().catch(() => {}); }; }, [jalan]);
  if (!j || j.usai) return null;
  const sisa = sisaJalan(j, kini), r = 132, c = 2 * Math.PI * r, h = new Date(kini + sisa), sampai = clock(`${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`);
  return (
    <dialog ref={ref} aria-label="Mode fokus" onCancel={(e) => { e.preventDefault(); form.close(); }} className="m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-bg p-0 text-ink">
      <div className="mx-auto flex min-h-full max-w-[440px] flex-col items-center px-5 pb-8 pt-3 text-center">
        <button type="button" aria-label="Kecilkan" onClick={form.close} className="-ml-2.5 grid h-11 w-11 place-items-center self-start text-muted"><Icon name="down" /></button>
        <div className="mt-2 text-muted">{j.sejak === null ? 'Dijeda' : `Fokus sampai ${sampai}`}</div><h1 className="mt-1 text-2xl [overflow-wrap:anywhere]">{j.nama}</h1>
        <div className="relative my-auto grid place-items-center py-6"><svg viewBox="0 0 300 300" aria-hidden="true" className="w-[min(300px,72vw,44dvh)]"><circle cx="150" cy="150" r={r} fill="none" stroke="#2a3652" strokeWidth="14" /><circle cx="150" cy="150" r={r} fill="none" stroke="#a78bfa" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * Math.min(1, sisa / j.total)} ${c}`} transform="rotate(-90 150 150)" opacity={j.sejak === null ? 0.5 : 1} /></svg>
          <div className="absolute"><div role="timer" aria-label={`Sisa ${lamaTeks(Math.ceil(sisa / 60000))}`} className="text-[clamp(34px,13vw,52px)] font-bold leading-[60px] tracking-tight tabular-nums">{hitungMundur(sisa)}</div><div className="text-muted">tersisa dari {lamaTeks(Math.round(j.total / 60000))}</div></div></div>
        <IdeSelip />
        <div className="mt-2 grid w-full grid-cols-2 gap-2.5"><button type="button" className="btn-2" onClick={() => { siapkanSuara(); const n = Date.now(); simpanJalan(j.sejak === null ? { ...j, sejak: n } : { ...j, sisa: sisaJalan(j, n), sejak: null }); }}>{j.sejak === null ? 'Lanjutkan' : 'Jeda'}</button><button type="button" className="btn" onClick={() => void selesai(j)}>Selesai</button></div>
      </div>
    </dialog>
  );
}

/** Kartu ungu di atas halaman Produktivitas: fokus yang berjalan, atau blok waktu saat ini. */
export function KartuKini({ blok }: { blok?: Blok }) {
  const { session } = useAuth(), form = useForm(), mulai = useMulaiFokus(), j = useJalan(session?.user.id), hidup = !!j && !j.usai, kini = useKini(hidup ? 1000 : 15000);
  if (!hidup && !blok) return null;
  const sisa = hidup ? sisaJalan(j, kini) : Math.max(0, saat(blok!.selesai) - kini), total = hidup ? j.total : menitAntara(blok!.mulai, blok!.selesai) * 60000;
  if (!hidup && !sisa) return null;
  return <section aria-label="Sekarang" className="rounded-[18px] bg-hero px-4 py-3.5 lg:p-5"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="text-sm text-[#ded5fb]">{hidup ? (j.sejak === null ? 'Fokus dijeda' : 'Sedang fokus') : `Sekarang, ${clock(blok!.mulai)}–${clock(blok!.selesai)}`}</div><div className="text-xl font-bold leading-7 [overflow-wrap:anywhere]">{hidup ? j.nama : blok!.nama}</div><div className="text-sm text-[#ded5fb]">Sisa {hidup ? hitungMundur(sisa) : lamaTeks(Math.ceil(sisa / 60000))}</div></div><button type="button" onClick={() => { if (hidup) form.open('fokus'); else mulai(blok!); }} className="min-h-[46px] shrink-0 rounded-[14px] bg-white px-4 font-semibold text-deep">{hidup ? 'Buka' : 'Mulai fokus'}</button></div>
    <div aria-hidden="true" className="mt-3 h-2 rounded bg-deep"><div className="h-2 rounded bg-white" style={{ width: `${Math.min(100, Math.max(0, 100 - (sisa * 100) / total))}%` }} /></div></section>;
}
