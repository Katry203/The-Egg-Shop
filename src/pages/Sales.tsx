import { useMemo, useState } from 'react';
import LinesEditor from '../components/LinesEditor';
import { newSaleLine } from '../lib/lines';
import { Badge, Card, DateRange, Empty, Field, Modal, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { stockByProduct } from '../lib/selectors';
import type { Sale, SaleLine } from '../lib/types';
import { fmtDate, fmtEggs, fmtMoney, lineEggs, perCartonOf, round2, saleLineTotal, today } from '../lib/utils';

export default function Sales() {
  const { db, add, remove, nextNo } = useStore();
  const firstProduct = db.products.find(p => p.active);
  const [date, setDate] = useState(today());
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState<SaleLine[]>([newSaleLine(firstProduct)]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [range, setRange] = useState({ from: today(), to: today() });
  const [viewing, setViewing] = useState<Sale | null>(null);

  const stock = useMemo(() => stockByProduct(db), [db]);
  const subtotal = round2(lines.reduce((a, l) => a + saleLineTotal(l), 0));
  const total = round2(Math.max(0, subtotal - discount));
  const paidValue = paid ?? total;

  const reset = () => {
    setLines([newSaleLine(firstProduct)]);
    setDiscount(0);
    setPaid(null);
    setNotes('');
    setCustomerId('');
    setError('');
  };

  const save = () => {
    const valid = lines.filter(l => l.productId && (l.cartons > 0 || l.eggs > 0));
    if (!valid.length) return setError('اكتب كمية لصنف واحد على الأقل');
    if (paidValue > total) return setError('المدفوع أكبر من إجمالي الفاتورة');
    if (paidValue < total && !customerId) return setError('عشان تبيع آجل (باقي فلوس)، لازم تختار العميل');
    // التأكد من المخزون
    const need: Record<string, number> = {};
    for (const l of valid) need[l.productId] = (need[l.productId] ?? 0) + lineEggs(l, perCartonOf(db.products, l.productId));
    const short = Object.entries(need).filter(([id, n]) => n > (stock[id] ?? 0));
    if (short.length) {
      const msg = short.map(([id, n]) => `${db.products.find(p => p.id === id)?.name}: مطلوب ${fmtEggs(n)} والمتاح ${fmtEggs(stock[id] ?? 0)}`).join('\n');
      if (!confirm(`المخزون مش كفاية:\n${msg}\n\nتسجل البيع برضه؟`)) return;
    }
    add('sales', { no: nextNo('sale'), date, customerId: customerId || undefined, lines: valid, discount, total, paid: paidValue, notes: notes.trim() || undefined });
    reset();
  };

  const list = db.sales.filter(s => s.date >= range.from && s.date <= range.to).sort((a, b) => b.createdAt - a.createdAt);
  const customerName = (id?: string) => (id ? db.customers.find(c => c.id === id)?.name ?? '—' : 'عميل نقدي');
  const eggsOf = (s: Sale) => s.lines.reduce((a, l) => a + lineEggs(l, perCartonOf(db.products, l.productId)), 0);

  return (
    <div className="space-y-5">
      <PageHeader title="المبيعات" subtitle="سجّل البيع بالكرتونة أو بالبيضة — المخزون والخزنة بيتحدثوا لوحدهم" />

      <Card title="فاتورة بيع جديدة">
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Field label="التاريخ">
            <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
          </Field>
          <Field label="العميل" hint={customerId ? undefined : 'سيبها "عميل نقدي" لو البيع كاش'}>
            <select className="input" value={customerId} onChange={e => setCustomerId(e.target.value)}>
              <option value="">عميل نقدي</option>
              {db.customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ملاحظات">
            <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="اختياري" />
          </Field>
        </div>

        <LinesEditor mode="sale" lines={lines} onChange={setLines} products={db.products} stock={stock} />

        <div className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-4">
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="text-xs text-stone-500">الإجمالي قبل الخصم</div>
            <div className="num text-lg font-bold">{fmtMoney(subtotal)}</div>
          </div>
          <Field label="خصم">
            <NumInput value={discount} onChange={setDiscount} />
          </Field>
          <Field label="المدفوع" hint={paidValue < total ? <span className="text-rose-600">باقي على العميل: {fmtMoney(total - paidValue)}</span> : 'الفاتورة متدفعة بالكامل'}>
            <NumInput value={paidValue} onChange={setPaid} />
          </Field>
          <div className="rounded-xl bg-brand-50 p-3 ring-1 ring-brand-200">
            <div className="text-xs text-brand-800">الصافي المطلوب</div>
            <div className="num text-2xl font-extrabold text-brand-900">{fmtMoney(total)}</div>
          </div>
        </div>

        {error && <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <div className="mt-4 flex gap-2">
          <button className="btn-primary px-8" onClick={save}>
            حفظ الفاتورة
          </button>
          <button className="btn-secondary" onClick={reset}>
            مسح
          </button>
        </div>
      </Card>

      <Card title={`سجل المبيعات (${list.length})`} actions={<DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />} bodyClass="">
        {list.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>التاريخ</th>
                  <th>العميل</th>
                  <th>الكمية</th>
                  <th>الإجمالي</th>
                  <th>المدفوع</th>
                  <th>الحالة</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map(s => (
                  <tr key={s.id}>
                    <td className="num text-stone-500">{s.no}</td>
                    <td className="num">{fmtDate(s.date)}</td>
                    <td>{customerName(s.customerId)}</td>
                    <td>{fmtEggs(eggsOf(s))}</td>
                    <td className="num font-bold">{fmtMoney(s.total)}</td>
                    <td className="num">{fmtMoney(s.paid)}</td>
                    <td>{s.paid >= s.total ? <Badge tone="green">مدفوعة</Badge> : <Badge tone="red">آجل {fmtMoney(s.total - s.paid)}</Badge>}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-ghost btn-sm" onClick={() => setViewing(s)}>
                        عرض
                      </button>
                      <button className="btn-ghost btn-sm text-rose-500" onClick={() => confirm(`حذف فاتورة البيع #${s.no}؟ البيض هيرجع للمخزون.`) && remove('sales', s.id)}>
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>الإجمالي</td>
                  <td>{fmtEggs(list.reduce((a, s) => a + eggsOf(s), 0))}</td>
                  <td className="num">{fmtMoney(list.reduce((a, s) => a + s.total, 0))}</td>
                  <td className="num">{fmtMoney(list.reduce((a, s) => a + s.paid, 0))}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </TableWrap>
        ) : (
          <Empty>مفيش مبيعات في الفترة دي</Empty>
        )}
      </Card>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={`فاتورة بيع #${viewing?.no ?? ''}`}>
        {viewing && <SaleReceipt sale={viewing} />}
      </Modal>
    </div>
  );
}

function SaleReceipt({ sale }: { sale: Sale }) {
  const { db } = useStore();
  const prod = (id: string) => db.products.find(p => p.id === id);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex justify-between text-stone-600">
        <span>{fmtDate(sale.date)}</span>
        <span>{sale.customerId ? db.customers.find(c => c.id === sale.customerId)?.name : 'عميل نقدي'}</span>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>المبلغ</th>
          </tr>
        </thead>
        <tbody>
          {sale.lines.map((l, i) => (
            <tr key={i}>
              <td>{prod(l.productId)?.name ?? '—'}</td>
              <td>
                {l.cartons > 0 && <div>{l.cartons} كرتونة × {l.cartonPrice}</div>}
                {l.eggs > 0 && <div>{l.eggs} بيضة × {l.eggPrice}</div>}
              </td>
              <td className="num">{fmtMoney(saleLineTotal(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-1 rounded-xl bg-stone-50 p-3">
        {sale.discount > 0 && (
          <div className="flex justify-between">
            <span>خصم</span>
            <span className="num">{fmtMoney(sale.discount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold">
          <span>الإجمالي</span>
          <span className="num">{fmtMoney(sale.total)}</span>
        </div>
        <div className="flex justify-between">
          <span>المدفوع</span>
          <span className="num">{fmtMoney(sale.paid)}</span>
        </div>
        {sale.total > sale.paid && (
          <div className="flex justify-between text-rose-600">
            <span>الباقي</span>
            <span className="num">{fmtMoney(sale.total - sale.paid)}</span>
          </div>
        )}
      </div>
      {sale.notes && <p className="text-stone-500">ملاحظات: {sale.notes}</p>}
    </div>
  );
}
