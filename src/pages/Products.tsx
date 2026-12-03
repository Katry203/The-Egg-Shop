import { useState } from 'react';
import { Badge, Card, Field, Modal, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { avgCostPerEgg, stockByProduct } from '../lib/selectors';
import type { Product } from '../lib/types';
import { fmtEggs, fmtMoney, round2 } from '../lib/utils';

export default function Products() {
  const { db, add, update, remove } = useStore();
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const stock = stockByProduct(db);
  const avg = avgCostPerEgg(db);

  const used = (id: string) => db.sales.some(s => s.lines.some(l => l.productId === id)) || db.purchases.some(p => p.lines.some(l => l.productId === id)) || db.adjustments.some(a => a.productId === id);

  const save = () => {
    if (!editing?.name?.trim()) return;
    const data = {
      name: editing.name.trim(),
      perCarton: Math.max(1, Math.floor(editing.perCarton ?? 30)),
      cartonPrice: editing.cartonPrice ?? 0,
      eggPrice: editing.eggPrice ?? 0,
      active: editing.active ?? true,
    };
    if (editing.id) update('products', editing.id, data);
    else add('products', data);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="الأصناف والأسعار"
        subtitle="حدد أسعار البيع للكرتونة وللبيضة الواحدة لكل نوع"
        actions={
          <button className="btn-primary" onClick={() => setEditing({ perCarton: 30, active: true })}>
            + صنف جديد
          </button>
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
                    <td>{fmtEggs(stock[p.id] ?? 0, p.perCarton)}</td>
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
                          } else if (confirm(`حذف "${p.name}"؟`)) remove('products', p.id);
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
