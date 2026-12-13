import type { DateStr, DB, ID } from './types';
import { addDays, inRange, isPiece, lineEggs, perCartonOf, purchaseLineTotal, qtyTotals, round2, saleLineTotal } from './utils';

const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));

/* ---------- المخزون ---------- */

/** رصيد كل صنف بالبيض (لحد تاريخ معين لو اتحدد) */
export function stockByProduct(db: DB, upTo?: DateStr): Record<ID, number> {
  const stock: Record<ID, number> = {};
  for (const p of db.products) stock[p.id] = 0;
  const ok = (d: DateStr) => !upTo || d <= upTo;
  const pc = (id: ID) => perCartonOf(db.products, id);
  for (const pu of db.purchases) if (ok(pu.date)) for (const l of pu.lines) stock[l.productId] = (stock[l.productId] ?? 0) + lineEggs(l, pc(l.productId));
  for (const s of db.sales) if (ok(s.date)) for (const l of s.lines) stock[l.productId] = (stock[l.productId] ?? 0) - lineEggs(l, pc(l.productId));
  for (const a of db.adjustments) if (ok(a.date)) stock[a.productId] = (stock[a.productId] ?? 0) + a.eggs;
  return stock;
}

/** متوسط تكلفة البيضة لكل صنف (متوسط مرجّح من كل المشتريات) */
export function avgCostPerEgg(db: DB): Record<ID, number> {
  const eggs: Record<ID, number> = {};
  const cost: Record<ID, number> = {};
  for (const pu of db.purchases)
    for (const l of pu.lines) {
      const pc = perCartonOf(db.products, l.productId);
      eggs[l.productId] = (eggs[l.productId] ?? 0) + lineEggs(l, pc);
      cost[l.productId] = (cost[l.productId] ?? 0) + purchaseLineTotal(l, pc);
    }
  const out: Record<ID, number> = {};
  for (const p of db.products) out[p.id] = eggs[p.id] ? cost[p.id] / eggs[p.id] : 0;
  return out;
}

export type MovementKind = 'purchase' | 'sale' | 'broken' | 'stocktake' | 'opening' | 'other';

export interface StockMovement {
  date: DateStr;
  createdAt: number;
  productId: ID;
  kind: MovementKind;
  eggs: number;
  ref: string;
  adjustmentId?: ID;
}

export const movementLabels: Record<MovementKind, [string, 'green' | 'blue' | 'red' | 'amber' | 'gray']> = {
  purchase: ['استلام من مورد', 'green'],
  sale: ['بيع', 'blue'],
  broken: ['كسر / تالف', 'red'],
  stocktake: ['تسوية جرد', 'amber'],
  opening: ['رصيد أول المدة', 'gray'],
  other: ['تعديل', 'gray'],
};

export function stockMovements(db: DB): StockMovement[] {
  const out: StockMovement[] = [];
  const pc = (id: ID) => perCartonOf(db.products, id);
  const supplier = (id: ID) => db.suppliers.find(s => s.id === id)?.name ?? '—';
  const customer = (id?: ID) => (id ? db.customers.find(c => c.id === id)?.name ?? '—' : 'عميل نقدي');
  for (const pu of db.purchases)
    for (const l of pu.lines)
      out.push({ date: pu.date, createdAt: pu.createdAt, productId: l.productId, kind: 'purchase', eggs: lineEggs(l, pc(l.productId)), ref: `فاتورة شراء #${pu.no} — ${supplier(pu.supplierId)}` });
  for (const s of db.sales)
    for (const l of s.lines)
      out.push({ date: s.date, createdAt: s.createdAt, productId: l.productId, kind: 'sale', eggs: -lineEggs(l, pc(l.productId)), ref: `فاتورة بيع #${s.no} — ${customer(s.customerId)}` });
  for (const a of db.adjustments)
    out.push({ date: a.date, createdAt: a.createdAt, productId: a.productId, kind: a.reason, eggs: a.eggs, ref: a.notes || '', adjustmentId: a.id });
  return out.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)));
}

