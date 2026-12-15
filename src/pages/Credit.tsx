import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Statement } from '../components/PartiesPage';
import { Card, Empty, Field, Modal, NumInput, PageHeader, Stat, TableWrap } from '../components/ui';
import { useStore } from '../lib/db';
import { customerBalance } from '../lib/selectors';
import { openWhatsApp, statementText } from '../lib/share';
import { useToast } from '../lib/toast';
import type { Party } from '../lib/types';
import { fmtDate, fmtMoney, round2, today } from '../lib/utils';

/** كل العملاء اللي عليهم فلوس، والتحصيل منهم */
export default function Credit() {
  const { db, add, remove } = useStore();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [collecting, setCollecting] = useState<Party | null>(null);
  const [statementOf, setStatementOf] = useState<Party | null>(null);
  const t = today();

  const debtors = db.customers
    .map(c => {
      const latest = <T extends { date: string; createdAt: number }>(xs: T[]) => xs.reduce<T | undefined>((a, x) => (!a || x.date > a.date || (x.date === a.date && x.createdAt > a.createdAt) ? x : a), undefined);
      return {
        c,
        bal: customerBalance(db, c.id),
        lastSale: latest(db.sales.filter(s => s.customerId === c.id && s.paid < s.total)),
        lastPay: latest(db.customerPayments.filter(p => p.partyId === c.id)),
      };
    })
    .filter(r => r.bal > 0)
    .sort((a, b) => b.bal - a.bal);
  const shown = debtors.filter(r => !q.trim() || r.c.name.includes(q.trim()) || r.c.phone?.includes(q.trim()));
  const collectedToday = db.customerPayments.filter(p => p.date === t).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="space-y-5">
      <PageHeader
        title="الآجل والتحصيل"
        subtitle="العملاء اللي أخدوا بضاعة ولسه مادفعوش — على كل واحد كام، وحصّل منهم"
        actions={
          <Link to="/sales?credit=1" className="btn-primary">
            + بيع آجل
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="إجمالي الآجل" value={fmtMoney(debtors.reduce((a, r) => a + r.bal, 0))} tone={debtors.length ? 'red' : 'green'} icon="📝" />
        <Stat label="عملاء عليهم فلوس" value={debtors.length} icon="👥" />
        <Stat label="اتحصّل النهارده" value={fmtMoney(collectedToday.reduce((a, p) => a + p.amount, 0))} tone="green" icon="💵" />
      </div>

      <Card title="عليهم فلوس" actions={<input className="input w-48 py-1" placeholder="بحث بالاسم أو التليفون" value={q} onChange={e => setQ(e.target.value)} />} bodyClass="">
        {shown.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>العميل</th>
                  <th>عليه</th>
                  <th>آخر فاتورة آجل</th>
                  <th>آخر تحصيل</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ c, bal, lastSale, lastPay }) => (
                  <tr key={c.id}>
                    <td>
                      <div className="font-bold">{c.name}</div>
                      {c.phone && (
                        <div className="num text-xs text-stone-500" dir="ltr">
                          {c.phone}
                        </div>
                      )}
                    </td>
                    <td className="num font-bold whitespace-nowrap text-rose-600">{fmtMoney(bal)}</td>
                    <td className="num whitespace-nowrap">{lastSale ? fmtDate(lastSale.date) : '—'}</td>
                    <td className="num whitespace-nowrap">{lastPay ? `${fmtMoney(lastPay.amount)} — ${fmtDate(lastPay.date)}` : '—'}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-primary btn-sm" onClick={() => setCollecting(c)}>
                        تحصيل
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => setStatementOf(c)}>
                        كشف حساب
                      </button>
                      <Link className="btn-ghost btn-sm" to={`/sales?credit=1&customer=${c.id}`}>
                        + بيع آجل
                      </Link>
                      {c.phone && (
                        <button className="btn-ghost btn-sm" title="ابعتله حسابه واتساب" aria-label="ابعتله حسابه واتساب" onClick={() => openWhatsApp(statementText(db, 'customer', c), c.phone)}>
                          📱
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <Empty>{debtors.length ? 'مفيش نتايج' : 'مفيش حد عليه فلوس ✓'}</Empty>
        )}
      </Card>

      <Card title="تحصيلات النهارده" bodyClass="">
        {collectedToday.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>العميل</th>
                  <th>المبلغ</th>
                  <th>ملاحظات</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {collectedToday.map(p => (
                  <tr key={p.id}>
                    <td className="font-semibold">{db.customers.find(c => c.id === p.partyId)?.name ?? '—'}</td>
                    <td className="num font-bold whitespace-nowrap">{fmtMoney(p.amount)}</td>
                    <td className="text-stone-500">{p.notes}</td>
                    <td>
                      <button className="btn-ghost btn-sm text-rose-500" onClick={() => remove('customerPayments', p.id, `تحصيل ${fmtMoney(p.amount)}`)}>
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <Empty>لسه محصّلتش حاجة النهارده</Empty>
        )}
      </Card>

      <Modal open={!!collecting} onClose={() => setCollecting(null)} title={`تحصيل من: ${collecting?.name ?? ''}`}>
        {collecting && (
          <CollectForm
            balance={customerBalance(db, collecting.id)}
            onCancel={() => setCollecting(null)}
            onSave={(amount, notes) => {
              add('customerPayments', { date: today(), partyId: collecting.id, amount, notes });
              toast(`اتحصّل ${fmtMoney(amount)} من ${collecting.name}`);
              setCollecting(null);
            }}
          />
        )}
      </Modal>

      <Modal wide open={!!statementOf} onClose={() => setStatementOf(null)} title={`كشف حساب: ${statementOf?.name ?? ''}`}>
        {statementOf && <Statement kind="customer" party={statementOf} />}
      </Modal>
    </div>
  );
}

function CollectForm({ balance, onSave, onCancel }: { balance: number; onSave: (amount: number, notes?: string) => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const left = round2(balance - amount);
  return (
    <form
      className="space-y-3"
      onSubmit={e => {
        e.preventDefault();
        if (amount > 0) onSave(amount, notes.trim() || undefined);
      }}
    >
      <div className="flex items-center justify-between rounded-xl bg-stone-50 p-3 text-sm">
        <span>
          عليه دلوقتي: <b className="num text-rose-600">{fmtMoney(balance)}</b>
        </span>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setAmount(balance)}>
          دفع كله
        </button>
      </div>
      <Field label="حصّلت منه كام النهارده؟">
        <NumInput value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Field label="ملاحظات">
        <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="اختياري" />
      </Field>
      {amount > 0 && (
        <div className="text-sm text-stone-600">
          {left > 0 ? 'هيفضل عليه: ' : left < 0 ? 'دفع زيادة، وهتتسجل ليه مقدّم: ' : 'الحساب هيبقى خالص ✓'}
          {left !== 0 && <b className="num">{fmtMoney(Math.abs(left))}</b>}
        </div>
      )}
      <div className="flex gap-2 pt-2">
        <button className="btn-primary" type="submit" disabled={amount <= 0}>
          تسجيل التحصيل
        </button>
        <button className="btn-secondary" type="button" onClick={onCancel}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
