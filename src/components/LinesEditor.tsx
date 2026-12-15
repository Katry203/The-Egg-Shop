import { newPurchaseLine, newSaleLine } from '../lib/lines';
import type { Product, PurchaseLine, SaleLine } from '../lib/types';
import { fmtNum, fmtQty, hasCartons, isPiece, purchaseLineTotal, saleLineTotal } from '../lib/utils';
import { NumInput } from './ui';

interface SaleProps {
  mode: 'sale';
  lines: SaleLine[];
  onChange: (lines: SaleLine[]) => void;
  products: Product[];
  stock: Record<string, number>;
}

interface PurchaseProps {
  mode: 'purchase';
  lines: PurchaseLine[];
  onChange: (lines: PurchaseLine[]) => void;
  products: Product[];
  lastCost: Record<string, number>;
}

export default function LinesEditor(props: SaleProps | PurchaseProps) {
  const { products } = props;
  const active = products.filter(p => p.active);
  const prod = (id: string) => products.find(p => p.id === id);

  const set = (i: number, patch: Partial<SaleLine & PurchaseLine>) => {
    const next = props.lines.map((l, j) => (j === i ? { ...l, ...patch } : l));
    (props.onChange as (l: typeof next) => void)(next);
  };
  const removeLine = (i: number) => (props.onChange as (l: unknown[]) => void)(props.lines.filter((_, j) => j !== i));
  const addLine = () => {
    const used = new Set(props.lines.map(l => l.productId));
    const p = active.find(x => !used.has(x.id)) ?? active[0];
    if (props.mode === 'sale') props.onChange([...props.lines, newSaleLine(p)]);
    else props.onChange([...props.lines, newPurchaseLine(p, p ? props.lastCost[p.id] ?? 0 : 0)]);
  };

  const onProduct = (i: number, id: string) => {
    const p = prod(id);
    // الصنف اللي ملوش كرتونة: الكمية كلها بتتكتب في خانة العدد
    const fit = { perCarton: p?.perCarton, ...(hasCartons(p) ? {} : { cartons: 0 }) };
    if (props.mode === 'sale') set(i, { productId: id, cartonPrice: p?.cartonPrice ?? 0, eggPrice: p?.eggPrice ?? 0, ...fit });
    else set(i, { productId: id, cartonCost: props.lastCost[id] ?? 0, ...fit });
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th className="min-w-36">الصنف</th>
              <th>كراتين</th>
              <th>بيض فرط / قطع</th>
              {props.mode === 'sale' ? (
                <>
                  <th>سعر الكرتونة</th>
                  <th>سعر البيضة / القطعة</th>
                </>
              ) : (
                <th>تكلفة الكرتونة / القطعة</th>
              )}
              <th>الإجمالي</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {props.lines.map((l, i) => {
              const p = prod(l.productId);
              const pc = p?.perCarton ?? 30;
              const piece = isPiece(p);
              const noCarton = !hasCartons(p);
              const total = props.mode === 'sale' ? saleLineTotal(l as SaleLine) : purchaseLineTotal(l as PurchaseLine, pc);
              const avail = props.mode === 'sale' ? props.stock[l.productId] ?? 0 : null;
              return (
                <tr key={i}>
                  <td>
                    <select className="input" value={l.productId} onChange={e => onProduct(i, e.target.value)}>
                      <option value="" disabled>
                        اختر الصنف
                      </option>
                      {active.map(p => (
                        <option key={p.id} value={p.id}>
                          {isPiece(p) ? `📦 ${p.name}` : p.name}
                        </option>
                      ))}
                    </select>
                    {avail !== null && l.productId && <div className={`mt-0.5 text-xs ${avail <= 0 ? 'text-rose-600' : 'text-stone-500'}`}>المتاح: {fmtQty(avail, p)}</div>}
                  </td>
                  <td className="w-24">
                    {noCarton ? <Dash /> : <NumInput value={l.cartons} step="1" onChange={v => set(i, { cartons: Math.floor(v) })} />}
                    {piece && !noCarton && (
                      <label className="mt-1 flex items-center gap-1 text-xs whitespace-nowrap text-stone-500" title="لو الكرتونة دي فيها عدد مختلف غيّره هنا">
                        فيها
                        <NumInput className="min-w-14 px-1 py-0.5 text-center text-xs" value={l.perCarton ?? pc} step="1" min={1} onChange={v => set(i, { perCarton: Math.floor(v) })} />
                        قطعة
                      </label>
                    )}
                  </td>
                  <td className="w-24">
                    <NumInput value={l.eggs} step="1" onChange={v => set(i, { eggs: Math.floor(v) })} placeholder={noCarton ? 'العدد' : undefined} />
                    {piece && <div className="mt-0.5 text-xs text-stone-500">قطعة</div>}
                  </td>
                  {props.mode === 'sale' ? (
                    <>
                      <td className="w-28">
                        {noCarton ? <Dash /> : <NumInput value={(l as SaleLine).cartonPrice} onChange={v => set(i, { cartonPrice: v })} />}
                      </td>
                      <td className="w-24">
                        <NumInput value={(l as SaleLine).eggPrice} onChange={v => set(i, { eggPrice: v })} />
                      </td>
                    </>
                  ) : (
                    <td className="w-28">
                      <NumInput value={(l as PurchaseLine).cartonCost} onChange={v => set(i, { cartonCost: v })} />
                    </td>
                  )}
                  <td className="num font-bold">{fmtNum(total)}</td>
                  <td>
                    {props.lines.length > 1 && (
                      <button type="button" className="btn-ghost text-rose-500" onClick={() => removeLine(i)} title="حذف السطر">
                        🗑
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn-secondary btn-sm" onClick={addLine} disabled={!active.length}>
        + إضافة صنف تاني
      </button>
    </div>
  );
}

const Dash = () => <div className="text-center text-stone-300" title="الصنف ده بيتباع بالقطعة">—</div>;
