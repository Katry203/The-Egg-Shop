import { useState } from 'react';
import type { DateStr } from '../lib/types';
import { fmtDate, fmtMoney, fmtNum } from '../lib/utils';

export interface DayPoint {
  date: DateStr;
  sales: number;
  purchases: number;
}

// الألوان من باليتة متحقق منها لعمى الألوان (slot 1 أزرق + slot 2 برتقالي)
const SERIES = [
  { key: 'sales' as const, label: 'المبيعات', color: 'var(--color-series-1)' },
  { key: 'purchases' as const, label: 'المشتريات', color: 'var(--color-series-2)' },
];

/** رسم أعمدة بسيط: مبيعات ومشتريات كل يوم */
export default function DailyChart({ data }: { data: DayPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.flatMap(d => [d.sales, d.purchases]));
  const nice = niceMax(max);
  const ticks = [0, nice / 2, nice];
  const H = 180;

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-xs text-stone-600">
        {SERIES.map(s => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="relative flex" style={{ height: H + 24 }}>
        {/* محور القيم */}
        <div className="relative w-12 shrink-0 text-[10px] text-stone-400" style={{ height: H }}>
          {ticks.map(t => (
            <span key={t} className="num absolute end-1 -translate-y-1/2" style={{ top: H - (t / nice) * H }}>
              {fmtNum(t >= 1000 ? Math.round(t / 100) / 10 : t)}
              {t >= 1000 ? 'k' : ''}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map(t => (
            <div key={t} className="absolute inset-x-0 border-t border-stone-100" style={{ top: H - (t / nice) * H }} />
          ))}
          <div className="absolute inset-x-0 top-0 flex items-end" style={{ height: H }}>
            {data.map((d, i) => (
              <div key={d.date} className={`relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-t ${hover === i ? 'bg-stone-100' : ''}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                {SERIES.map(s => (
                  <div key={s.key} className="w-[30%] max-w-3.5 rounded-t" style={{ height: `${(d[s.key] / nice) * 100}%`, minHeight: d[s.key] ? 2 : 0, background: s.color }} />
                ))}
                {hover === i && (
                  <div className="pointer-events-none absolute bottom-full z-10 mb-1 w-max rounded-lg bg-neutral-900 px-3 py-2 text-xs text-white shadow-lg">
                    <div className="mb-1 font-bold">{fmtDate(d.date)}</div>
                    {SERIES.map(s => (
                      <div key={s.key} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                        {s.label}: <span className="num font-semibold">{fmtMoney(d[s.key])}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 flex text-[10px] text-stone-400" style={{ top: H + 6 }}>
            {data.map((d, i) => (
              <span key={d.date} className="num flex-1 text-center">
                {i % 2 === data.length % 2 ? '' : d.date.slice(8)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function niceMax(n: number) {
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}
