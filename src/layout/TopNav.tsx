import { useDB } from '../lib/db';
import { cashBalance } from '../lib/selectors';
import { dayName, fmtDate, fmtMoney, today } from '../lib/utils';

export default function TopNav({ onMenu }: { onMenu: () => void }) {
  const db = useDB();
  const t = today();
  return (
    <header className="no-print flex items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5">
      <div className="flex items-center gap-2">
        <button className="btn-ghost text-xl lg:hidden" onClick={onMenu} aria-label="القائمة">
          ☰
        </button>
        <span className="text-sm text-stone-500">
          {dayName(t)} <span className="num">{fmtDate(t)}</span>
        </span>
      </div>
      <div className="rounded-lg bg-emerald-50 px-3 py-1 text-sm text-emerald-800">
        الخزنة: <b className="num">{fmtMoney(cashBalance(db))}</b>
      </div>
    </header>
  );
}
