import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LinesEditor from '../components/LinesEditor';
import { newPurchaseLine } from '../lib/lines';
import { Badge, Card, DateRange, Empty, Field, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { supplierBalance } from '../lib/selectors';
import { useToast } from '../lib/toast';
import type { Purchase, PurchaseLine } from '../lib/types';
import { fmtDate, fmtMoney, fmtTotals, perCartonOf, purchaseLineTotal, qtyTotals, round2, today } from '../lib/utils';

export default function Purchases() {
  const { db, add, update, remove, nextNo } = useStore();
  const toast = useToast();
  const formRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<Purchase | null>(null);

  // آخر سعر شراء لكل صنف
  const lastCost = useMemo(() => {
    const out: Record<string, number> = {};
    const sorted = [...db.purchases].sort((a, b) => a.createdAt - b.createdAt);
    for (const p of sorted)
      for (const l of p.lines) {
        // لو آخر كرتونة كان فيها عدد مختلف، حوّل السعر لعدد الكرتونة الحالي
        const pc = perCartonOf(db.products, l.productId);
        out[l.productId] = round2((l.cartonCost / (l.perCarton ?? pc)) * pc);
      }
    return out;
  }, [db.purchases, db.products]);

  const first = db.products.find(p => p.active);
  const [date, setDate] = useState(today());
  const [supplierId, setSupplierId] = useState('');
  const [lines, setLines] = useState<PurchaseLine[]>(() => [newPurchaseLine(first, first ? lastCost[first.id] ?? 0 : 0)]);
  const [paid, setPaid] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [range, setRange] = useState({ from: today(), to: today() });

  const total = round2(lines.reduce((a, l) => a + purchaseLineTotal(l, perCartonOf(db.products, l.productId)), 0));
  const paidValue = paid ?? total;
  const prevBalance = supplierId ? supplierBalance(db, supplierId) : 0;

  const reset = () => {
    setEditing(null);
    setLines([newPurchaseLine(first, first ? lastCost[first.id] ?? 0 : 0)]);
    setPaid(null);
    setNotes('');
    setDate(today());
    setError('');
  };

  const startEdit = (p: Purchase) => {
    setEditing(p);
    setDate(p.date);
    setSupplierId(p.supplierId);
    setLines(p.lines.map(l => ({ ...l })));
    setPaid(p.paid === p.total ? null : p.paid);
    setNotes(p.notes ?? '');
    setError('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const save = () => {
    if (!supplierId) return setError('اختار المورد');
    const valid = lines.filter(l => l.productId && (l.cartons > 0 || l.eggs > 0));
    if (!valid.length) return setError('اكتب كمية لصنف واحد على الأقل');
    if (valid.some(l => l.cartonCost <= 0) && !confirm('فيه صنف من غير سعر شراء. تكمل؟')) return;
    if (paidValue > total) return setError('المدفوع أكبر من إجمالي الفاتورة');
    const data = { date, supplierId, lines: valid, total, paid: paidValue, notes: notes.trim() || undefined };
    if (editing) {
      update('purchases', editing.id, data);
      toast(`تم تعديل فاتورة الشراء #${editing.no}`);
    } else {
      const p = add('purchases', { no: nextNo('purchase'), ...data });
      toast(`تم تسجيل استلام #${p.no} — ${fmtTotals(qtyOf(valid))}`);
    }
    reset();
  };

  const list = db.purchases.filter(p => p.date >= range.from && p.date <= range.to).sort((a, b) => b.createdAt - a.createdAt);
  const supplierName = (id: string) => db.suppliers.find(s => s.id === id)?.name ?? '—';
  const qtyOf = (ls: PurchaseLine[]) => qtyTotals(db.products, ls);
  const productNames = (ls: PurchaseLine[]) => ls.map(l => db.products.find(p => p.id === l.productId)?.name).filter(Boolean).join('، ');

  return (
    <div className="space-y-5">
      <PageHeader title="المشتريات (استلام بضاعة)" subtitle="كل بيض أو بضاعة بتستلمها من مورد — بيزود المخزون، والباقي بيتسجل على حساب المورد" />

      <div ref={formRef} className="scroll-mt-4">
      <Card
        title={editing ? `✏️ تعديل فاتورة شراء #${editing.no}` : 'فاتورة شراء جديدة'}
        className={editing ? 'ring-2 ring-brand-400' : ''}
        actions={
          editing && (
            <button className="btn-secondary btn-sm" onClick={reset}>
              إلغاء التعديل
            </button>
          )
        }
      >
        {!db.suppliers.length ? (
          <Empty>
            لازم تضيف مورد الأول من صفحة{' '}
            <Link className="font-bold text-brand-700 underline" to="/suppliers">
              الموردين
            </Link>
          </Empty>
        ) : (
          <>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <Field label="التاريخ">
                <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
              </Field>
              <Field label="المورد" hint={supplierId ? `رصيده الحالي: ${fmtMoney(prevBalance)} ${prevBalance > 0 ? '(ليه عندك)' : ''}` : undefined}>
                <select className="input" value={supplierId} onChange={e => setSupplierId(e.target.value)}>
                  <option value="">اختار المورد</option>
                  {db.suppliers.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="ملاحظات">
                <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="مثلاً: رقم البون أو اسم السواق" />
              </Field>
            </div>

            <LinesEditor mode="purchase" lines={lines} onChange={setLines} products={db.products} lastCost={lastCost} />

            <div className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-3">
              <div className="rounded-xl bg-brand-50 p-3 ring-1 ring-brand-200">
                <div className="text-xs text-brand-800">إجمالي الفاتورة ({fmtTotals(qtyOf(lines))})</div>
                <div className="num text-2xl font-extrabold text-brand-900">{fmtMoney(total)}</div>
              </div>
              <Field label="دفعت للمورد دلوقتي" hint={paidValue < total ? <span className="text-rose-600">هيتسجل على حسابه: {fmtMoney(total - paidValue)}</span> : 'خالص'}>
                <NumInput value={paidValue} onChange={setPaid} />
              </Field>
              <div className="flex items-end gap-2">
                <button className="btn-secondary btn-sm" onClick={() => setPaid(0)}>
                  كله آجل
                </button>
                <button className="btn-secondary btn-sm" onClick={() => setPaid(null)}>
                  كله كاش
                </button>
              </div>
            </div>

            {error && <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
            <div className="mt-4 flex gap-2">
              <button className="btn-primary px-8" onClick={save}>
                {editing ? 'حفظ التعديل' : 'حفظ الاستلام'}
              </button>
              <button className="btn-secondary" onClick={reset}>
                مسح
              </button>
            </div>
          </>
        )}
      </Card>
      </div>

      <Card title={`سجل المشتريات (${list.length})`} actions={<DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />} bodyClass="">
        {list.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>التاريخ</th>
                  <th>المورد</th>
                  <th>الأصناف</th>
                  <th>الكمية</th>
                  <th>الإجمالي</th>
                  <th>المدفوع</th>
                  <th>الحالة</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map(p => (
                  <tr key={p.id} className={editing?.id === p.id ? 'bg-brand-50' : ''}>
                    <td className="num text-stone-500">{p.no}</td>
                    <td className="num">{fmtDate(p.date)}</td>
                    <td className="font-semibold">{supplierName(p.supplierId)}</td>
                    <td className="text-stone-600">{productNames(p.lines)}</td>
                    <td className="whitespace-nowrap">{fmtTotals(qtyOf(p.lines))}</td>
                    <td className="num font-bold">{fmtMoney(p.total)}</td>
                    <td className="num">{fmtMoney(p.paid)}</td>
                    <td>{p.paid >= p.total ? <Badge tone="green">خالص</Badge> : <Badge tone="red">باقي {fmtMoney(p.total - p.paid)}</Badge>}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-ghost btn-sm" onClick={() => startEdit(p)}>
                        تعديل
                      </button>
                      <button
                        className="btn-ghost btn-sm text-rose-500"
                        onClick={() => {
                          remove('purchases', p.id, `فاتورة شراء #${p.no}`, () => {
                            if (editing?.id === p.id) reset();
                          });
                        }}
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>الإجمالي</td>
                  <td className="whitespace-nowrap">{fmtTotals(qtyOf(list.flatMap(p => p.lines)))}</td>
                  <td className="num">{fmtMoney(list.reduce((a, p) => a + p.total, 0))}</td>
                  <td className="num">{fmtMoney(list.reduce((a, p) => a + p.paid, 0))}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </TableWrap>
        ) : (
          <Empty>مفيش مشتريات في الفترة دي</Empty>
        )}
      </Card>
    </div>
  );
}
