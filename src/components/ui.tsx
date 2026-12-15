import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DateStr } from '../lib/types';
import { addDays, num, startOfMonth, startOfWeek, today } from '../lib/utils';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold text-stone-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = '', bodyClass = 'p-4' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
          <h2 className="font-bold text-stone-800">{title}</h2>
          {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

const tones = {
  default: 'bg-surface',
  amber: 'bg-brand-50 border-brand-200',
  green: 'bg-emerald-50 border-emerald-200',
  red: 'bg-rose-50 border-rose-200',
  blue: 'bg-sky-50 border-sky-200',
};

export function Stat({ label, value, hint, tone = 'default', icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: keyof typeof tones; icon?: string }) {
  return (
    <div className={`card p-4 ${tones[tone]}`}>
      <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
        <span>{label}</span>
        {icon && <span className="text-lg">{icon}</span>}
      </div>
      <div className="num mt-1 text-xl font-extrabold whitespace-normal text-stone-900">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Field({ label, children, hint, className = '' }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function NumInput({ value, onChange, min = 0, step = 'any', className = '', placeholder, autoFocus }: { value: number | string; onChange: (v: number) => void; min?: number; step?: string; className?: string; placeholder?: string; autoFocus?: boolean }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      className={`input num ${className}`}
      value={value === 0 ? '' : value}
      placeholder={placeholder ?? '0'}
      min={min}
      step={step}
      autoFocus={autoFocus}
      onFocus={e => e.target.select()}
      onChange={e => onChange(Math.max(min, num(e.target.value)))}
    />
  );
}

export function Empty({ children = 'لا توجد بيانات بعد' }: { children?: ReactNode }) {
  return <div className="py-10 text-center text-sm text-stone-400">{children}</div>;
}

const badgeTones = {
  gray: 'bg-stone-100 text-stone-600',
  green: 'bg-emerald-100 text-emerald-700',
  red: 'bg-rose-100 text-rose-700',
  amber: 'bg-brand-100 text-brand-800',
  blue: 'bg-sky-100 text-sky-700',
};

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: keyof typeof badgeTones }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${badgeTones[tone]}`}>{children}</span>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div data-modal className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 pt-[6vh]" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`card w-full ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <header className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-ghost text-xl leading-none" onClick={onClose} aria-label="إغلاق">
            ×
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function DateRange({ from, to, onChange }: { from: DateStr; to: DateStr; onChange: (from: DateStr, to: DateStr) => void }) {
  const t = today();
  const presets: [string, DateStr, DateStr][] = [
    ['اليوم', t, t],
    ['أمس', addDays(t, -1), addDays(t, -1)],
    ['الأسبوع ده', startOfWeek(t), t],
    ['الشهر ده', startOfMonth(t), t],
    ['آخر 30 يوم', addDays(t, -29), t],
  ];
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      {presets.map(([label, f, tt]) => (
        <button key={label} className={`btn btn-sm ${from === f && to === tt ? 'bg-brand-500 text-white' : 'border border-stone-300 bg-surface text-stone-600 hover:bg-stone-50'}`} onClick={() => onChange(f, tt)}>
          {label}
        </button>
      ))}
      <div className="flex items-center gap-1 text-sm">
        <span className="text-stone-500">من</span>
        <input type="date" className="input w-auto py-1" value={from} max={to} onChange={e => e.target.value && onChange(e.target.value, to)} />
        <span className="text-stone-500">إلى</span>
        <input type="date" className="input w-auto py-1" value={to} min={from} onChange={e => e.target.value && onChange(from, e.target.value)} />
      </div>
    </div>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}
