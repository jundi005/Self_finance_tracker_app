import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Show = (text: string, bad?: boolean) => void;
const Ctx = createContext<Show>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; bad?: boolean } | null>(null);
  const timer = useRef(0);
  const show = useCallback<Show>((text, bad) => { setT({ text, bad }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(null), bad ? 6000 : 3000); }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-[60] flex justify-center lg:bottom-8">
        {t && <div className={`max-w-md rounded-2xl border px-4 py-3 text-[15px] shadow-xl ${t.bad ? 'border-down/50 bg-[#3b1a2b] text-down' : 'border-line2 bg-line text-ink'}`}>{t.text}</div>}
      </div>
    </Ctx.Provider>
  );
}
