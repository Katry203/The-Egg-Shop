import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Card, Empty, Field, Modal, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { avgCostPerEgg, stockByProduct } from '../lib/selectors';
import { useToast } from '../lib/toast';
import type { Product } from '../lib/types';
import { fmtDate, fmtMoney, fmtQty, hasCartons, isPiece, productIcon, round2, today } from '../lib/utils';

export default function Products() {
  const { db, add, update, remove, replaceDB } = useStore();
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  /** الكمية الموجودة وقت إضافة صنف جديد: كراتين + قطع بيتجمعوا على بعض */
  const [opening, setOpening] = useState({ cartons: 0, eggs: 0 });
  const startNew = (p: Partial<Product>) => {
    setOpening({ cartons: 0, eggs: 0 });
    setEditing(p);
  };
  const [params, setParams] = useSearchParams();
  const pricesOpen = params.get('prices') === '1';
  const setPricesOpen = (open: boolean) => setParams(open ? { prices: '1' } : {}, { replace: true });
  const toast = useToast();
  const stock = stockByProduct(db);
  const avg = avgCostPerEgg(db);

  const used = (id: string) => db.sales.some(s => s.lines.some(l => l.productId === id)) || db.purchases.some(p => p.lines.some(l => l.productId === id)) || db.adjustments.some(a => a.productId === id);

  const logPrice = (p: Product, cartonPrice: number, eggPrice: number) =>
    add('priceHistory', { date: today(), productId: p.id, oldCartonPrice: p.cartonPrice, oldEggPrice: p.eggPrice, cartonPrice, eggPrice });

  const draftPack = Math.max(1, Math.floor(editing?.perCarton ?? (isPiece(editing ?? undefined) ? 1 : 30)));
  // كتب كراتين من غير ما يقول الكرتونة فيها كام: مينفعش نحسبها
  const needsPack = !editing?.id && opening.cartons > 0 && !hasCartons({ unit: editing?.unit, perCarton: draftPack });
  const openingQty = opening.cartons * draftPack + opening.eggs;

  const save = () => {
    if (!editing?.name?.trim() || needsPack) return;
    const piece = isPiece(editing);
    const perCarton = Math.max(1, Math.floor(editing.perCarton ?? (piece ? 1 : 30)));
    const eggPrice = editing.eggPrice ?? 0;
    const cartonPrice = editing.cartonPrice ?? 0;
    // صنف بالقطعة من غير كرتونة: الكرتونة = قطعة واحدة وسعرها = سعر القطعة.
    // ولو ليه كرتونة وسعر واحد بس مكتوب، التاني بيتحسب منه.
    const data = piece
      ? {
          name: editing.name.trim(),
          unit: 'piece' as const,
          perCarton,
          cartonPrice: perCarton === 1 ? eggPrice : cartonPrice || round2(eggPrice * perCarton),
          eggPrice: perCarton === 1 ? eggPrice : eggPrice || round2(cartonPrice / perCarton),
          minStock: Math.max(0, Math.floor(editing.minStock ?? 5)),
          active: editing.active ?? true,
        }
      : {
          name: editing.name.trim(),
          unit: 'egg' as const,
          perCarton,
          cartonPrice,
          eggPrice,
          active: editing.active ?? true,
        };
    if (editing.id) {
      const old = db.products.find(p => p.id === editing.id);
      if (old && old.perCarton !== data.perCarton) {
        // الفواتير القديمة تفضل محسوبة بعدد الكرتونة اللي كان وقتها
        const freeze = <L extends { productId: string; perCarton?: number }, T extends { lines: L[] }>(xs: T[]) =>
          xs.map(x => (x.lines.some(l => l.productId === old.id && l.perCarton === undefined) ? { ...x, lines: x.lines.map(l => (l.productId === old.id ? { ...l, perCarton: l.perCarton ?? old.perCarton } : l)) } : x));
        replaceDB({ ...db, sales: freeze(db.sales), purchases: freeze(db.purchases) });
      }
      if (old && (old.cartonPrice !== data.cartonPrice || old.eggPrice !== data.eggPrice)) logPrice(old, data.cartonPrice, data.eggPrice);
      update('products', editing.id, data);
    } else {
      const p = add('products', data);
      if (openingQty > 0) add('adjustments', { productId: p.id, eggs: openingQty, date: today(), reason: 'opening', notes: 'رصيد البداية' });
      toast(`تم إضافة ${p.name}${openingQty > 0 ? ` — ${fmtQty(openingQty, p as Product)}` : ''}`);
    }
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="الأصناف والأسعار"
        subtitle="البيض بسعر للكرتونة وسعر للبيضة — وأي صنف تاني بالقطعة، أو بالكرتونة بالعدد اللي تحدده"
        actions={
          <>
            <button className="btn-primary" onClick={() => setPricesOpen(true)}>
              💲 تحديث أسعار النهارده
            </button>
            <button className="btn-secondary" onClick={() => startNew({ unit: 'egg', perCarton: 30, active: true })}>
              + صنف بيض
            </button>
            <button className="btn-secondary" onClick={() => startNew({ unit: 'piece', perCarton: 1, minStock: 5, active: true })}>
              + صنف تاني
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
                <th>العدد في الكرتونة</th>
                <th>سعر بيع الكرتونة</th>
                <th>سعر بيع البيضة / القطعة</th>
                <th>متوسط تكلفة الكرتونة / القطعة</th>
                <th>ربح الكرتونة / القطعة</th>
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
                    <td className="font-bold">
                      {productIcon(p)} {p.name} {isPiece(p) && <Badge tone="blue">{hasCartons(p) ? 'كرتونة وقطعة' : 'بالقطعة'}</Badge>}
                    </td>
                    <td className="num">{hasCartons(p) ? p.perCarton : '—'}</td>
                    <td className="num font-semibold">{hasCartons(p) ? fmtMoney(p.cartonPrice) : '—'}</td>
                    <td className="num font-semibold">{fmtMoney(p.eggPrice)}</td>
                    <td className="num text-stone-500">{costCarton ? fmtMoney(costCarton) : '—'}</td>
                    <td className={`num ${p.cartonPrice - costCarton >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{costCarton ? fmtMoney(p.cartonPrice - costCarton) : '—'}</td>
                    <td className="whitespace-nowrap">{fmtQty(stock[p.id] ?? 0, p)}</td>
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
                  <th>البيضة / القطعة</th>
                </tr>
              </thead>
              <tbody>
                {[...db.priceHistory]
                  .sort((a, b) => b.createdAt - a.createdAt)
                  .slice(0, 30)
                  .map(h => {
                    const hp = db.products.find(p => p.id === h.productId);
                    return (
                    <tr key={h.id}>
                      <td className="num">{fmtDate(h.date)}</td>
                      <td>{hp?.name ?? '—'}</td>
                      <td className="num">
                        {hp && !hasCartons(hp) ? <span className="text-stone-300">—</span> : <PriceDelta from={h.oldCartonPrice} to={h.cartonPrice} />}
                      </td>
                      <td className="num">
                        <PriceDelta from={h.oldEggPrice} to={h.eggPrice} />
                      </td>
                    </tr>
                    );
                  })}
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

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'تعديل صنف' : isPiece(editing ?? undefined) ? 'صنف جديد' : 'صنف بيض جديد'}>
        {editing && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={e => {
              e.preventDefault();
              save();
            }}
          >
            <Field label="نوع الصنف" className="sm:col-span-2" hint={editing.id && used(editing.id) ? 'مينفعش تغيّر النوع بعد ما الصنف اتسجل عليه بيع أو شراء' : undefined}>
              <select
                className="input"
                value={isPiece(editing) ? 'piece' : 'egg'}
                disabled={!!editing.id && used(editing.id)}
                onChange={e =>
                  setEditing(
                    e.target.value === 'piece'
                      ? { ...editing, unit: 'piece', perCarton: 1, minStock: editing.minStock ?? 5 }
                      : { ...editing, unit: 'egg', perCarton: editing.perCarton && editing.perCarton > 1 ? editing.perCarton : 30 },
                  )
                }
              >
                <option value="egg">🥚 بيض — بيتباع بالكرتونة وبالبيضة</option>
                <option value="piece">📦 صنف تاني — بالقطعة أو بالكرتونة</option>
              </select>
            </Field>
            <Field label="اسم الصنف *" className="sm:col-span-2">
              <input className="input" autoFocus value={editing.name ?? ''} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder={isPiece(editing) ? 'مثلاً: جبنة قريش، عيش، كيس' : 'مثلاً: بيض أحمر'} />
            </Field>
            {isPiece(editing) ? (
              <>
                <Field label="الكرتونة فيها كام قطعة؟" hint="مثلاً 30 أو 50 أو 60. سيبها فاضية لو ملوش كرتونة">
                  <NumInput
                    value={(editing.perCarton ?? 1) > 1 ? editing.perCarton! : 0}
                    step="1"
                    placeholder="ملوش كرتونة"
                    onChange={v => setEditing({ ...editing, perCarton: Math.floor(v), cartonPrice: hasCartons(editing as Product) ? editing.cartonPrice : 0 })}
                  />
                </Field>
                <Field label="نبهني لما يقل عن (قطعة)">
                  <NumInput value={editing.minStock ?? 5} step="1" onChange={v => setEditing({ ...editing, minStock: v })} />
                </Field>
              </>
            ) : (
              <Field label="عدد البيض في الكرتونة">
                <NumInput value={editing.perCarton ?? 30} step="1" min={1} onChange={v => setEditing({ ...editing, perCarton: v })} />
              </Field>
            )}
            <Field label="الحالة">
              <select className="input" value={editing.active === false ? '0' : '1'} onChange={e => setEditing({ ...editing, active: e.target.value === '1' })}>
                <option value="1">شغال</option>
                <option value="0">موقوف</option>
              </select>
            </Field>
            {isPiece(editing) ? (
              <>
                {(editing.perCarton ?? 1) > 1 && (
                  <Field label="سعر بيع الكرتونة" hint={editing.eggPrice ? `القطعة × ${editing.perCarton} = ${fmtMoney(editing.eggPrice * editing.perCarton!)}` : undefined}>
                    <NumInput value={editing.cartonPrice ?? 0} onChange={v => setEditing({ ...editing, cartonPrice: v })} />
                  </Field>
                )}
                <Field label="سعر بيع القطعة" hint={(editing.perCarton ?? 1) > 1 && editing.cartonPrice ? `الكرتونة ÷ ${editing.perCarton} = ${fmtMoney(editing.cartonPrice / editing.perCarton!)}` : undefined}>
                  <NumInput value={editing.eggPrice ?? 0} onChange={v => setEditing({ ...editing, eggPrice: v })} />
                </Field>
              </>
            ) : (
              <>
                <Field label="سعر بيع الكرتونة">
                  <NumInput value={editing.cartonPrice ?? 0} onChange={v => setEditing({ ...editing, cartonPrice: v })} />
                </Field>
                <Field label="سعر بيع البيضة" hint={editing.cartonPrice ? `الكرتونة ÷ ${editing.perCarton ?? 30} = ${round2((editing.cartonPrice ?? 0) / (editing.perCarton || 30))}` : undefined}>
                  <NumInput value={editing.eggPrice ?? 0} onChange={v => setEditing({ ...editing, eggPrice: v })} />
                </Field>
              </>
            )}
            {!editing.id && (
              <div className="rounded-xl bg-stone-50 p-3 sm:col-span-2">
                <div className="mb-2 text-sm font-bold">عندك منه كام دلوقتي؟ (اختياري)</div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="عدد الكراتين">
                    <NumInput value={opening.cartons} step="1" onChange={v => setOpening(o => ({ ...o, cartons: Math.floor(v) }))} />
                  </Field>
                  <Field label={isPiece(editing) ? 'عدد القطع' : 'عدد البيض الفرط'}>
                    <NumInput value={opening.eggs} step="1" onChange={v => setOpening(o => ({ ...o, eggs: Math.floor(v) }))} />
                  </Field>
                </div>
                <div className={`mt-2 text-xs ${needsPack ? 'font-semibold text-rose-600' : 'text-stone-500'}`}>
                  {needsPack
                    ? 'اكتب فوق الكرتونة فيها كام قطعة عشان نعرف نحسبها'
                    : openingQty > 0
                      ? `${opening.cartons > 0 ? `${opening.cartons} × ${draftPack}${opening.eggs > 0 ? ` + ${opening.eggs}` : ''} = ` : ''}${openingQty.toLocaleString('en-US')} ${isPiece(editing) ? 'قطعة' : 'بيضة'} هتتسجل في المخزون`
                      : 'اكتب كراتين أو قطع، ولو كتبت الاتنين هيتجمعوا على بعض'}
                </div>
              </div>
            )}
            <div className="flex gap-2 pt-2 sm:col-span-2">
              <button className="btn-primary" type="submit" disabled={!editing.name?.trim() || needsPack}>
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
        <Field label="زوّد / قلّل كل كراتين البيض بمبلغ" className="w-52">
          <input type="number" className="input num" value={bump || ''} placeholder="مثلاً 5 أو -5" onChange={e => setBump(parseFloat(e.target.value) || 0)} />
        </Field>
        <button
          className="btn-secondary"
          disabled={!bump}
          onClick={() => {
            // البيضة بتزيد بنصيبها من الزيادة (مقرّب لأقرب ربع جنيه) عشان نحافظ على فرق سعر الفرط
            // الزيادة دي للبيض بس — الأصناف التانية بتتعدّل لوحدها
            setRows(r => Object.fromEntries(products.map(p => [p.id, isPiece(p) ? r[p.id] : { cartonPrice: Math.max(0, r[p.id].cartonPrice + bump), eggPrice: Math.max(0, Math.round((r[p.id].eggPrice + bump / p.perCarton) * 4) / 4) }])));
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
              <th>سعر البيضة / القطعة الجديد</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id}>
                <td className="font-bold">
                  {productIcon(p)} {p.name}
                </td>
                <td className="num text-stone-500">{!hasCartons(p) ? `${fmtMoney(p.eggPrice)} للقطعة` : `${fmtMoney(p.cartonPrice)} / ${fmtMoney(p.eggPrice)}`}</td>
                <td className="w-32">{!hasCartons(p) ? <div className="text-center text-stone-300">—</div> : <NumInput value={rows[p.id].cartonPrice} onChange={v => set(p.id, { cartonPrice: v })} />}</td>
                <td className="w-28">
                  {/* من غير كرتونة: سعر الكرتونة لازم يفضل زي سعر القطعة */}
                  <NumInput value={rows[p.id].eggPrice} onChange={v => set(p.id, !hasCartons(p) ? { eggPrice: v, cartonPrice: v } : { eggPrice: v })} />
                </td>
                <td>
                  {hasCartons(p) && (
                  <button className="btn-ghost btn-sm" title="الكرتونة ÷ العدد (مقرّب لأعلى ربع جنيه)" onClick={() => set(p.id, { eggPrice: eggFromCarton(p, rows[p.id].cartonPrice) })}>
                    {isPiece(p) ? 'احسب القطعة' : 'احسب البيضة'}
                  </button>
                  )}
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
