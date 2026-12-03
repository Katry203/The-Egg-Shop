import { useState } from 'react';
import { Card, DateRange, Empty, Field, Modal, NumInput, PageHeader, Stat, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { cashBalance, cashLedger } from '../lib/selectors';
import { addDays, fmtDate, fmtMoney, round2, today } from '../lib/utils';

export default function Cashbox() {
  const { db, add, remove } = useStore();
  const [range, setRange] = useState({ from: today(), to: today() });
  const [entry, setEntry] = useState<'in' | 'out' | null>(null);

  const balance = cashBalance(db);
  const opening = cashBalance(db, addDays(range.from, -1));
  const rows = cashLedger(db).filter(r => r.date >= range.from && r.date <= range.to);
  const totalIn = round2(rows.reduce((a, r) => a + r.amountIn, 0));
  const totalOut = round2(rows.reduce((a, r) => a + r.amountOut, 0));
  const balances = rows.reduce<number[]>((acc, r) => [...acc, round2((acc.at(-1) ?? opening) + r.amountIn - r.amountOut)], []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="الخزنة"
        subtitle="الفلوس اللي في الدرج — بتتحسب أوتوماتيك من البيع والشراء والمصروفات"
        actions={
          <>
            <button className="btn-secondary" onClick={() => setEntry('in')}>
              + إيداع
            </button>
            <button className="btn-secondary" onClick={() => setEntry('out')}>
              − سحب (مسحوبات شخصية)
            </button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="رصيد الخزنة الآن" value={fmtMoney(balance)} tone={balance >= 0 ? 'green' : 'red'} icon="💰" />
        <Stat label="رصيد أول الفترة" value={fmtMoney(opening)} />
        <Stat label="داخل في الفترة" value={fmtMoney(totalIn)} tone="blue" icon="⬇" />
        <Stat label="خارج في الفترة" value={fmtMoney(totalOut)} tone="red" icon="⬆" />
      </div>

      <Card title="حركة الخزنة" actions={<DateRange from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />} bodyClass="">
        {rows.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>البيان</th>
                  <th>داخل</th>
                  <th>خارج</th>
                  <th>الرصيد</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={4} className="text-stone-500">
                    رصيد أول الفترة
                  </td>
                  <td className="num font-bold">{fmtMoney(opening)}</td>
                  <td></td>
                </tr>
                {rows.map((r, i) => {
                  const manualId = r.entryId;
                  return (
                    <tr key={i}>
                      <td className="num">{fmtDate(r.date)}</td>
                      <td>{r.desc}</td>
                      <td className="num text-emerald-700">{r.amountIn ? fmtMoney(r.amountIn) : ''}</td>
                      <td className="num text-rose-600">{r.amountOut ? fmtMoney(r.amountOut) : ''}</td>
                      <td className="num font-bold">{fmtMoney(balances[i])}</td>
                      <td>
                        {manualId && (
                          <button className="btn-ghost btn-sm text-rose-500" onClick={() => confirm('حذف الحركة؟') && remove('cashEntries', manualId)}>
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
          <Empty>مفيش حركة في الفترة دي</Empty>
        )}
      </Card>

      <Modal open={!!entry} onClose={() => setEntry(null)} title={entry === 'in' ? 'إيداع في الخزنة' : 'سحب من الخزنة'}>
        {entry && (
          <CashForm
            kind={entry}
            onCancel={() => setEntry(null)}
            onSave={(date, amount, notes) => {
              add('cashEntries', { kind: entry, date, amount, notes });
              setEntry(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function CashForm({ kind, onSave, onCancel }: { kind: 'in' | 'out'; onSave: (date: string, amount: number, notes?: string) => void; onCancel: () => void }) {
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState('');
  return (
    <form
      className="space-y-3"
      onSubmit={e => {
        e.preventDefault();
        if (amount > 0) onSave(date, amount, notes.trim() || undefined);
      }}
    >
      <Field label="المبلغ">
        <NumInput value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Field label="التاريخ">
        <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
      </Field>
      <Field label="البيان">
        <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder={kind === 'in' ? 'مثلاً: فكة من البيت' : 'مثلاً: مسحوبات صاحب المحل'} />
      </Field>
      <div className="flex gap-2 pt-2">
        <button className="btn-primary" type="submit" disabled={amount <= 0}>
          تسجيل
        </button>
        <button className="btn-secondary" type="button" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
