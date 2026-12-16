import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import LinesEditor from '../components/LinesEditor';
import { Badge, Card, DateRange, Empty, Field, Modal, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { newSaleLine } from '../lib/lines';
import { printSaleReceipt } from '../lib/receipt';
import { customerBalance, stockByProduct } from '../lib/selectors';
import { openWhatsApp, saleText } from '../lib/share';
import { useToast } from '../lib/toast';
import type { DB, Sale, SaleLine } from '../lib/types';
import { fmtDate, fmtMoney, fmtQty, fmtTotals, hasCartons, isPiece, lineEggs, perCartonOf, qtyTotals, round2, saleLineParts, saleLineTotal, today } from '../lib/utils';

export default function Sales() {
  const { db, add, update, remove, nextNo } = useStore();
  const toast = useToast();
  const formRef = useRef<HTMLDivElement>(null);
  const firstProduct = db.products.find(p => p.active);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [date, setDate] = useState(today());
  // صفحة الآجل بتفتح الفاتورة جاهزة: ‎/sales?credit=1&customer=...
  const [params] = useSearchParams();
  const [credit, setCredit] = useState(params.get('credit') === '1');
  const [customerId, setCustomerId] = useState(() => db.customers.find(c => c.id === params.get('customer'))?.id ?? '');
  const [newCustomer, setNewCustomer] = useState<{ name: string; phone: string } | null>(null);
  const [lines, setLines] = useState<SaleLine[]>([newSaleLine(firstProduct)]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [range, setRange] = useState({ from: today(), to: today() });
  const [q, setQ] = useState('');
  const [viewing, setViewing] = useState<Sale | null>(null);

  // المخزون المتاح للفورم: لو بنعدّل فاتورة، كميتها الأصلية بترجع للمتاح
  const stock = useMemo(() => {
    const s = stockByProduct(db);
    if (editing) for (const l of editing.lines) s[l.productId] = (s[l.productId] ?? 0) + lineEggs(l, perCartonOf(db.products, l.productId));
    return s;
  }, [db, editing]);

  const subtotal = round2(lines.reduce((a, l) => a + saleLineTotal(l), 0));
  const total = round2(Math.max(0, subtotal - discount));
  const paidValue = paid ?? (credit ? 0 : total);
  // اللي على العميل من قبل الفاتورة دي
  const owedBefore = customerId ? round2(customerBalance(db, customerId) - (editing?.customerId === customerId ? editing.total - editing.paid : 0)) : 0;

  const reset = () => {
    setEditing(null);
    setLines([newSaleLine(firstProduct)]);
    setDiscount(0);
    setPaid(null);
    setNotes('');
    setCustomerId('');
    setCredit(false);
    setDate(today());
    setError('');
  };

  const startEdit = (s: Sale) => {
    setEditing(s);
    setDate(s.date);
    setCustomerId(s.customerId ?? '');
    setLines(s.lines.map(l => ({ ...l })));
    setDiscount(s.discount);
    setCredit(s.paid < s.total);
    setPaid(s.paid === s.total ? null : s.paid);
    setNotes(s.notes ?? '');
    setError('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const saveCustomer = () => {
    const name = newCustomer?.name.trim();
    if (!name) return;
    const existing = db.customers.find(c => c.name.trim() === name);
    if (existing) toast(`${name} متسجل قبل كده، واخترناه`, { tone: 'info' });
    setCustomerId((existing ?? add('customers', { name, phone: newCustomer?.phone.trim() || undefined, openingBalance: 0 })).id);
    setNewCustomer(null);
    setError('');
  };

  /** زرار البيع السريع: يزوّد كرتونة أو بيضة للصنف في الفاتورة */
  const quickAdd = (productId: string, kind: 'cartons' | 'eggs') => {
    const p = db.products.find(x => x.id === productId);
    setLines(prev => {
      const i = prev.findIndex(l => l.productId === productId);
      if (i >= 0) return prev.map((l, j) => (j === i ? { ...l, [kind]: l[kind] + 1 } : l));
      const fresh = { ...newSaleLine(p), [kind]: 1 };
      const emptyIdx = prev.findIndex(l => !l.cartons && !l.eggs);
      return emptyIdx >= 0 ? prev.map((l, j) => (j === emptyIdx ? fresh : l)) : [...prev, fresh];
    });
    setError('');
  };

  const save = (sendWhatsApp = false) => {
    const valid = lines.filter(l => l.productId && (l.cartons > 0 || l.eggs > 0));
    if (!valid.length) return setError('اكتب كمية لصنف واحد على الأقل');
    if (credit && !customerId) return setError('اختار العميل اللي هياخد آجل، أو ضيفه من "+ عميل جديد"');
    if (paidValue > total) return setError('المدفوع أكبر من إجمالي الفاتورة');
    if (paidValue < total && !customerId) return setError('عشان تبيع آجل (باقي فلوس)، لازم تختار العميل');
    const need: Record<string, number> = {};
    for (const l of valid) need[l.productId] = (need[l.productId] ?? 0) + lineEggs(l, perCartonOf(db.products, l.productId));
    const short = Object.entries(need).filter(([id, n]) => n > (stock[id] ?? 0));
    if (short.length) {
      const msg = short
        .map(([id, n]) => {
          const p = db.products.find(x => x.id === id);
          return `${p?.name}: مطلوب ${fmtQty(n, p)} والمتاح ${fmtQty(stock[id] ?? 0, p)}`;
        })
        .join('\n');
      if (!confirm(`المخزون مش كفاية:\n${msg}\n\nتسجل البيع برضه؟`)) return;
    }
    const data = { date, customerId: customerId || undefined, lines: valid, discount, total, paid: paidValue, notes: notes.trim() || undefined };
    let saved: Sale;
    if (editing) {
      saved = { ...editing, ...data };
      update('sales', editing.id, data);
      toast(`تم تعديل فاتورة #${editing.no}`);
    } else {
      const sale = add('sales', { no: nextNo('sale'), ...data });
      saved = sale;
      toast(`تم حفظ فاتورة #${sale.no} — ${fmtMoney(total)}`, { action: { label: '🖨 طباعة', onClick: () => printSaleReceipt(db, sale) } });
    }
    if (sendWhatsApp) sendSale(saved);
    reset();
  };

  /** يفتح واتساب والفاتورة مكتوبة؛ على رقم العميل لو متسجل، وإلا بتختار الشخص من واتساب */
  const sendSale = (s: Sale) => openWhatsApp(saleText(db, s), db.customers.find(c => c.id === s.customerId)?.phone);

  const customerName = (id?: string) => (id ? db.customers.find(c => c.id === id)?.name ?? '—' : 'عميل نقدي');
  const qtyOf = (s: Sale) => qtyTotals(db.products, s.lines);
  const list = db.sales
    .filter(s => s.date >= range.from && s.date <= range.to)
    .filter(s => !q || String(s.no) === q.trim() || customerName(s.customerId).includes(q.trim()))
    .sort((a, b) => b.createdAt - a.createdAt);
  const active = db.products.filter(p => p.active);

  return (
    <div className="space-y-5">
      <PageHeader title="المبيعات" subtitle="سجّل البيع بالكرتونة أو بالبيضة أو بالقطعة — المخزون والخزنة بيتحدثوا لوحدهم" />

      <div ref={formRef} className="scroll-mt-4">
        <Card
          title={editing ? `✏️ تعديل فاتورة #${editing.no}` : 'فاتورة بيع جديدة'}
          className={editing ? 'ring-2 ring-brand-400' : ''}
          actions={
            editing && (
              <button className="btn-secondary btn-sm" onClick={reset}>
                إلغاء التعديل
              </button>
            )
          }
        >
          {!editing && active.length > 0 && (
            <div className="mb-4 rounded-xl bg-stone-50 p-3">
              <div className="mb-2 text-xs font-bold text-stone-500">⚡ بيع سريع — دوسة واحدة بتزوّد للفاتورة</div>
              <div className="flex flex-wrap gap-2">
                {active.map(p =>
                  !hasCartons(p) ? (
                    <button key={p.id} className="cursor-pointer rounded-lg border border-sky-200 bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-sky-50" onClick={() => quickAdd(p.id, 'eggs')} title={`${fmtMoney(p.eggPrice)} للقطعة`}>
                      + 📦 {p.name}
                    </button>
                  ) : (
                  <div key={p.id} className="flex overflow-hidden rounded-lg border border-brand-200 bg-surface text-sm">
                    <button className="cursor-pointer px-3 py-1.5 font-semibold hover:bg-brand-50" onClick={() => quickAdd(p.id, 'cartons')} title={`${fmtMoney(p.cartonPrice)} للكرتونة`}>
                      + كرتونة {isPiece(p) ? `📦 ${p.name}` : p.name.replace('بيض ', '')}
                    </button>
                    <button className="cursor-pointer border-s border-brand-200 px-2.5 py-1.5 text-stone-600 hover:bg-brand-50" onClick={() => quickAdd(p.id, 'eggs')} title={`${fmtMoney(p.eggPrice)} ${isPiece(p) ? 'للقطعة' : 'للبيضة'}`}>
                      {isPiece(p) ? '+ قطعة' : '+ بيضة'}
                    </button>
                  </div>
                  ),
                )}
              </div>
            </div>
          )}

          <div className="mb-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="طريقة الدفع">
            {[
              { value: false, label: '💵 كاش' },
              { value: true, label: '📝 آجل' },
            ].map(o => (
              <button
                key={o.label}
                type="button"
                role="radio"
                aria-checked={credit === o.value}
                className={`btn px-6 ${credit === o.value ? 'bg-brand-500 text-white' : 'border border-stone-300 bg-surface text-stone-600 hover:bg-stone-50'}`}
                onClick={() => {
                  setCredit(o.value);
                  setPaid(null);
                  setError('');
                }}
              >
                {o.label}
              </button>
            ))}
            {credit && <span className="text-sm text-stone-500">الفاتورة هتنزل على حساب العميل</span>}
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <Field label="التاريخ">
              <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
            </Field>
            <div>
            <Field label={credit ? 'العميل *' : 'العميل'} hint={customerId || credit ? undefined : 'سيبها "عميل نقدي" لو البيع كاش'}>
              <select className="input" value={customerId} onChange={e => setCustomerId(e.target.value)}>
                <option value="">{credit ? 'اختار العميل' : 'عميل نقدي'}</option>
                {db.customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {credit && (
              <button type="button" className="mt-1 cursor-pointer text-xs font-bold text-brand-700" onClick={() => setNewCustomer({ name: '', phone: '' })}>
                + عميل جديد
              </button>
            )}
            </div>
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
            <Field label={credit ? 'دفع جزء دلوقتي؟ (اختياري)' : 'المدفوع'} hint={paidValue < total ? <span className="text-rose-600">باقي على العميل: {fmtMoney(total - paidValue)}</span> : 'الفاتورة متدفعة بالكامل'}>
              <NumInput value={paidValue} onChange={setPaid} />
            </Field>
            <div className="rounded-xl bg-brand-50 p-3 ring-1 ring-brand-200">
              <div className="text-xs text-brand-800">الصافي المطلوب</div>
              <div className="num text-2xl font-extrabold text-brand-900">{fmtMoney(total)}</div>
            </div>
          </div>

          {credit && customerId && (
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-stone-800">
              <span>
                {owedBefore < 0 ? 'ليه عندك مقدّم: ' : 'كان عليه: '}
                <b className="num">{fmtMoney(Math.abs(owedBefore))}</b>
              </span>
              <span>
                الفاتورة دي: <b className="num">{fmtMoney(total - paidValue)}</b>
              </span>
              <span>
                هيبقى عليه: <b className="num text-rose-600">{fmtMoney(Math.max(0, owedBefore + total - paidValue))}</b>
              </span>
            </div>
          )}

          {error && <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary px-8" onClick={() => save()}>
              {editing ? 'حفظ التعديل' : 'حفظ الفاتورة'}
            </button>
            <button className="btn-secondary" onClick={() => save(true)}>
              📱 حفظ وإرسال واتساب
            </button>
            <button className="btn-secondary" onClick={reset}>
              {editing ? 'إلغاء' : 'مسح'}
            </button>
          </div>
        </Card>
      </div>

      <Card
        title={`سجل المبيعات (${list.length})`}
        actions={
          <>
            <input className="input w-40 py-1" placeholder="رقم فاتورة أو عميل" value={q} onChange={e => setQ(e.target.value)} />
            <DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />
          </>
        }
        bodyClass=""
      >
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
                  <tr key={s.id} className={editing?.id === s.id ? 'bg-brand-50' : ''}>
                    <td className="num text-stone-500">{s.no}</td>
                    <td className="num">{fmtDate(s.date)}</td>
                    <td>{customerName(s.customerId)}</td>
                    <td className="whitespace-nowrap">{fmtTotals(qtyOf(s))}</td>
                    <td className="num font-bold">{fmtMoney(s.total)}</td>
                    <td className="num">{fmtMoney(s.paid)}</td>
                    <td>{s.paid >= s.total ? <Badge tone="green">مدفوعة</Badge> : <Badge tone="red">آجل {fmtMoney(s.total - s.paid)}</Badge>}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-ghost btn-sm" onClick={() => setViewing(s)}>
                        عرض
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => printSaleReceipt(db, s)} title="طباعة">
                        🖨
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => sendSale(s)} title="إرسال واتساب" aria-label="إرسال واتساب">
                        📱
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => startEdit(s)}>
                        تعديل
                      </button>
                      <button
                        className="btn-ghost btn-sm text-rose-500"
                        onClick={() => {
                          remove('sales', s.id, `فاتورة بيع #${s.no}`, () => {
                            if (editing?.id === s.id) reset();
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
                  <td colSpan={3}>الإجمالي</td>
                  <td className="whitespace-nowrap">{fmtTotals(qtyTotals(db.products, list.flatMap(s => s.lines)))}</td>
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

      <Modal open={!!newCustomer} onClose={() => setNewCustomer(null)} title="عميل جديد">
        {newCustomer && (
          <form
            className="space-y-3"
            onSubmit={e => {
              e.preventDefault();
              saveCustomer();
            }}
          >
            <Field label="الاسم *">
              <input className="input" autoFocus value={newCustomer.name} onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })} />
            </Field>
            <Field label="التليفون" hint="عشان تبعتله الفاتورة على واتساب">
              <input className="input" dir="ltr" value={newCustomer.phone} onChange={e => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
            </Field>
            <button className="btn-primary" type="submit" disabled={!newCustomer.name.trim()}>
              إضافة واختيار
            </button>
          </form>
        )}
      </Modal>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={`فاتورة بيع #${viewing?.no ?? ''}`}>
        {viewing && <SaleReceipt db={db} sale={viewing} />}
      </Modal>
    </div>
  );
}

function SaleReceipt({ db, sale }: { db: DB; sale: Sale }) {
  const prod = (id: string) => db.products.find(p => p.id === id);
  const customer = sale.customerId ? db.customers.find(c => c.id === sale.customerId) : undefined;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex justify-between text-stone-600">
        <span>{fmtDate(sale.date)}</span>
        <span>{customer?.name ?? 'عميل نقدي'}</span>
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
                {saleLineParts(l, prod(l.productId)).map(t => (
                  <div key={t}>{t}</div>
                ))}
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
      <div className="flex gap-2 pt-1">
        <button className="btn-primary btn-sm" onClick={() => printSaleReceipt(db, sale)}>
          🖨 طباعة الفاتورة
        </button>
        <button className="btn-secondary btn-sm" onClick={() => openWhatsApp(saleText(db, sale), customer?.phone)}>
          📱 ابعتها واتساب
        </button>
      </div>
    </div>
  );
}
