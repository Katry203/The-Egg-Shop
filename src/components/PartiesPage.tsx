import { useState } from 'react';
import { useStore } from '../lib/db';
import { customerBalance, partyStatement, supplierBalance } from '../lib/selectors';
import { openWhatsApp, statementText } from '../lib/share';
import { useToast } from '../lib/toast';
import type { Party } from '../lib/types';
import { fmtDate, fmtMoney, today } from '../lib/utils';
import { Card, Empty, Field, Modal, NumInput, PageHeader, Stat, TableWrap } from './ui';

type Kind = 'supplier' | 'customer';

const T = {
  supplier: {
    title: 'الموردين',
    subtitle: 'اللي بتشتري منهم البيض والبضاعة — تابع ليهم كام وادفعلهم',
    one: 'مورد',
    balanceLabel: 'ليه عندك',
    totalLabel: 'إجمالي المستحق للموردين',
    payBtn: 'دفع فلوس',
    payTitle: 'دفع فلوس للمورد',
    openingHint: 'لو كان ليه فلوس عندك قبل ما تبدأ تستخدم البرنامج',
  },
  customer: {
    title: 'العملاء',
    subtitle: 'العملاء اللي بيشتروا آجل (محلات، مطاعم...) — تابع عليهم كام وحصّل منهم',
    one: 'عميل',
    balanceLabel: 'عليه ليك',
    totalLabel: 'إجمالي الفلوس اللي برة عند العملاء',
    payBtn: 'تحصيل',
    payTitle: 'تحصيل فلوس من العميل',
    openingHint: 'لو كان عليه فلوس ليك قبل ما تبدأ تستخدم البرنامج',
  },
} as const;

