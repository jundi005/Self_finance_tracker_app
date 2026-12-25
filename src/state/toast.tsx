import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface Aksi { text: string; run: () => void }
type Show = (text: string, bad?: boolean, aksi?: Aksi) => void;
const Ctx = createContext<Show>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; bad?: boolean; aksi?: Aksi } | null>(null);
  const timer = useRef(0);
  const show = useCallback<Show>((text, bad, aksi) => { setT({ text, bad, aksi }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(null), bad || aksi ? 6000 : 3000); }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-[60] flex justify-center lg:bottom-8">
        {t && <div className={`flex max-w-md items-center gap-4 rounded-2xl border px-4 text-[15px] shadow-xl ${t.aksi ? 'py-1' : 'py-3'} ${t.bad ? 'border-down/50 bg-[#3b1a2b] text-down' : 'border-line2 bg-line text-ink'}`}><span>{t.text}</span>{t.aksi && <button type="button" className="btn-text pointer-events-auto -mr-1 px-1 font-semibold" onClick={() => { t.aksi!.run(); setT(null); }}>{t.aksi.text}</button>}</div>}
      </div>
    </Ctx.Provider>
  );
}
