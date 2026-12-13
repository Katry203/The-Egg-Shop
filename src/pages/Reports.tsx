import { useMemo, useState } from 'react';
import { Card, DateRange, Empty, PageHeader, Stat, TableWrap } from '../components/ui';
import { useDB } from '../lib/db';
import { periodSummary } from '../lib/selectors';
import { downloadCSV, openWhatsApp, reportText } from '../lib/share';
import { addDays, dayName, fmtDate, fmtQty, fmtMoney, fmtTotals, today } from '../lib/utils';

const MAX_DAYS = 92;

export default function Reports() {
  const db = useDB();
  const [range, setRange] = useState({ from: today(), to: today() });
  const r = periodSummary(db, range.from, range.to);
  const single = range.from === range.to;
  const pName = (id: string) => db.products.find(p => p.id === id)?.name ?? '—';
  const prod = (id: string) => db.products.find(p => p.id === id);
  const brokenText = (eggs: number, pieces: number) => [eggs ? `${eggs} بيضة` : '', pieces ? `${pieces} قطعة` : ''].filter(Boolean).join(' + ') || '0';
  const sName = (id: string) => db.suppliers.find(s => s.id === id)?.name ?? '—';
  // تفصيل يوم بيوم لما الفترة أكتر من يوم
  const days = useMemo(() => {
    if (single) return [];
    const out: { date: string; s: ReturnType<typeof periodSummary> }[] = [];
    for (let d = range.to; d >= range.from && out.length < MAX_DAYS; d = addDays(d, -1)) out.push({ date: d, s: periodSummary(db, d, d) });
    return out;
  }, [db, range, single]);

  const exportCSV = () => {
    const rows: (string | number)[][] = [
      [db.settings.shopName, `${range.from} → ${range.to}`],
      [],
      ['البند', 'القيمة'],
      ['بيض مستلم (بيضة)', r.eggsIn],
      ['بيض مباع (بيضة)', r.eggsSold],
      ['بيض مكسور (بيضة)', r.eggsBroken],
      ['أصناف بالقطعة مستلمة (قطعة)', r.piecesIn],
      ['أصناف بالقطعة مباعة (قطعة)', r.piecesSold],
      ['أصناف بالقطعة تالفة (قطعة)', r.piecesBroken],
      ['المبيعات', r.salesTotal],
      ['منها آجل', r.salesCredit],
      ['قيمة المشتريات', r.purchasesTotal],
      ['مدفوع للموردين', r.paidToSuppliers],
      ['المصروفات', r.expensesTotal],
      ['تكلفة البضاعة المباعة', r.cogs],
      ['صافي الربح', r.netProfit],
      ['الخزنة أول الفترة', r.openingCash],
      ['الخزنة آخر الفترة', r.closingCash],
      [],
      ['الصنف', 'الوحدة', 'أول الفترة', 'استلام', 'بيع', 'كسر', 'تسويات', 'آخر الفترة', 'قيمة المبيعات'],
      ...r.byProduct.map(p => [pName(p.productId), prod(p.productId)?.unit === 'piece' ? 'قطعة' : 'بيضة', p.opening, p.eggsIn, p.eggsSold, p.eggsBroken, p.eggsAdjusted, p.closing, p.salesValue]),
    ];
    if (days.length)
      rows.push([], ['اليوم', 'بيض مستلم', 'بيض مباع', 'قطع مستلمة', 'قطع مباعة', 'المبيعات', 'مدفوع للموردين', 'المصروفات', 'صافي الربح'], ...days.map(({ date, s }) => [date, s.eggsIn, s.eggsSold, s.piecesIn, s.piecesSold, s.salesTotal, s.paidToSuppliers, s.expensesTotal, s.netProfit]));
    downloadCSV(`تقرير-${range.from}_${range.to}.csv`, rows);
  };

  const periodLabel = single ? `${dayName(range.from)} ${fmtDate(range.from)}` : `من ${fmtDate(range.from)} إلى ${fmtDate(range.to)}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title={single ? 'التقرير اليومي' : 'تقرير الفترة'}
        subtitle={periodLabel}
        actions={
          <>
            <button className="btn-secondary" onClick={() => window.print()}>
              🖨 طباعة
            </button>
            <button className="btn-secondary" onClick={exportCSV}>
              📥 Excel
            </button>
            <button className="btn-secondary" onClick={() => openWhatsApp(reportText(db, r))}>
              📱 واتساب
            </button>
          </>
        }
      />
      <DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />
      <div className="hidden print:block text-lg font-bold">
        {db.settings.shopName} — {periodLabel}
      </div>

      {/* البيض */}
      <section>
        <h2 className="mb-2 font-bold text-stone-700">🥚 حركة البضاعة</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="استلمته من الموردين" value={fmtTotals({ eggs: r.eggsIn, pieces: r.piecesIn })} hint={`${r.purchasesCount} فاتورة شراء`} tone="blue" />
          <Stat label="اتباع (خرج)" value={fmtTotals({ eggs: r.eggsSold, pieces: r.piecesSold })} hint={`${r.salesCount} فاتورة بيع`} tone="amber" />
          <Stat
            label="اتكسر / تالف"
            value={brokenText(r.eggsBroken, r.piecesBroken)}
            hint={r.brokenCost ? `خسارة ${fmtMoney(r.brokenCost)}` : undefined}
            tone={r.eggsBroken || r.piecesBroken ? 'red' : 'default'}
          />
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
              ['(-) تكلفة البضاعة المباعة', -r.cogs],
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

      {days.length > 0 && (
        <Card title="يوم بيوم" bodyClass="">
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>اليوم</th>
                  <th>استلام</th>
                  <th>بيع</th>
                  <th>المبيعات</th>
                  <th>دفعت للموردين</th>
                  <th>مصروفات</th>
                  <th>صافي الربح</th>
                </tr>
              </thead>
              <tbody>
                {days.map(({ date, s }) => (
                  <tr key={date} className="cursor-pointer" onClick={() => setRange({ from: date, to: date })} title="افتح تقرير اليوم ده">
                    <td className="whitespace-nowrap">
                      <span className="text-stone-500">{dayName(date)}</span> <span className="num">{fmtDate(date)}</span>
                    </td>
                    <td className="whitespace-nowrap">{fmtTotals({ eggs: s.eggsIn, pieces: s.piecesIn })}</td>
                    <td className="whitespace-nowrap">{fmtTotals({ eggs: s.eggsSold, pieces: s.piecesSold })}</td>
                    <td className="num font-semibold">{fmtMoney(s.salesTotal)}</td>
                    <td className="num">{fmtMoney(s.paidToSuppliers)}</td>
                    <td className="num">{fmtMoney(s.expensesTotal)}</td>
                    <td className={`num font-bold ${s.netProfit < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{fmtMoney(s.netProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {days.length === MAX_DAYS && <div className="p-3 text-center text-xs text-stone-400">بيظهر آخر {MAX_DAYS} يوم بس</div>}
        </Card>
      )}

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
                  <td className="whitespace-nowrap">{fmtQty(p.opening, prod(p.productId))}</td>
                  <td className="whitespace-nowrap text-emerald-700">{fmtQty(p.eggsIn, prod(p.productId))}</td>
                  <td className="whitespace-nowrap text-sky-700">{fmtQty(p.eggsSold, prod(p.productId))}</td>
                  <td className="text-rose-600">{prod(p.productId)?.unit === 'piece' ? brokenText(0, p.eggsBroken) : brokenText(p.eggsBroken, 0)}</td>
                  <td>{p.eggsAdjusted ? fmtQty(p.eggsAdjusted, prod(p.productId)) : '0'}</td>
                  <td className="whitespace-nowrap font-bold">{fmtQty(p.closing, prod(p.productId))}</td>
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
                      <td className="whitespace-nowrap">{fmtTotals(s)}</td>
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
