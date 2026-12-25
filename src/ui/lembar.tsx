import { useEffect, useRef, type ReactNode } from 'react';

/** Lembar kecil dari bawah layar untuk pilihan singkat. */
export function Lembar({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[26px] bg-side p-0 text-ink backdrop:bg-[#040814]/70 lg:m-auto lg:max-w-[440px] lg:rounded-[22px] lg:border lg:border-line2">
      <div className="flex flex-col gap-3 p-5 pb-7 lg:p-6"><div className="mb-1"><h2 className="text-xl leading-7 [overflow-wrap:anywhere]">{title}</h2>{sub && <p className="muted mt-1">{sub}</p>}</div>{children}</div>
    </dialog>
  );
}
