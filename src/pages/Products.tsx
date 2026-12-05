import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Card, Empty, Field, Modal, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { avgCostPerEgg, stockByProduct } from '../lib/selectors';
import { useToast } from '../lib/toast';
import type { Product } from '../lib/types';
import { fmtDate, fmtEggs, fmtMoney, round2, today } from '../lib/utils';

export default function Products() {
  const { db, add, update, remove } = useStore();
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [params, setParams] = useSearchParams();
  const pricesOpen = params.get('prices') === '1';
  const setPricesOpen = (open: boolean) => setParams(open ? { prices: '1' } : {}, { replace: true });
  const toast = useToast();
  const stock = stockByProduct(db);
  const avg = avgCostPerEgg(db);

  const used = (id: string) => db.sales.some(s => s.lines.some(l => l.productId === id)) || db.purchases.some(p => p.lines.some(l => l.productId === id)) || db.adjustments.some(a => a.productId === id);

  const logPrice = (p: Product, cartonPrice: number, eggPrice: number) =>
    add('priceHistory', { date: today(), productId: p.id, oldCartonPrice: p.cartonPrice, oldEggPrice: p.eggPrice, cartonPrice, eggPrice });

  const save = () => {
    if (!editing?.name?.trim()) return;
    const data = {
      name: editing.name.trim(),
      perCarton: Math.max(1, Math.floor(editing.perCarton ?? 30)),
      cartonPrice: editing.cartonPrice ?? 0,
      eggPrice: editing.eggPrice ?? 0,
      active: editing.active ?? true,
    };
    if (editing.id) {
      const old = db.products.find(p => p.id === editing.id);
      if (old && (old.cartonPrice !== data.cartonPrice || old.eggPrice !== data.eggPrice)) logPrice(old, data.cartonPrice, data.eggPrice);
      update('products', editing.id, data);
    } else add('products', data);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="الأصناف والأسعار"
        subtitle="حدد أسعار البيع للكرتونة وللبيضة الواحدة لكل نوع"
        actions={
          <>
            <button className="btn-primary" onClick={() => setPricesOpen(true)}>
              💲 تحديث أسعار النهارده
            </button>
            <button className="btn-secondary" onClick={() => setEditing({ perCarton: 30, active: true })}>
              + صنف جديد
            </button>
          </>
        }
      />
      <Card bodyClass="">
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>الصنف</th>
                <th>بيض/كرتونة</th>
                <th>سعر بيع الكرتونة</th>
                <th>سعر بيع البيضة</th>
                <th>متوسط تكلفة الكرتونة</th>
                <th>ربح الكرتونة</th>
                <th>المخزون</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {db.products.map(p => {
                const costCarton = round2(avg[p.id] * p.perCarton);
                return (
                  <tr key={p.id} className={p.active ? '' : 'opacity-50'}>
                    <td className="font-bold">🥚 {p.name}</td>
                    <td className="num">{p.perCarton}</td>
                    <td className="num font-semibold">{fmtMoney(p.cartonPrice)}</td>
                    <td className="num font-semibold">{fmtMoney(p.eggPrice)}</td>
                    <td className="num text-stone-500">{costCarton ? fmtMoney(costCarton) : '—'}</td>
                    <td className={`num ${p.cartonPrice - costCarton >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{costCarton ? fmtMoney(p.cartonPrice - costCarton) : '—'}</td>
                    <td className="whitespace-nowrap">{fmtEggs(stock[p.id] ?? 0, p.perCarton)}</td>
                    <td>{p.active ? <Badge tone="green">شغال</Badge> : <Badge>موقوف</Badge>}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-ghost btn-sm" onClick={() => setEditing(p)}>
                        تعديل
                      </button>
                      <button
                        className="btn-ghost btn-sm text-rose-500"
                        onClick={() => {
                          if (used(p.id)) {
                            if (confirm(`"${p.name}" ليه حركات مسجلة، مينفعش يتحذف. توقفه بدل كده؟`)) update('products', p.id, { active: false });
                          } else remove('products', p.id, p.name);
                        }}
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Card>
      <p className="text-sm text-stone-500">💡 متوسط التكلفة بيتحسب أوتوماتيك من فواتير الشراء، وبيستخدم في حساب الربح في التقارير.</p>

      <Card title="سجل تغيير الأسعار" bodyClass="">
        {db.priceHistory.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>الصنف</th>
                  <th>الكرتونة</th>
                  <th>البيضة</th>
                </tr>
              </thead>
              <tbody>
                {[...db.priceHistory]
                  .sort((a, b) => b.createdAt - a.createdAt)
                  .slice(0, 30)
                  .map(h => (
                    <tr key={h.id}>
                      <td className="num">{fmtDate(h.date)}</td>
                      <td>{db.products.find(p => p.id === h.productId)?.name ?? '—'}</td>
                      <td className="num">
                        <PriceDelta from={h.oldCartonPrice} to={h.cartonPrice} />
                      </td>
                      <td className="num">
                        <PriceDelta from={h.oldEggPrice} to={h.eggPrice} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <Empty>لسه مفيش تغيير في الأسعار</Empty>
        )}
      </Card>

      <Modal wide open={pricesOpen} onClose={() => setPricesOpen(false)} title="💲 تحديث أسعار البيع">
        <PriceUpdater
          products={db.products.filter(p => p.active)}
          onCancel={() => setPricesOpen(false)}
          onSave={changes => {
            for (const c of changes) {
              logPrice(c.product, c.cartonPrice, c.eggPrice);
              update('products', c.product.id, { cartonPrice: c.cartonPrice, eggPrice: c.eggPrice });
            }
            setPricesOpen(false);
            toast(changes.length ? `تم تحديث أسعار ${changes.length} صنف` : 'مفيش أسعار اتغيرت', { tone: changes.length ? 'success' : 'info' });
          }}
        />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'تعديل صنف' : 'صنف جديد'}>
        {editing && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={e => {
              e.preventDefault();
              save();
            }}
          >
            <Field label="اسم الصنف *" className="sm:col-span-2">
              <input className="input" autoFocus value={editing.name ?? ''} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="مثلاً: بيض أحمر" />
            </Field>
            <Field label="عدد البيض في الكرتونة">
              <NumInput value={editing.perCarton ?? 30} step="1" min={1} onChange={v => setEditing({ ...editing, perCarton: v })} />
            </Field>
            <Field label="الحالة">
              <select className="input" value={editing.active === false ? '0' : '1'} onChange={e => setEditing({ ...editing, active: e.target.value === '1' })}>
                <option value="1">شغال</option>
                <option value="0">موقوف</option>
              </select>
            </Field>
            <Field label="سعر بيع الكرتونة">
              <NumInput value={editing.cartonPrice ?? 0} onChange={v => setEditing({ ...editing, cartonPrice: v })} />
            </Field>
            <Field label="سعر بيع البيضة" hint={editing.cartonPrice ? `الكرتونة ÷ ${editing.perCarton ?? 30} = ${round2((editing.cartonPrice ?? 0) / (editing.perCarton || 30))}` : undefined}>
              <NumInput value={editing.eggPrice ?? 0} onChange={v => setEditing({ ...editing, eggPrice: v })} />
            </Field>
            <div className="flex gap-2 pt-2 sm:col-span-2">
              <button className="btn-primary" type="submit" disabled={!editing.name?.trim()}>
                حفظ
              </button>
              <button className="btn-secondary" type="button" onClick={() => setEditing(null)}>
                إلغاء
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function PriceDelta({ from, to }: { from: number; to: number }) {
  if (from === to) return <span className="text-stone-400">{fmtMoney(to)}</span>;
  const up = to > from;
  return (
    <span>
      <span className="text-stone-400 line-through">{fmtMoney(from)}</span> ← <b>{fmtMoney(to)}</b>{' '}
      <span className={up ? 'text-rose-600' : 'text-emerald-700'}>
        {up ? '▲' : '▼'} {fmtMoney(Math.abs(to - from))}
      </span>
    </span>
  );
}

type PriceRow = { cartonPrice: number; eggPrice: number };

/** تعديل أسعار كل الأصناف مرة واحدة (أسعار البيض بتتغير كتير) */
function PriceUpdater({ products, onSave, onCancel }: { products: Product[]; onSave: (changes: (PriceRow & { product: Product })[]) => void; onCancel: () => void }) {
  const [rows, setRows] = useState<Record<string, PriceRow>>(() => Object.fromEntries(products.map(p => [p.id, { cartonPrice: p.cartonPrice, eggPrice: p.eggPrice }])));
  const [bump, setBump] = useState(0);
  const set = (id: string, patch: Partial<PriceRow>) => setRows(r => ({ ...r, [id]: { ...r[id], ...patch } }));
  // سعر البيضة = الكرتونة ÷ العدد، مقرّب لأعلى ربع جنيه
  const eggFromCarton = (p: Product, carton: number) => Math.ceil((carton / p.perCarton) * 4) / 4;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3">
        <Field label="زوّد / قلّل كل الكراتين بمبلغ" className="w-48">
          <input type="number" className="input num" value={bump || ''} placeholder="مثلاً 5 أو -5" onChange={e => setBump(parseFloat(e.target.value) || 0)} />
        </Field>
        <button
          className="btn-secondary"
          disabled={!bump}
          onClick={() => {
            // البيضة بتزيد بنصيبها من الزيادة (مقرّب لأقرب ربع جنيه) عشان نحافظ على فرق سعر الفرط
            setRows(r => Object.fromEntries(products.map(p => [p.id, { cartonPrice: Math.max(0, r[p.id].cartonPrice + bump), eggPrice: Math.max(0, Math.round((r[p.id].eggPrice + bump / p.perCarton) * 4) / 4) }])));
            setBump(0);
          }}
        >
          طبّق على الكل
        </button>
      </div>
      <TableWrap>
        <table className="table">
          <thead>
            <tr>
              <th>الصنف</th>
              <th>السعر القديم</th>
              <th>سعر الكرتونة الجديد</th>
              <th>سعر البيضة الجديد</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id}>
                <td className="font-bold">{p.name}</td>
                <td className="num text-stone-500">
                  {fmtMoney(p.cartonPrice)} / {fmtMoney(p.eggPrice)}
                </td>
                <td className="w-32">
                  <NumInput value={rows[p.id].cartonPrice} onChange={v => set(p.id, { cartonPrice: v })} />
                </td>
                <td className="w-28">
                  <NumInput value={rows[p.id].eggPrice} onChange={v => set(p.id, { eggPrice: v })} />
                </td>
                <td>
                  <button className="btn-ghost btn-sm" title="سعر البيضة = الكرتونة ÷ عدد البيض (مقرّب لأعلى)" onClick={() => set(p.id, { eggPrice: eggFromCarton(p, rows[p.id].cartonPrice) })}>
                    احسب البيضة
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <div className="flex gap-2">
        <button
          className="btn-primary"
          onClick={() => onSave(products.filter(p => rows[p.id].cartonPrice !== p.cartonPrice || rows[p.id].eggPrice !== p.eggPrice).map(p => ({ product: p, ...rows[p.id] })))}
        >
          حفظ الأسعار
        </button>
        <button className="btn-secondary" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </div>
  );
}