/* ---------- أرصدة الموردين والعملاء ---------- */

export function supplierBalance(db: DB, id: ID): number {
  const s = db.suppliers.find(x => x.id === id);
  const purchases = db.purchases.filter(p => p.supplierId === id);
  return round2(
    (s?.openingBalance ?? 0) +
      sum(purchases.map(p => p.total - p.paid)) -
      sum(db.supplierPayments.filter(p => p.partyId === id).map(p => p.amount)),
  );
}

export function customerBalance(db: DB, id: ID): number {
  const c = db.customers.find(x => x.id === id);
  const sales = db.sales.filter(s => s.customerId === id);
  return round2(
    (c?.openingBalance ?? 0) +
      sum(sales.map(s => s.total - s.paid)) -
      sum(db.customerPayments.filter(p => p.partyId === id).map(p => p.amount)),
  );
}

export interface StatementRow {
  date: DateStr;
  createdAt: number;
  desc: string;
  /** يزوّد الرصيد */
  debit: number;
  /** يقلل الرصيد */
  credit: number;
  balance: number;
}

export function partyStatement(db: DB, kind: 'supplier' | 'customer', id: ID): StatementRow[] {
  const party = (kind === 'supplier' ? db.suppliers : db.customers).find(x => x.id === id);
  const rows: Omit<StatementRow, 'balance'>[] = [];
  if (kind === 'supplier') {
    for (const p of db.purchases.filter(x => x.supplierId === id)) {
      rows.push({ date: p.date, createdAt: p.createdAt, desc: `فاتورة شراء #${p.no}`, debit: p.total, credit: 0 });
      if (p.paid) rows.push({ date: p.date, createdAt: p.createdAt + 1, desc: `مدفوع مع فاتورة #${p.no}`, debit: 0, credit: p.paid });
    }
    for (const p of db.supplierPayments.filter(x => x.partyId === id))
      rows.push({ date: p.date, createdAt: p.createdAt, desc: `دفعة للمورد${p.notes ? ' — ' + p.notes : ''}`, debit: 0, credit: p.amount });
  } else {
    for (const s of db.sales.filter(x => x.customerId === id)) {
      rows.push({ date: s.date, createdAt: s.createdAt, desc: `فاتورة بيع #${s.no}`, debit: s.total, credit: 0 });
      if (s.paid) rows.push({ date: s.date, createdAt: s.createdAt + 1, desc: `مدفوع مع فاتورة #${s.no}`, debit: 0, credit: s.paid });
    }
    for (const p of db.customerPayments.filter(x => x.partyId === id))
      rows.push({ date: p.date, createdAt: p.createdAt, desc: `تحصيل من العميل${p.notes ? ' — ' + p.notes : ''}`, debit: 0, credit: p.amount });
  }
  rows.sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date.localeCompare(b.date)));
  let bal = party?.openingBalance ?? 0;
  const out: StatementRow[] = [];
  if (bal) out.push({ date: '', createdAt: 0, desc: 'رصيد أول المدة', debit: bal > 0 ? bal : 0, credit: bal < 0 ? -bal : 0, balance: bal });
  for (const r of rows) {
    bal = round2(bal + r.debit - r.credit);
    out.push({ ...r, balance: bal });
  }
  return out;
}

/* ---------- الخزنة ---------- */

export interface CashRow {
  date: DateStr;
  createdAt: number;
  desc: string;
  source: 'sale' | 'collection' | 'purchase' | 'supplierPayment' | 'expense' | 'manual';
  amountIn: number;
  amountOut: number;
  /** لحركات الإيداع/السحب اليدوية */
  entryId?: ID;
}

