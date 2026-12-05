import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastFn, type ToastOptions } from '../lib/toast';

interface Item extends ToastOptions {
  id: number;
  message: string;
}

const icons = { success: '✓', info: 'ℹ', error: '!' };
const iconTone = { success: 'bg-emerald-500', info: 'bg-sky-500', error: 'bg-rose-500' };

/** إشعارات صغيرة تحت الشاشة (تم الحفظ، اتحذف + تراجع...) */
export default function Toaster({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setItems(xs => xs.filter(x => x.id !== id)), []);

  const toast = useCallback<ToastFn>(
    (message, opts = {}) => {
      const id = ++seq.current;
      setItems(xs => [...xs.slice(-2), { id, message, ...opts }]);
      setTimeout(() => dismiss(id), opts.duration ?? (opts.action ? 6000 : 3500));
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-xl ring-1 ring-white/10">
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${iconTone[t.tone ?? 'success']}`}>{icons[t.tone ?? 'success']}</span>
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                className="cursor-pointer rounded-md px-2 py-0.5 font-bold text-amber-300 hover:bg-white/10"
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button className="cursor-pointer text-white/50 hover:text-white" onClick={() => dismiss(t.id)} aria-label="إغلاق">
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