export default function PartiesPage({ kind }: { kind: Kind }) {
  const { db, add, update, remove } = useStore();
  const toast = useToast();
  const t = T[kind];
  const listKey = kind === 'supplier' ? 'suppliers' : 'customers';
  const payKey = kind === 'supplier' ? 'supplierPayments' : 'customerPayments';
  const parties = db[listKey];
  const balance = (id: string) => (kind === 'supplier' ? supplierBalance(db, id) : customerBalance(db, id));

  const [editing, setEditing] = useState<Partial<Party> | null>(null);
  const [paying, setPaying] = useState<Party | null>(null);
  const [statementOf, setStatementOf] = useState<Party | null>(null);
  const [q, setQ] = useState('');

  const rows = parties
    .filter(p => !q || p.name.includes(q) || p.phone?.includes(q))
    .map(p => ({ p, bal: balance(p.id) }))
    .sort((a, b) => b.bal - a.bal);
  const totalDue = rows.reduce((a, r) => a + Math.max(0, r.bal), 0);

  const hasTx = (id: string) =>
    kind === 'supplier'
      ? db.purchases.some(x => x.supplierId === id) || db.supplierPayments.some(x => x.partyId === id)
      : db.sales.some(x => x.customerId === id) || db.customerPayments.some(x => x.partyId === id);

  const saveParty = () => {
    if (!editing?.name?.trim()) return;
    const data = { name: editing.name.trim(), phone: editing.phone?.trim() || undefined, notes: editing.notes?.trim() || undefined, openingBalance: editing.openingBalance ?? 0 };
    if (editing.id) update(listKey, editing.id, data);
    else add(listKey, data);
    toast(editing.id ? 'تم حفظ التعديل' : `تم إضافة ${data.name}`);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <button className="btn-primary" onClick={() => setEditing({ openingBalance: 0 })}>
            + {t.one} جديد
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={`عدد ال${t.title}`} value={parties.length} icon={kind === 'supplier' ? '🚚' : '👥'} />
        <Stat label={t.totalLabel} value={fmtMoney(totalDue)} tone={totalDue > 0 ? 'red' : 'green'} icon="💰" />
      </div>

      <Card title={`قائمة ال${t.title}`} actions={<input className="input w-48 py-1" placeholder="بحث بالاسم أو التليفون" value={q} onChange={e => setQ(e.target.value)} />} bodyClass="">
        {rows.length ? (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>الاسم</th>
                  <th>التليفون</th>
                  <th>الرصيد</th>
                  <th>ملاحظات</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ p, bal }) => (
                  <tr key={p.id}>
                    <td className="font-bold">{p.name}</td>
                    <td className="num" dir="ltr">
                      {p.phone || '—'}
                    </td>
                    <td className={`num font-bold ${bal > 0 ? 'text-rose-600' : bal < 0 ? 'text-emerald-600' : 'text-stone-400'}`}>
                      {bal === 0 ? 'خالص' : `${fmtMoney(Math.abs(bal))} ${bal > 0 ? t.balanceLabel : '(مقدّم)'}`}
                    </td>
                    <td className="text-stone-500">{p.notes}</td>
                    <td className="whitespace-nowrap">
                      <button className="btn-primary btn-sm" onClick={() => setPaying(p)}>
                        {t.payBtn}
                      </button>
                      <button className="btn-ghost btn-sm" onClick={() => setStatementOf(p)}>
                        كشف حساب
                      </button>
                      {p.phone && (
                        <button className="btn-ghost btn-sm" title="ابعت كشف الحساب واتساب" onClick={() => openWhatsApp(statementText(db, kind, p), p.phone)}>
                          📱
                        </button>
                      )}
                      <button className="btn-ghost btn-sm" onClick={() => setEditing(p)}>
                        تعديل
                      </button>
                      <button
                        className="btn-ghost btn-sm text-rose-500"
                        onClick={() => {
                          if (hasTx(p.id)) return alert(`مينفعش تحذف ${p.name} لأن ليه حركات مسجلة. امسح الفواتير والمدفوعات بتاعته الأول.`);
                          remove(listKey, p.id, p.name);
                        }}
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <Empty>{parties.length ? 'مفيش نتايج' : `لسه مضفتش أي ${t.one}`}</Empty>
        )}
      </Card>

      <PaymentsLog kind={kind} />

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `تعديل ${t.one}` : `${t.one} جديد`}>
        {editing && (
          <form
            className="space-y-3"
            onSubmit={e => {
              e.preventDefault();
              saveParty();
            }}
          >
            <Field label="الاسم *">
              <input className="input" autoFocus value={editing.name ?? ''} onChange={e => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="التليفون">
              <input className="input" dir="ltr" value={editing.phone ?? ''} onChange={e => setEditing({ ...editing, phone: e.target.value })} />
            </Field>
            <Field label="رصيد أول المدة" hint={t.openingHint}>
              <NumInput value={editing.openingBalance ?? 0} onChange={v => setEditing({ ...editing, openingBalance: v })} />
            </Field>
            <Field label="ملاحظات">
              <input className="input" value={editing.notes ?? ''} onChange={e => setEditing({ ...editing, notes: e.target.value })} />
            </Field>
            <div className="flex gap-2 pt-2">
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

      <Modal open={!!paying} onClose={() => setPaying(null)} title={`${t.payTitle}: ${paying?.name ?? ''}`}>
        {paying && (
          <PaymentForm
            balance={balance(paying.id)}
            balanceLabel={t.balanceLabel}
            onCancel={() => setPaying(null)}
            onSave={(date, amount, notes) => {
              add(payKey, { date, partyId: paying.id, amount, notes });
              toast(`${kind === 'supplier' ? 'اتدفع' : 'اتحصّل'} ${fmtMoney(amount)} — ${paying.name}`);
              setPaying(null);
            }}
          />
        )}
      </Modal>

      <Modal wide open={!!statementOf} onClose={() => setStatementOf(null)} title={`كشف حساب: ${statementOf?.name ?? ''}`}>
        {statementOf && <Statement kind={kind} party={statementOf} />}
      </Modal>
    </div>
  );
}

function PaymentForm({ balance, balanceLabel, onSave, onCancel }: { balance: number; balanceLabel: string; onSave: (date: string, amount: number, notes?: string) => void; onCancel: () => void }) {
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(Math.max(0, balance));
  const [notes, setNotes] = useState('');
  return (
    <form
      className="space-y-3"
      onSubmit={e => {
        e.preventDefault();
        if (amount > 0) onSave(date, amount, notes.trim() || undefined);
      }}
    >
      <div className="rounded-xl bg-stone-50 p-3 text-sm">
        الرصيد الحالي: <b className="num">{fmtMoney(Math.abs(balance))}</b> {balance > 0 ? balanceLabel : balance < 0 ? '(مقدّم)' : ''}
      </div>
      <Field label="المبلغ">
        <NumInput value={amount} onChange={setAmount} autoFocus />
      </Field>
      <Field label="التاريخ">
        <input type="date" className="input" value={date} onChange={e => setDate(e.target.value || today())} />
      </Field>
      <Field label="ملاحظات">
        <input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="مثلاً: تحويل فودافون كاش" />
      </Field>
      {amount > 0 && <div className="text-sm text-stone-600">الرصيد بعد العملية: <b className="num">{fmtMoney(balance - amount)}</b></div>}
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

export function Statement({ kind, party }: { kind: Kind; party: Party }) {
  const { db } = useStore();
  const rows = partyStatement(db, kind, party.id);
  if (!rows.length) return <Empty>مفيش حركات</Empty>;
  return (
    <div>
      <TableWrap>
        <table className="table">
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>البيان</th>
              <th>{kind === 'supplier' ? 'عليك (مشتريات)' : 'عليه (مبيعات)'}</th>
              <th>{kind === 'supplier' ? 'دفعت' : 'دفع'}</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="num">{r.date ? fmtDate(r.date) : '—'}</td>
                <td>{r.desc}</td>
                <td className="num">{r.debit ? fmtMoney(r.debit) : ''}</td>
                <td className="num text-emerald-700">{r.credit ? fmtMoney(r.credit) : ''}</td>
                <td className="num font-bold">{fmtMoney(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <div className="no-print mt-3 flex gap-2">
        <button className="btn-secondary btn-sm" onClick={() => window.print()}>
          🖨 طباعة
        </button>
        <button className="btn-secondary btn-sm" onClick={() => openWhatsApp(statementText(db, kind, party), party.phone)}>
          📱 ابعته واتساب
        </button>
      </div>
    </div>
  );
}

function PaymentsLog({ kind }: { kind: Kind }) {
  const { db, remove } = useStore();
  const payKey = kind === 'supplier' ? 'supplierPayments' : 'customerPayments';
  const parties = kind === 'supplier' ? db.suppliers : db.customers;
  const list = [...db[payKey]].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date))).slice(0, 50);
  return (
    <Card title={kind === 'supplier' ? 'آخر المدفوعات للموردين' : 'آخر التحصيلات من العملاء'} bodyClass="">
      {list.length ? (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>{kind === 'supplier' ? 'المورد' : 'العميل'}</th>
                <th>المبلغ</th>
                <th>ملاحظات</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map(p => (
                <tr key={p.id}>
                  <td className="num">{fmtDate(p.date)}</td>
                  <td className="font-semibold">{parties.find(x => x.id === p.partyId)?.name ?? '—'}</td>
                  <td className="num font-bold">{fmtMoney(p.amount)}</td>
                  <td className="text-stone-500">{p.notes}</td>
                  <td>
                    <button className="btn-ghost btn-sm text-rose-500" onClick={() => remove(payKey, p.id, `عملية ${fmtMoney(p.amount)}`)}>
                      حذف
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ) : (
        <Empty>مفيش عمليات لسه</Empty>
      )}
    </Card>
  );
}