export function cashLedger(db: DB): CashRow[] {
  const rows: CashRow[] = [];
  const supplier = (id: ID) => db.suppliers.find(s => s.id === id)?.name ?? '—';
  const customer = (id?: ID) => (id ? db.customers.find(c => c.id === id)?.name ?? '—' : 'عميل نقدي');
  for (const s of db.sales) if (s.paid) rows.push({ date: s.date, createdAt: s.createdAt, source: 'sale', desc: `بيع #${s.no} — ${customer(s.customerId)}`, amountIn: s.paid, amountOut: 0 });
  for (const p of db.customerPayments) rows.push({ date: p.date, createdAt: p.createdAt, source: 'collection', desc: `تحصيل من ${customer(p.partyId)}`, amountIn: p.amount, amountOut: 0 });
  for (const p of db.purchases) if (p.paid) rows.push({ date: p.date, createdAt: p.createdAt, source: 'purchase', desc: `شراء #${p.no} — ${supplier(p.supplierId)}`, amountIn: 0, amountOut: p.paid });
  for (const p of db.supplierPayments) rows.push({ date: p.date, createdAt: p.createdAt, source: 'supplierPayment', desc: `دفعة للمورد ${supplier(p.partyId)}`, amountIn: 0, amountOut: p.amount });
  for (const e of db.expenses) rows.push({ date: e.date, createdAt: e.createdAt, source: 'expense', desc: `مصروف: ${e.category}${e.notes ? ' — ' + e.notes : ''}`, amountIn: 0, amountOut: e.amount });
  for (const c of db.cashEntries)
    rows.push({ date: c.date, createdAt: c.createdAt, source: 'manual', desc: (c.kind === 'in' ? 'إيداع' : 'سحب') + (c.notes ? ' — ' + c.notes : ''), amountIn: c.kind === 'in' ? c.amount : 0, amountOut: c.kind === 'out' ? c.amount : 0, entryId: c.id });
  return rows.sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date.localeCompare(b.date)));
}

export function cashBalance(db: DB, upTo?: DateStr): number {
  const rows = cashLedger(db).filter(r => !upTo || r.date <= upTo);
  return round2(db.settings.openingCash + sum(rows.map(r => r.amountIn - r.amountOut)));
}

/* ---------- ملخص فترة (التقرير اليومي) ---------- */

export interface ProductSummary {
  productId: ID;
  opening: number;
  eggsIn: number;
  eggsSold: number;
  eggsBroken: number;
  eggsAdjusted: number;
  closing: number;
  salesValue: number;
  cogs: number;
}

export interface SupplierSummary {
  supplierId: ID;
  eggs: number;
  /** الأصناف بالقطعة */
  pieces: number;
  purchases: number;
  paid: number;
  balance: number;
}

