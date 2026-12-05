import { useDB } from '../lib/db';
import { cashBalance } from '../lib/selectors';
import { useTheme, type ThemeMode } from '../lib/theme';
import { dayName, fmtDate, fmtMoney, today } from '../lib/utils';

const modes: { mode: ThemeMode; icon: string; label: string }[] = [
  { mode: 'light', icon: '☀️', label: 'فاتح' },
  { mode: 'dark', icon: '🌙', label: 'ليلي' },
  { mode: 'system', icon: '🖥️', label: 'تلقائي حسب الجهاز' },
];

export default function TopNav({ onMenu }: { onMenu: () => void }) {
  const db = useDB();
  const [theme, setTheme] = useTheme();
  const t = today();
  return (
    <header className="no-print flex items-center justify-between gap-3 border-b border-stone-200 bg-surface px-4 py-2.5">
      <div className="flex items-center gap-2">
        <button className="btn-ghost text-xl lg:hidden" onClick={onMenu} aria-label="القائمة">
          ☰
        </button>
        <span className="hidden text-sm text-stone-500 sm:inline">
          {dayName(t)} <span className="num">{fmtDate(t)}</span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex rounded-lg border border-stone-200 bg-stone-50 p-0.5" role="radiogroup" aria-label="شكل البرنامج">
          {modes.map(m => (
            <button
              key={m.mode}
              role="radio"
              aria-checked={theme === m.mode}
              title={m.label}
              aria-label={m.label}
              onClick={() => setTheme(m.mode)}
              className={`grid h-7 w-8 cursor-pointer place-items-center rounded-md text-sm transition ${theme === m.mode ? 'bg-surface shadow-sm ring-1 ring-stone-200' : 'opacity-60 hover:opacity-100'}`}
            >
              {m.icon}
            </button>
          ))}
        </div>
        <div className="rounded-lg bg-emerald-50 px-3 py-1 text-sm text-emerald-800">
          الخزنة: <b className="num">{fmtMoney(cashBalance(db))}</b>
        </div>
      </div>
    </header>
  );
}
