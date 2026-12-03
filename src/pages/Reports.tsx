import { useState } from 'react';
import { Card, DateRange, Empty, PageHeader, Stat, TableWrap } from '../components/ui';
import { useDB } from '../lib/db';
import { periodSummary } from '../lib/selectors';
import { dayName, fmtDate, fmtEggs, fmtMoney, today } from '../lib/utils';

export default function Reports() {
  const db = useDB();
  const [range, setRange] = useState({ from: today(), to: today() });
  const r = periodSummary(db, range.from, range.to);
  const single = range.from === range.to;
  const pName = (id: string) => db.products.find(p => p.id === id)?.name ?? '—';
  const pc = (id: string) => db.products.find(p => p.id === id)?.perCarton ?? 30;
  const sName = (id: string) => db.suppliers.find(s => s.id === id)?.name ?? '—';
  const periodLabel = single ? `${dayName(range.from)} ${fmtDate(range.from)}` : `من ${fmtDate(range.from)} إلى ${fmtDate(range.to)}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title={single ? 'التقرير اليومي' : 'تقرير الفترة'}
        subtitle={periodLabel}
        actions={
          <button className="btn-secondary" onClick={() => window.print()}>
            🖨 طباعة التقرير
          </button>
        }
      />
      <DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />
      <div className="hidden print:block text-lg font-bold">
        {db.settings.shopName} — {periodLabel}
      </div>

      {/* البيض */}
      <section>
        <h2 className="mb-2 font-bold text-stone-700">🥚 حركة البيض</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="بيض استلمته من الموردين" value={fmtEggs(r.eggsIn) || '0'} hint={`${r.purchasesCount} فاتورة شراء`} tone="blue" />
          <Stat label="بيض اتباع (خرج)" value={fmtEggs(r.eggsSold) || '0'} hint={`${r.salesCount} فاتورة بيع`} tone="amber" />
          <Stat label="بيض اتكسر / تالف" value={r.eggsBroken ? `${r.eggsBroken} بيضة` : '0'} hint={r.brokenCost ? `خسارة ${fmtMoney(r.brokenCost)}` : undefined} tone={r.eggsBroken ? 'red' : 'default'} />
        </div>
      </section>

      {/* الفلوس */}
      <section>
        <h2 className="mb-2 font-bold text-stone-700">💰 الفلوس</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="إجمالي المبيعات" value={fmtMoney(r.salesTotal)} hint={r.salesCredit ? `منها آجل ${fmtMoney(r.salesCredit)}` : 'كلها كاش'} />
          <Stat label="مشتريات (قيمة البضاعة)" value={fmtMoney(r.purchasesTotal)} />
          <Stat label="دفعت للموردين" value={fmtMoney(r.paidToSuppliers)} hint={`مع الفواتير ${fmtMoney(r.purchasesPaid)} + دفعات ${fmtMoney(r.supplierPaymentsTotal)}`} tone="red" />
          <Stat label="المصروفات" value={fmtMoney(r.expensesTotal)} />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="📈 الربح">
          <Rows
            rows={[
              ['المبيعات', r.salesTotal],
              ['(-) تكلفة البيض المباع', -r.cogs],
              ['= مجمل الربح', r.grossProfit, 'bold'],
              ['(-) المصروفات', -r.expensesTotal],
              ['(-) خسارة الكسر', -r.brokenCost],
              ['= صافي الربح', r.netProfit, 'total'],
            ]}
          />
          <p className="mt-2 text-xs text-stone-500">التكلفة محسوبة بمتوسط سعر الشراء لكل صنف.</p>
        </Card>
        <Card title="🏦 الخزنة (الكاش)">
          <Rows
            rows={[
              ['رصيد أول الفترة', r.openingCash, 'bold'],
              ['(+) كاش من المبيعات', r.salesPaid],
              ['(+) تحصيل من العملاء', r.collections],
              ...(r.manualIn ? ([['(+) إيداعات', r.manualIn]] as Row[]) : []),
              ['(-) مدفوع للموردين', -r.paidToSuppliers],
              ['(-) مصروفات', -r.expensesTotal],
              ...(r.manualOut ? ([['(-) مسحوبات', -r.manualOut]] as Row[]) : []),
              ['= رصيد آخر الفترة', r.closingCash, 'total'],
            ]}
          />
        </Card>
      </div>

      <Card title="المخزون حسب الصنف" bodyClass="">
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>رصيد أول {single ? 'اليوم' : 'الفترة'}</th>
                <th>استلام (+)</th>
                <th>بيع (-)</th>
                <th>كسر (-)</th>
                <th>تسويات</th>
                <th>رصيد آخر {single ? 'اليوم' : 'الفترة'}</th>
                <th>قيمة المبيعات</th>
              </tr>
            </thead>
            <tbody>
              {r.byProduct.map(p => (
                <tr key={p.productId}>
                  <td className="font-bold">{pName(p.productId)}</td>
                  <td>{fmtEggs(p.opening, pc(p.productId))}</td>
                  <td className="text-emerald-700">{fmtEggs(p.eggsIn, pc(p.productId))}</td>
                  <td className="text-sky-700">{fmtEggs(p.eggsSold, pc(p.productId))}</td>
                  <td className="text-rose-600">{p.eggsBroken ? `${p.eggsBroken} بيضة` : '0'}</td>
                  <td>{p.eggsAdjusted ? fmtEggs(p.eggsAdjusted, pc(p.productId)) : '0'}</td>
                  <td className="font-bold">{fmtEggs(p.closing, pc(p.productId))}</td>
                  <td className="num">{fmtMoney(p.salesValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="الموردين في الفترة" bodyClass="">
          {r.bySupplier.length ? (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>المورد</th>
                    <th>استلمت</th>
                    <th>قيمة البضاعة</th>
                    <th>دفعت</th>
                    <th>رصيده الحالي</th>
                  </tr>
                </thead>
                <tbody>
                  {r.bySupplier.map(s => (
                    <tr key={s.supplierId}>
                      <td className="font-bold">{sName(s.supplierId)}</td>
                      <td>{fmtEggs(s.eggs)}</td>
                      <td className="num">{fmtMoney(s.purchases)}</td>
                      <td className="num text-emerald-700">{fmtMoney(s.paid)}</td>
                      <td className={`num font-bold ${s.balance > 0 ? 'text-rose-600' : ''}`}>{fmtMoney(s.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <Empty>مفيش تعامل مع موردين في الفترة دي</Empty>
          )}
        </Card>
        <Card title="المصروفات حسب البند" bodyClass="">
          {Object.keys(r.expensesByCategory).length ? (
            <TableWrap>
              <table className="table">
                <tbody>
                  {Object.entries(r.expensesByCategory).map(([c, v]) => (
                    <tr key={c}>
                      <td>{c}</td>
                      <td className="num font-bold">{fmtMoney(v)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>الإجمالي</td>
                    <td className="num">{fmtMoney(r.expensesTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </TableWrap>
          ) : (
            <Empty>مفيش مصروفات</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

type Row = [string, number, ('bold' | 'total')?];

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="text-sm">
      {rows.map(([label, v, style], i) => (
        <li
          key={i}
          className={`flex justify-between py-1.5 ${style === 'total' ? 'mt-1 rounded-lg bg-brand-50 px-2 text-base font-extrabold' : style === 'bold' ? 'border-t border-stone-100 font-bold' : 'text-stone-600'}`}
        >
          <span>{label}</span>
          <span className={`num ${style === 'total' && v < 0 ? 'text-rose-600' : ''}`}>{fmtMoney(v)}</span>
        </li>
      ))}
    </ul>
  );
}