export function periodSummary(db: DB, from: DateStr, to: DateStr) {
  const inP = (d: DateStr) => inRange(d, from, to);
  const sales = db.sales.filter(s => inP(s.date));
  const purchases = db.purchases.filter(p => inP(p.date));
  const supplierPayments = db.supplierPayments.filter(p => inP(p.date));
  const customerPayments = db.customerPayments.filter(p => inP(p.date));
  const expenses = db.expenses.filter(e => inP(e.date));
  const adjustments = db.adjustments.filter(a => inP(a.date));
  const cashEntries = db.cashEntries.filter(c => inP(c.date));
  const avg = avgCostPerEgg(db);
  const pc = (id: ID) => perCartonOf(db.products, id);
  const openStock = stockByProduct(db, addDays(from, -1));
  const closeStock = stockByProduct(db, to);

  const byProduct: Record<ID, ProductSummary> = {};
  const P = (id: ID) =>
    (byProduct[id] ??= { productId: id, opening: openStock[id] ?? 0, eggsIn: 0, eggsSold: 0, eggsBroken: 0, eggsAdjusted: 0, closing: closeStock[id] ?? 0, salesValue: 0, cogs: 0 });
  for (const p of db.products) P(p.id);

  for (const pu of purchases) for (const l of pu.lines) P(l.productId).eggsIn += lineEggs(l, pc(l.productId));
  for (const s of sales)
    for (const l of s.lines) {
      const e = lineEggs(l, pc(l.productId));
      const row = P(l.productId);
      row.eggsSold += e;
      row.salesValue = round2(row.salesValue + saleLineTotal(l));
      row.cogs = round2(row.cogs + e * (avg[l.productId] ?? 0));
    }
  let brokenCost = 0;
  for (const a of adjustments) {
    if (a.reason === 'broken') {
      P(a.productId).eggsBroken += -a.eggs;
      brokenCost += -a.eggs * (avg[a.productId] ?? 0);
    } else P(a.productId).eggsAdjusted += a.eggs;
  }

  const bySupplier: Record<ID, SupplierSummary> = {};
  const S = (id: ID) => (bySupplier[id] ??= { supplierId: id, eggs: 0, pieces: 0, purchases: 0, paid: 0, balance: supplierBalance(db, id) });
  for (const pu of purchases) {
    const r = S(pu.supplierId);
    const q = qtyTotals(db.products, pu.lines);
    r.eggs += q.eggs;
    r.pieces += q.pieces;
    r.purchases = round2(r.purchases + pu.total);
    r.paid = round2(r.paid + pu.paid);
  }
  for (const p of supplierPayments) {
    const r = S(p.partyId);
    r.paid = round2(r.paid + p.amount);
  }

  const expensesByCategory: Record<string, number> = {};
  for (const e of expenses) expensesByCategory[e.category] = round2((expensesByCategory[e.category] ?? 0) + e.amount);

  const products = Object.values(byProduct);
  // البيض والقطع بيتجمعوا لوحدهم — مينفعش نجمع بيضة على قطعة
  const piece = (id: ID) => isPiece(db.products.find(p => p.id === id));
  const eggRows = products.filter(p => !piece(p.productId));
  const pieceRows = products.filter(p => piece(p.productId));
  const total = (rows: ProductSummary[], k: 'eggsIn' | 'eggsSold' | 'eggsBroken') => rows.reduce((a, p) => a + p[k], 0);
  const salesTotal = sum(sales.map(s => s.total));
  const salesPaid = sum(sales.map(s => s.paid));
  const purchasesTotal = sum(purchases.map(p => p.total));
  const purchasesPaid = sum(purchases.map(p => p.paid));
  const supplierPaymentsTotal = sum(supplierPayments.map(p => p.amount));
  const collections = sum(customerPayments.map(p => p.amount));
  const expensesTotal = sum(expenses.map(e => e.amount));
  const manualIn = sum(cashEntries.filter(c => c.kind === 'in').map(c => c.amount));
  const manualOut = sum(cashEntries.filter(c => c.kind === 'out').map(c => c.amount));
  const cogs = sum(products.map(p => p.cogs));
  const discounts = sum(sales.map(s => s.discount));

  return {
    from,
    to,
    salesCount: sales.length,
    purchasesCount: purchases.length,
    eggsIn: total(eggRows, 'eggsIn'),
    eggsSold: total(eggRows, 'eggsSold'),
    eggsBroken: total(eggRows, 'eggsBroken'),
    piecesIn: total(pieceRows, 'eggsIn'),
    piecesSold: total(pieceRows, 'eggsSold'),
    piecesBroken: total(pieceRows, 'eggsBroken'),
    salesTotal,
    salesPaid,
    salesCredit: round2(salesTotal - salesPaid),
    discounts,
    collections,
    purchasesTotal,
    purchasesPaid,
    supplierPaymentsTotal,
    paidToSuppliers: round2(purchasesPaid + supplierPaymentsTotal),
    expensesTotal,
    expensesByCategory,
    cogs,
    brokenCost: round2(brokenCost),
    grossProfit: round2(salesTotal - cogs),
    netProfit: round2(salesTotal - cogs - expensesTotal - brokenCost),
    manualIn,
    manualOut,
    cashIn: round2(salesPaid + collections + manualIn),
    cashOut: round2(purchasesPaid + supplierPaymentsTotal + expensesTotal + manualOut),
    openingCash: cashBalance(db, addDays(from, -1)),
    closingCash: cashBalance(db, to),
    byProduct: products,
    bySupplier: Object.values(bySupplier),
    sales,
    purchases,
    supplierPayments,
    customerPayments,
    expenses,
    adjustments,
  };
}

export type PeriodSummary = ReturnType<typeof periodSummary>;
