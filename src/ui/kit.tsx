import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { digits, rp, signed, withDots } from '../lib/format.ts';

const P: Record<string, string> = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', swap: 'M7 4v14M3.5 7.5L7 4l3.5 3.5M17 20V6M13.5 16.5L17 20l3.5-3.5', plus: 'M12 5v14M5 12h14',
  check: 'M8 4h8a4 4 0 014 4v8a4 4 0 01-4 4H8a4 4 0 01-4-4V8a4 4 0 014-4zM8 12l3 3 5-6', menu: 'M4 7h16M4 12h16M4 17h16', bell: 'M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', close: 'M6 6l12 12M18 6L6 18', search: 'M17 11a6 6 0 11-12 0 6 6 0 0112 0zM20 20l-4-4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
};
export const Icon = ({ name, size = 22, w = 2 }: { name: keyof typeof P | string; size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={P[name]} /></svg>
);

export const Card = ({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>
    {(title || action) && <div className="mb-1 flex min-h-[28px] items-center justify-between gap-3">{title && <h2 className="h2">{title}</h2>}{action}</div>}
    {children}
  </section>
);
export const Row = ({ title, sub, right, tone, onClick, label }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; tone?: 'up' | 'down'; onClick?: () => void; label?: string }) => {
  const c = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : '';
  const inner = <><span className="min-w-0"><span className="block [overflow-wrap:anywhere]">{title}</span>{sub && <span className="muted block [overflow-wrap:anywhere]">{sub}</span>}</span><span className={`shrink-0 whitespace-nowrap font-semibold ${c}`}>{right}</span></>;
  const cls = 'flex min-h-[52px] w-full items-center justify-between gap-3 py-1 text-left';
  return onClick ? <button type="button" aria-label={label} onClick={onClick} className={cls}>{inner}</button> : <div className={cls}>{inner}</div>;
};
export const Money = ({ n, plain }: { n: number; plain?: boolean }) => <span className={`whitespace-nowrap ${plain ? '' : n > 0 ? 'text-up' : n < 0 ? 'text-down' : ''}`}>{plain ? rp(n) : signed(n)}</span>;
export const Stat = ({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' }) => (
  <section className="card"><div className="text-sm text-muted">{label}</div><div className={`text-xl font-bold leading-8 lg:text-[26px] lg:leading-[34px] ${tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : ''}`}>{value}</div>{sub && <div className="muted">{sub}</div>}</section>
);
export function Bar({ name, right, below, pct, over, thick }: { name?: ReactNode; right?: ReactNode; below?: ReactNode; pct: number; over?: boolean; thick?: boolean }) {
  const p = Math.max(0, Math.min(100, pct)), h = thick ? 'h-2.5' : 'h-2';
  return (
    <div className="min-w-0 flex-1">
      {(name || right) && <div className="flex justify-between gap-3"><span className="[overflow-wrap:anywhere]">{name}</span><span className={`shrink-0 text-sm ${over ? 'text-down' : 'text-body'}`}>{right}</span></div>}
      <div className={`my-1 rounded bg-track ${h}`}><div className={`rounded ${h} ${over ? 'bg-down' : 'bg-accent'}`} style={{ width: `${p}%` }} /></div>
      {below && <div className="muted">{below}</div>}
    </div>
  );
}
export function Seg<T extends string>({ value, options, onChange, label, title }: { title?: string; value: T; options: readonly (T | readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className={title ? 'flex flex-col gap-1.5' : undefined}>{title && <span className="text-sm">{title}</span>}<div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-[14px] border border-line bg-inset p-1">
      {options.map((o) => { const [v, t] = typeof o === 'string' ? [o, o] : o; const on = v === value;
        return <button key={v} type="button" aria-pressed={on} onClick={() => onChange(v as T)} className={`min-h-[44px] rounded-[11px] px-1 text-sm font-semibold ${on ? 'bg-brand text-white' : 'text-body hover:text-ink'}`}>{t}</button>; })}
    </div></div>
  );
}
export const Toggle = ({ title, sub, on, onChange, disabled }: { title: string; sub?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-[60px] w-full items-center gap-3.5 py-1.5 text-left disabled:opacity-60">
    <span className="flex-1"><span className="block">{title}</span>{sub && <span className="muted block">{sub}</span>}</span>
    <span aria-hidden="true" className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors ${on ? 'bg-brand' : 'bg-edge'}`}><span className={`absolute top-0.5 h-[22px] w-[22px] rounded-full bg-white transition-[left] ${on ? 'left-[22px]' : 'left-0.5'}`} /></span>
  </button>
);
/** Kotak centang saja. */
export const Centang = ({ on, title, onToggle }: { on: boolean; title: string; onToggle: () => void }) => (
    <button type="button" role="checkbox" aria-checked={on} aria-label={title} onClick={onToggle} className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center">
      <span className={`grid h-[22px] w-[22px] place-items-center rounded-[7px] ${on ? 'bg-accent text-bg' : 'border-2 border-[#8b9bb8]'}`}>{on && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l5 5 9-11" /></svg>}</span>
    </button>
);
export const Check = ({ on, title, right, onToggle, onOpen }: { on: boolean; title: string; right?: ReactNode; onToggle: () => void; onOpen?: () => void }) => (
  <div className="flex min-h-[48px] items-center gap-1">
    <Centang on={on} title={title} onToggle={onToggle} />
    <button type="button" onClick={onOpen ?? onToggle} aria-label={onOpen ? `Ubah ${title}` : title} className={`min-h-[44px] flex-1 text-left [overflow-wrap:anywhere] ${on ? 'text-muted line-through' : ''}`}>{title}</button>
    <span className="muted shrink-0">{right}</span>
  </div>
);
export const Field = ({ label, hint, ...p }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) => {
  const id = useId();
  return <div className="flex min-w-0 flex-col gap-1.5"><label htmlFor={id} className="text-sm">{label}</label><input id={id} aria-describedby={hint ? id + 'h' : undefined} data-fokus={p.autoFocus || undefined} {...p} className="field" />{hint && <span id={id + 'h'} className="muted">{hint}</span>}</div>;
};
export function Password({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId(), [show, setShow] = useState(false);
  return <div className="flex flex-col gap-1.5"><label htmlFor={id} className="text-sm">{label}</label><div className="relative"><input id={id} type={show ? 'text' : 'password'} minLength={8} required {...p} className="field pr-12" /><button type="button" aria-label={show ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'} aria-pressed={show} onClick={() => setShow(!show)} className={`absolute right-0 top-0 grid h-[50px] w-12 place-items-center ${show ? 'text-link' : 'text-muted'}`}><Icon name="eye" size={20} /></button></div></div>;
}
export const Pick = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) => {
  const id = useId();
  return <div className="flex min-w-0 flex-col gap-1.5"><label htmlFor={id} className="text-sm">{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field">{options.map((o) => { const [v, t] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{t}</option>; })}</select></div>;
};
/** Nominal rupiah dengan titik ribuan otomatis. Nilainya teks angka polos. */
export const Amount = ({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) => {
  const id = useId();
  return <div className="rounded-2xl border border-line bg-inset px-4 py-3"><label htmlFor={id} className="muted">{label}</label><div className="flex items-baseline gap-1.5 text-[32px] font-bold leading-10"><span aria-hidden="true">Rp</span><input id={id} inputMode="numeric" autoComplete="off" autoFocus={autoFocus} data-fokus={autoFocus || undefined} placeholder="0" value={withDots(value)} onChange={(e) => onChange(digits(e.target.value))} className="w-full min-w-0 bg-transparent outline-none" /></div></div>;
};
export const MoneyField = ({ label, hideLabel, value, onChange, className = '' }: { label: string; hideLabel?: boolean; value: string; onChange: (v: string) => void; className?: string }) => {
  const id = useId();
  return <div className={`flex flex-col gap-1.5 ${className}`}><label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm'}>{label}</label><input id={id} inputMode="numeric" autoComplete="off" placeholder="0" value={withDots(value)} onChange={(e) => onChange(digits(e.target.value))} className="field" /></div>;
};
export const Two = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-2.5">{children}</div>;
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="flex flex-col items-start gap-2 py-3 text-body"><p>{children}</p>{action}</div>;
export const Loading = () => <div role="status" className="py-10 text-center text-muted">Memuat…</div>;
export const Failed = ({ retry }: { retry: () => void }) => <div role="alert" className="card flex flex-col items-start gap-3"><p>{navigator.onLine ? 'Data belum bisa dimuat karena ada gangguan di server. Coba lagi sebentar lagi.' : 'Internet sedang terputus. Periksa koneksi Anda, lalu coba lagi.'}</p><button type="button" className="btn-2" onClick={retry}>Coba lagi</button></div>;

/** Tanda Kashari: K dengan titik hijau. */
export const Mark = ({ size = 32 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" className="shrink-0"><rect width="96" height="96" rx="22" fill="#6d28d9" /><path d="M26 24v48M58 24 36 48l22 24" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" /><circle cx="65.500" cy="48" r="10" fill="#6ee7b7" /></svg>;
export const Brand = ({ size = 32, className = 'text-[19px]' }: { size?: number; className?: string }) => <span className={`inline-flex items-center gap-2.5 font-bold tracking-[-0.02em] text-ink ${className}`}><Mark size={size} />Kashari</span>;

/** Contoh percakapan bot, dipakai di halaman depan dan halaman Telegram. */
const CHAT: [boolean, string][] = [[true, 'Makan siang 25rb'], [false, 'Tercatat: Makan siang, Rp25.000. Kategori Jajan, rekening Tunai.'], [true, 'todo: kirim proposal besok'], [false, 'Tugas tersimpan: kirim proposal, tenggat besok.'], [true, 'saldo'], [false, 'Total saldo Rp4.765.000. Sisa budget Rp516.000.']];
export const ChatSample = () => <div className="card flex flex-col gap-2">{CHAT.map(([me, t]) => <div key={t} className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${me ? 'self-end bg-deep' : 'self-start bg-line'}`}>{t}</div>)}</div>;
