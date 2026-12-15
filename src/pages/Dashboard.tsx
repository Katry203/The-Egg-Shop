import { useState } from 'react';
import { Link } from 'react-router-dom';
import DailyChart from '../components/DailyChart';
import { Badge, Card, Empty, PageHeader, Stat } from '../components/ui';
import { useAccount } from '../lib/account';
import { useDB } from '../lib/db';
import { cashBalance, customerBalance, periodSummary, stockByProduct, supplierBalance } from '../lib/selectors';
import { addDays, dayName, fmtDate, fmtMoney, fmtQty, fmtTotals, lowStockLimit, productIcon, today } from '../lib/utils';

export default function Dashboard() {
  const db = useDB();
  const account = useAccount();
  const t = today();
  const s = periodSummary(db, t, t);
  const stock = stockByProduct(db);
  const cash = cashBalance(db);

  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const chart = days.map(date => ({
    date,
    sales: db.sales.filter(x => x.date === date).reduce((a, x) => a + x.total, 0),
    purchases: db.purchases.filter(x => x.date === date).reduce((a, x) => a + x.total, 0),
  }));

  const supplierDues = db.suppliers.map(p => ({ p, bal: supplierBalance(db, p.id) })).filter(x => x.bal > 0).sort((a, b) => b.bal - a.bal);
  const customerDues = db.customers.map(p => ({ p, bal: customerBalance(db, p.id) })).filter(x => x.bal > 0).sort((a, b) => b.bal - a.bal);
  const lowStock = db.products.filter(p => p.active && (stock[p.id] ?? 0) < lowStockLimit(p, db.settings));
  const isNew = !db.sales.length && !db.purchases.length && !db.suppliers.length;
  const lastBackup = db.settings.lastBackupAt;
  const [now] = useState(() => Date.now());
  const backupDays = lastBackup ? Math.floor((now - lastBackup) / 86400000) : null;
  const needBackup = !isNew && db.sales.length >= 5 && (backupDays === null || backupDays >= 7);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`أهلاً بيك في ${db.settings.shopName} 👋`}
        subtitle={`${dayName(t)} ${fmtDate(t)}`}
        actions={
          <>
            <Link to="/sales" className="btn-primary">
              + بيع جديد
            </Link>
            <Link to="/purchases" className="btn-secondary">
              + استلام بضاعة
            </Link>
            <Link to="/products?prices=1" className="btn-secondary">
              💲 الأسعار
            </Link>
            <Link to="/reports" className="btn-secondary">
              📊 تقرير اليوم
            </Link>
          </>
        }
      />

      {needBackup && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
          <span>
            💾 {backupDays === null ? 'لسه ماخدتش نسخة احتياطية من بياناتك.' : `آخر نسخة احتياطية من ${backupDays} يوم.`} {!account && 'البيانات متخزنة على الجهاز ده بس — '}خد نسخة واحفظها في مكان تاني.
          </span>
          <Link to="/settings" className="btn-secondary btn-sm">
            خد نسخة دلوقتي
          </Link>
        </div>
      )}

      {isNew && (
        <div className="card border-brand-200 bg-brand-50 p-5">
          <h2 className="mb-2 text-lg font-bold text-brand-900">ابدأ في 3 خطوات</h2>
          <ol className="list-inside list-decimal space-y-1 text-sm text-brand-900">
            <li>
              راجع <Link className="font-bold underline" to="/products">الأصناف والأسعار</Link> (أبيض، أحمر، بلدي...)
            </li>
            <li>
              ضيف <Link className="font-bold underline" to="/suppliers">الموردين</Link> وسجّل <Link className="font-bold underline" to="/stocktaking">البيض اللي عندك دلوقتي</Link>
            </li>
            <li>
              ابدأ سجّل <Link className="font-bold underline" to="/sales">المبيعات</Link> و<Link className="font-bold underline" to="/purchases">الاستلام</Link> كل يوم
            </li>
          </ol>
          <p className="mt-3 text-xs text-brand-800">
            عايز تجرب الأول؟ من <Link className="underline" to="/settings">الإعدادات</Link> حمّل بيانات تجريبية.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="مبيعات النهارده" value={fmtMoney(s.salesTotal)} hint={`${s.salesCount} فاتورة • ربح ${fmtMoney(s.netProfit)}`} tone="amber" icon="🛒" />
        <Stat label="اتباع النهارده" value={fmtTotals({ eggs: s.eggsSold, pieces: s.piecesSold })} hint={`${s.eggsSold.toLocaleString('en-US')} بيضة`} icon="🥚" />
        <Stat label="استلمته النهارده" value={fmtTotals({ eggs: s.eggsIn, pieces: s.piecesIn })} hint={fmtMoney(s.purchasesTotal)} icon="🚚" />
        <Stat label="دفعت للموردين النهارده" value={fmtMoney(s.paidToSuppliers)} icon="💸" />
        <Stat label="مصروفات النهارده" value={fmtMoney(s.expensesTotal)} icon="🧾" />
        <Stat label="فلوس الخزنة دلوقتي" value={fmtMoney(cash)} tone={cash >= 0 ? 'green' : 'red'} icon="💰" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="المبيعات والمشتريات — آخر 14 يوم">
          <DailyChart data={chart} />
        </Card>

        <Card title="المخزون الحالي" actions={<Link to="/inventory" className="text-xs font-semibold text-brand-700">التفاصيل ←</Link>}>
          <ul className="space-y-3">
            {db.products
              .filter(p => p.active)
              .map(p => {
                const q = stock[p.id] ?? 0;
                const low = lowStock.includes(p);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap font-semibold">
                      {productIcon(p)} {p.name}
                    </span>
                    <span className={`num text-end text-sm font-bold whitespace-normal ${low ? 'text-rose-600' : ''}`}>
                      {fmtQty(q, p)} {low && <Badge tone="red">قرب يخلص</Badge>}
                    </span>
                  </li>
                );
              })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="ناس ليها فلوس عندك (الموردين)" actions={<Link to="/suppliers" className="text-xs font-semibold text-brand-700">الموردين ←</Link>}>
          {supplierDues.length ? (
            <ul className="divide-y divide-stone-100 text-sm">
              {supplierDues.slice(0, 6).map(({ p, bal }) => (
                <li key={p.id} className="flex justify-between py-2">
                  <span>{p.name}</span>
                  <span className="num font-bold text-rose-600">{fmtMoney(bal)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مش عليك فلوس لحد ✓</Empty>
          )}
        </Card>
        <Card title="فلوس ليك برة (العملاء)" actions={<Link to="/customers" className="text-xs font-semibold text-brand-700">العملاء ←</Link>}>
          {customerDues.length ? (
            <ul className="divide-y divide-stone-100 text-sm">
              {customerDues.slice(0, 6).map(({ p, bal }) => (
                <li key={p.id} className="flex justify-between py-2">
                  <span>{p.name}</span>
                  <span className="num font-bold text-emerald-700">{fmtMoney(bal)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مفيش فلوس برة ✓</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}
