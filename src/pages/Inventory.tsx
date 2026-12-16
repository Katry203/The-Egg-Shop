import { useState } from 'react';
import { AskStockPassword } from '../components/StockLock';
import { Badge, Card, Empty, Field, Modal, NumInput, PageHeader, Stat, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { avgCostPerEgg, stockByProduct, stockMovements, movementLabels } from '../lib/selectors';
import { fmtDate, fmtEggs, fmtMoney, fmtPieces, fmtQty, hasCartons, isPiece, lowStockLimit, productIcon, round2, today } from '../lib/utils';

export default function Inventory() {
  const { db, add, remove } = useStore();
  const stock = stockByProduct(db);
  const avg = avgCostPerEgg(db);
  const [filter, setFilter] = useState('');
  const [breakage, setBreakage] = useState(false);
  const lock = db.settings.stockLock;
  /** حركة جرد مستنية الباسورد عشان تتحذف */
  const [locked, setLocked] = useState<string | null>(null);
  const removeMove = (id: string) => remove('adjustments', id, 'حركة المخزون');
  const moves = stockMovements(db).filter(m => !filter || m.productId === filter);
  const shown = moves.slice(0, 200);

  const totalEggs = db.products.filter(p => !isPiece(p)).reduce((a, p) => a + (stock[p.id] ?? 0), 0);
  const pieceProducts = db.products.filter(isPiece);
  const totalPieces = pieceProducts.reduce((a, p) => a + (stock[p.id] ?? 0), 0);
  const totalValue = round2(db.products.reduce((a, p) => a + Math.max(0, stock[p.id] ?? 0) * (avg[p.id] ?? 0), 0));
  const sellValue = round2(db.products.reduce((a, p) => a + (Math.max(0, stock[p.id] ?? 0) / p.perCarton) * p.cartonPrice, 0));
  const productName = (id: string) => db.products.find(p => p.id === id)?.name ?? '—';
  const prodOf = (id: string) => db.products.find(p => p.id === id);

  return (
    <div className="space-y-5">
      <PageHeader
        title="المخزون"
        subtitle="رصيد البيض والأصناف الحالي وكل حركة دخول وخروج"
        actions={
          <button className="btn-danger" onClick={() => setBreakage(true)}>
            تسجيل كسر / تالف
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="إجمالي البيض في المحل"
          value={fmtEggs(totalEggs)}
          hint={`${totalEggs.toLocaleString('en-US')} بيضة${pieceProducts.length ? ` • أصناف تانية: ${fmtPieces(totalPieces)}` : ''}`}
          tone="amber"
          icon="🥚"
        />
        <Stat label="قيمة المخزون بسعر الشراء" value={fmtMoney(totalValue)} icon="📦" />
        <Stat label="قيمة المخزون بسعر البيع" value={fmtMoney(sellValue)} hint={`ربح متوقع: ${fmtMoney(sellValue - totalValue)}`} tone="green" icon="💵" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {db.products.map(p => {
          const s = stock[p.id] ?? 0;
          const low = s < lowStockLimit(p, db.settings);
          return (
            <div key={p.id} className={`card p-4 ${low ? 'border-rose-300 bg-rose-50' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  {productIcon(p)} {p.name}
                </span>
                {low ? <Badge tone="red">قرب يخلص</Badge> : <Badge tone="green">متوفر</Badge>}
              </div>
              <div className="num mt-2 text-2xl font-extrabold">{fmtQty(s, p)}</div>
              <div className="mt-1 text-xs text-stone-500">
                {!hasCartons(p)
                  ? `متوسط تكلفة القطعة ${fmtMoney(round2(avg[p.id] ?? 0))}`
                  : `${s.toLocaleString('en-US')} ${isPiece(p) ? 'قطعة' : 'بيضة'} • متوسط تكلفة الكرتونة ${fmtMoney(round2((avg[p.id] ?? 0) * p.perCarton))}`}
              </div>
            </div>
          );
        })}
      </div>

      <Card
        title="حركة المخزون"
        bodyClass=""
        actions={
          <select className="input w-44 py-1" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">كل الأصناف</option>
            {db.products.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        }
      >
        {shown.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>الصنف</th>
                  <th>النوع</th>
                  <th>الكمية</th>
                  <th>البيان</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m, i) => {
                  const [label, tone] = movementLabels[m.kind];
                                    return (
                    <tr key={i}>
                      <td className="num">{fmtDate(m.date)}</td>
                      <td>{productName(m.productId)}</td>
                      <td>
                        <Badge tone={tone}>{label}</Badge>
                      </td>
                      <td className={`num font-bold ${m.eggs >= 0 ? 'text-emerald-700' : 'text-rose-600'}`} dir="rtl">
                        {m.eggs > 0 ? '+' : ''}
                        {fmtQty(m.eggs, prodOf(m.productId))}
                      </td>
                      <td className="text-stone-500">{m.ref}</td>
                      <td>
                        {m.adjustmentId && (
                          <button className="btn-ghost btn-sm text-rose-500" onClick={() => (m.kind !== 'broken' ? setLocked(m.adjustmentId!) : removeMove(m.adjustmentId!))}>
                            حذف
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <Empty>مفيش حركات لسه</Empty>
        )}
        {moves.length > shown.length && <div className="p-3 text-center text-xs text-stone-400">بيظهر آخر {shown.length} حركة بس</div>}
      </Card>

      {locked && (
        <AskStockPassword
          lock={lock}
          title="🔒 حذف حركة جرد"
          okLabel="حذف"
          onClose={() => setLocked(null)}
          onOk={() => {
            removeMove(locked);
            setLocked(null);
          }}
        />
      )}

      <Modal open={breakage} onClose={() => setBreakage(false)} title="تسجيل كسر / تالف">
        <BreakageForm
          onCancel={() => setBreakage(false)}
          onSave={(productId, eggs, date, notes) => {
            add('adjustments', { productId, eggs: -eggs, date, reason: 'broken', notes });
            setBreakage(false);
          }}
        />
      </Modal>
    </div>
  );
}

function BreakageForm({ onSave, onCancel }: { onSave: (productId: string, eggs: number, date: string, notes?: string) => void; onCancel: () => void }) {
  const { db } = useStore();
  const [productId, setProductId] = useState(db.products.find(p => p.active)?.id ?? '');
  const [cartons, setCartons] = useState(0);
  const [eggs, setEggs] = useState(0);
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const product = db.products.find(p => p.id === productId);
  const piece = !hasCartons(product);
  const total = piece ? eggs : cartons * (product?.perCarton ?? 30) + eggs;
  return (
    <form
      className="space-y-3"
      onSubmit={e => {
        e.preventDefault();
        if (productId && total > 0) onSave(productId, total, date, notes.trim() || undefined);
      }}
    >
      <Field label="الصنف">
        <select className="input" value={productId} onChange={e => setProductId(e.target.value)}>
          {db.products.map(p => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      {piece ? (
        <Field label="عدد القطع">
          <NumInput value={eggs} step="1" onChange={v => setEggs(Math.floor(v))} autoFocus />
        </Field>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="كراتين">
            <NumInput value={cartons} step="1" onChange={v => setCartons(Math.floor(v))} />
          </Field>
          <Field label={isPiece(product) ? 'قطع' : 'بيض'}>
            <NumInput value={eggs} step="1" onChange={v => setEggs(Math.floor(v))} autoFocus />
          </Field>
        </div>
      )}
      <Field label="التاريخ">
        <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
      </Field>
      <Field label="السبب / ملاحظات">
        <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="مثلاً: اتكسر في النقل" />
      </Field>
      <div className="flex gap-2 pt-2">
        <button className="btn-danger" type="submit" disabled={total <= 0}>
          خصم {total > 0 ? fmtQty(total, product) : ''} من المخزون
        </button>
        <button className="btn-secondary" type="button" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
