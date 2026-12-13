import { emptyDB } from './db';
import type { DB, PurchaseLine, SaleLine } from './types';
import { addDays, purchaseLineTotal, round2, saleLineTotal, today, uid } from './utils';

/** بيانات تجريبية لأسبوعين عشان تجرب البرنامج */
export function demoDB(): DB {
  const db = emptyDB();
  db.settings.openingCash = 20000;
  const [white, red, baladi] = db.products;
  const t0 = Date.now() - 20 * 86400000;
  let tick = 0;
  const ts = () => t0 + ++tick * 1000;
  // صنف بيتباع بالقطعة
  const cheese = { id: uid(), name: 'جبنة قريش', unit: 'piece' as const, perCarton: 1, cartonPrice: 25, eggPrice: 25, minStock: 5, active: true, createdAt: ts() };
  db.products.push(cheese);

  const sup = (name: string, phone: string) => ({ id: uid(), name, phone, openingBalance: 0, createdAt: ts() });
  db.suppliers = [sup('مزرعة الأمل', '01001234567'), sup('الحاج سيد — بيض بلدي', '01112223334')];
  const cus = (name: string, phone: string) => ({ id: uid(), name, phone, openingBalance: 0, createdAt: ts() });
  db.customers = [cus('مطعم الشيف', '01223334445'), cus('سوبر ماركت النور', '01556667778')];

  // رصيد بداية
  for (const [p, c] of [[white, 20], [red, 15], [baladi, 6], [cheese, 8]] as const)
    db.adjustments.push({ id: uid(), productId: p.id, eggs: c * p.perCarton, date: addDays(today(), -14), reason: 'opening', notes: 'رصيد البداية', createdAt: ts() });

  let seed = 7;
  const rnd = (n: number) => {
    seed = (seed * 9301 + 49297) % 233280;
    return Math.floor((seed / 233280) * n);
  };

  for (let d = -13; d <= 0; d++) {
    const date = addDays(today(), d);
    // استلام كل 3 أيام
    if ((d + 13) % 3 === 0) {
      const lines: PurchaseLine[] = [
        { productId: white.id, cartons: 20 + rnd(10), eggs: 0, cartonCost: 128 },
        { productId: red.id, cartons: 15 + rnd(8), eggs: 0, cartonCost: 138 },
      ];
      const total = round2(lines.reduce((a, l) => a + purchaseLineTotal(l), 0));
      db.purchases.push({ id: uid(), no: ++db.counters.purchase, date, supplierId: db.suppliers[0].id, lines, total, paid: round2(total * 0.6), createdAt: ts() });
    }
    if ((d + 13) % 5 === 0) {
      const lines: PurchaseLine[] = [{ productId: baladi.id, cartons: 8 + rnd(5), eggs: 0, cartonCost: 165 }];
      const total = round2(lines.reduce((a, l) => a + purchaseLineTotal(l), 0));
      db.purchases.push({ id: uid(), no: ++db.counters.purchase, date, supplierId: db.suppliers[1].id, lines, total, paid: total, createdAt: ts() });
    }
    // مبيعات اليوم
    const n = 5 + rnd(6);
    for (let i = 0; i < n; i++) {
      const p = [white, white, red, red, baladi][rnd(5)];
      const byEgg = rnd(3) === 0;
      const lines: SaleLine[] = [{ productId: p.id, cartons: byEgg ? 0 : 1 + rnd(3), eggs: byEgg ? 5 + rnd(15) : 0, cartonPrice: p.cartonPrice, eggPrice: p.eggPrice }];
      if (rnd(4) === 0) lines.push({ productId: cheese.id, cartons: 0, eggs: 1 + rnd(2), cartonPrice: cheese.cartonPrice, eggPrice: cheese.eggPrice });
      const total = round2(lines.reduce((a, l) => a + saleLineTotal(l), 0));
      const credit = i === 0 && rnd(2) === 0;
      db.sales.push({ id: uid(), no: ++db.counters.sale, date, customerId: credit ? db.customers[rnd(2)].id : undefined, lines, discount: 0, total, paid: credit ? 0 : total, createdAt: ts() });
    }
    if ((d + 13) % 4 === 0) {
      const lines: PurchaseLine[] = [{ productId: cheese.id, cartons: 0, eggs: 10 + rnd(5), cartonCost: 19 }];
      const total = round2(lines.reduce((a, l) => a + purchaseLineTotal(l, 1), 0));
      db.purchases.push({ id: uid(), no: ++db.counters.purchase, date, supplierId: db.suppliers[0].id, lines, total, paid: total, createdAt: ts() });
    }
    if (rnd(3) === 0) db.adjustments.push({ id: uid(), productId: white.id, eggs: -(2 + rnd(6)), date, reason: 'broken', notes: 'كسر', createdAt: ts() });
    if (rnd(2) === 0) db.expenses.push({ id: uid(), date, category: 'مواصلات / نقل', amount: 50 + rnd(5) * 10, createdAt: ts() });
    if (d === -10) db.expenses.push({ id: uid(), date, category: 'إيجار', amount: 3000, createdAt: ts() });
    if (d === -6) db.supplierPayments.push({ id: uid(), date, partyId: db.suppliers[0].id, amount: 4000, notes: 'دفعة من الحساب', createdAt: ts() });
    if (d === -3) db.customerPayments.push({ id: uid(), date, partyId: db.customers[0].id, amount: 300, createdAt: ts() });
  }
  return db;
}
