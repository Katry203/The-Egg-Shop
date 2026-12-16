import { useState } from 'react';
import { AskStockPassword, ChangeStockPassword } from '../components/StockLock';
import { Card, Field, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { avgCostPerEgg, stockByProduct } from '../lib/selectors';
import { useToast } from '../lib/toast';
import type { AdjustmentReason } from '../lib/types';
import { fmtMoney, fmtQty, hasCartons, today } from '../lib/utils';

type Counts = Record<string, { cartons: number; eggs: number; touched: boolean }>;

export default function Stocktaking() {
  const { db, add, setSettings } = useStore();
  const toast = useToast();
  const lock = db.settings.stockLock;
  const [unlocked, setUnlocked] = useState(false);
  const [dialog, setDialog] = useState<'ask' | 'set' | null>(null);
  const closed = !unlocked;
  const lockNow = () => {
    setUnlocked(false);
    setCounts({});
  };
  const stock = stockByProduct(db);
  const avg = avgCostPerEgg(db);
  const products = db.products.filter(p => p.active);
  const [counts, setCounts] = useState<Counts>({});
  const [date, setDate] = useState(today());
  const [done, setDone] = useState('');
  const isFirst = db.purchases.length === 0 && db.sales.length === 0 && db.adjustments.length === 0;

  const counted = (id: string, pc: number) => {
    const c = counts[id];
    return c?.touched ? c.cartons * pc + c.eggs : null;
  };
  const setCount = (id: string, patch: Partial<{ cartons: number; eggs: number }>) =>
    setCounts(prev => ({ ...prev, [id]: { ...(prev[id] ?? { cartons: 0, eggs: 0 }), ...patch, touched: true } }));

  const diffs = products
    .map(p => {
      const actual = counted(p.id, p.perCarton);
      return { p, system: stock[p.id] ?? 0, actual, diff: actual === null ? 0 : actual - (stock[p.id] ?? 0) };
    })
    .filter(r => r.actual !== null && r.diff !== 0);

  const apply = () => {
    if (!diffs.length || closed) return;
    if (!confirm(`هيتم تسجيل تسوية لـ ${diffs.length} صنف. متأكد؟`)) return;
    const reason: AdjustmentReason = isFirst ? 'opening' : 'stocktake';
    for (const r of diffs) add('adjustments', { productId: r.p.id, eggs: r.diff, date, reason, notes: isFirst ? 'رصيد البداية' : `جرد: النظام ${fmtQty(r.system, r.p)} - الفعلي ${fmtQty(r.actual!, r.p)}` });
    lockNow();
    setDone(`تم حفظ الجرد لـ ${diffs.length} صنف ✓`);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="الجرد" subtitle="عد البيض والأصناف الموجودة فعلاً واكتبها هنا — البرنامج هيظبط الفرق في المخزون"
        actions={
          <>
            <button className="btn-secondary" onClick={() => setDialog('set')}>
              تغيير الرقم السري
            </button>
            {unlocked && (
              <button className="btn-secondary" onClick={lockNow}>
                🔒 اقفل دلوقتي
              </button>
            )}
          </>
        }
      />
      {closed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
          <span>
            🔒 <b>الجرد مقفول.</b> تقدر تشوف الأرصدة، بس عشان تعدّل لازم الرقم السري.
          </span>
          <button className="btn-primary" onClick={() => setDialog('ask')}>
            🔓 فتح الجرد
          </button>
        </div>
      )}
      {isFirst && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
          👋 <b>أول مرة؟</b> لو عندك بيض أو بضاعة في المحل دلوقتي، اكتب الكمية هنا عشان تبدأ برصيد صحيح (هيتسجل كـ "رصيد أول المدة").
        </div>
      )}
      <Card
        title="عد المخزون"
        actions={
          <Field label="" className="w-40">
            <input type="date" className="input py-1" disabled={closed} value={date} onChange={e => setDate(e.target.value || today())} />
          </Field>
        }
        bodyClass=""
      >
        <fieldset disabled={closed} className={`min-w-0 ${closed ? 'opacity-70' : ''}`}>
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>رصيد البرنامج</th>
                <th>كراتين (فعلي)</th>
                <th>بيض فرط / قطع (فعلي)</th>
                <th>الفرق</th>
                <th>قيمة الفرق</th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => {
                const actual = counted(p.id, p.perCarton);
                const diff = actual === null ? null : actual - (stock[p.id] ?? 0);
                return (
                  <tr key={p.id}>
                    <td className="font-bold">{p.name}</td>
                    <td className="whitespace-nowrap">{fmtQty(stock[p.id] ?? 0, p)}</td>
                    <td className="w-28">
                      {!hasCartons(p) ? (
                        <div className="text-center text-stone-300">—</div>
                      ) : (
                        <NumInput value={counts[p.id]?.cartons ?? 0} step="1" onChange={v => setCount(p.id, { cartons: Math.floor(v) })} placeholder="—" />
                      )}
                    </td>
                    <td className="w-28">
                      <NumInput value={counts[p.id]?.eggs ?? 0} step="1" onChange={v => setCount(p.id, { eggs: Math.floor(v) })} placeholder="—" />
                    </td>
                    <td className={`num font-bold ${diff === null || diff === 0 ? 'text-stone-400' : diff > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {diff === null ? '—' : diff === 0 ? 'مظبوط ✓' : `${diff > 0 ? 'زيادة' : 'عجز'} ${fmtQty(Math.abs(diff), p)}`}
                    </td>
                    <td className="num">{diff ? fmtMoney(diff * (avg[p.id] ?? 0)) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
        </fieldset>
        <div className="flex items-center gap-3 p-4">
          <button className="btn-primary" disabled={closed || !diffs.length} onClick={apply}>
            حفظ التسوية
          </button>
          {done && <span className="text-sm font-semibold text-emerald-700">{done}</span>}
        </div>
      </Card>

      {dialog === 'ask' && (
        <AskStockPassword
          lock={lock}
          title="🔓 فتح الجرد"
          okLabel="فتح"
          onClose={() => setDialog(null)}
          onOk={() => {
            setUnlocked(true);
            setDone('');
            setDialog(null);
          }}
        />
      )}
      {dialog === 'set' && (
        <ChangeStockPassword
          lock={lock}
          onClose={() => setDialog(null)}
          onSave={next => {
            setSettings({ stockLock: next });
            lockNow();
            setDialog(null);
            toast('تم تغيير الرقم السري 🔒');
          }}
        />
      )}
    </div>
  );
}
