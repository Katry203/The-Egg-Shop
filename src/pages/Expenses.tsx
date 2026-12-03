import { useState } from 'react';
import { Card, DateRange, Empty, Field, NumInput, PageHeader, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { fmtDate, fmtMoney, round2, startOfMonth, today } from '../lib/utils';

export default function Expenses() {
  const { db, add, remove } = useStore();
  const cats = db.settings.expenseCategories;
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState(cats[0] ?? 'أخرى');
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [range, setRange] = useState({ from: startOfMonth(today()), to: today() });

  const list = db.expenses.filter(e => e.date >= range.from && e.date <= range.to).sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));
  const byCat: Record<string, number> = {};
  for (const e of list) byCat[e.category] = round2((byCat[e.category] ?? 0) + e.amount);
  const total = round2(list.reduce((a, e) => a + e.amount, 0));

  return (
    <div className="space-y-5">
      <PageHeader title="المصروفات" subtitle="إيجار، كهرباء، نقل، أجور... أي فلوس بتطلع من المحل غير البضاعة" />

      <Card title="مصروف جديد">
        <form
          className="grid items-end gap-3 sm:grid-cols-5"
          onSubmit={e => {
            e.preventDefault();
            if (amount <= 0) return;
            add('expenses', { date, category, amount, notes: notes.trim() || undefined });
            setAmount(0);
            setNotes('');
          }}
        >
          <Field label="التاريخ">
            <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
          </Field>
          <Field label="البند">
            <select className="input" value={category} onChange={e => setCategory(e.target.value)}>
              {cats.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="المبلغ">
            <NumInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="ملاحظات">
            <input className="input" value={notes} onChange={e => setNotes(e.target.value)} />
          </Field>
          <button className="btn-primary" type="submit" disabled={amount <= 0}>
            إضافة
          </button>
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="حسب البند">
          {Object.keys(byCat).length ? (
            <ul className="space-y-2 text-sm">
              {Object.entries(byCat)
                .sort((a, b) => b[1] - a[1])
                .map(([c, v]) => (
                  <li key={c}>
                    <div className="flex justify-between">
                      <span>{c}</span>
                      <span className="num font-bold">{fmtMoney(v)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-stone-100">
                      <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(v / total) * 100}%` }} />
                    </div>
                  </li>
                ))}
              <li className="flex justify-between border-t border-stone-100 pt-2 font-extrabold">
                <span>الإجمالي</span>
                <span className="num">{fmtMoney(total)}</span>
              </li>
            </ul>
          ) : (
            <Empty />
          )}
        </Card>
        <Card className="lg:col-span-2" title={`سجل المصروفات (${list.length})`} actions={<DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />} bodyClass="">
          {list.length ? (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>البند</th>
                    <th>المبلغ</th>
                    <th>ملاحظات</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map(e => (
                    <tr key={e.id}>
                      <td className="num">{fmtDate(e.date)}</td>
                      <td>{e.category}</td>
                      <td className="num font-bold">{fmtMoney(e.amount)}</td>
                      <td className="text-stone-500">{e.notes}</td>
                      <td>
                        <button className="btn-ghost btn-sm text-rose-500" onClick={() => confirm('حذف المصروف؟') && remove('expenses', e.id)}>
                          حذف
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <Empty>مفيش مصروفات في الفترة دي</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}
