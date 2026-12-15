import { partyStatement, type PeriodSummary } from './selectors';
import type { DB, Party, Purchase, Sale } from './types';
import { fmtDate, fmtMoney, fmtQty, fmtTotals, hasCartons, lineEggs, saleLineParts, saleLineTotal } from './utils';

/** رابط واتساب؛ لو فيه رقم مصري بيتحول لصيغة دولية */
export function whatsappLink(text: string, phone?: string): string {
  let p = (phone ?? '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, '');
  if (p.startsWith('00')) p = p.slice(2);
  else if (p.startsWith('0')) p = '2' + p; // 01xxxxxxxxx → 201xxxxxxxxx
  else if (/^1[0125]\d{8}$/.test(p)) p = '20' + p; // رقم مصري متسجل من غير الصفر
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export const openWhatsApp = (text: string, phone?: string) => window.open(whatsappLink(text, phone), '_blank', 'noopener');

const productName = (db: DB, id: string) => db.products.find(p => p.id === id)?.name ?? '—';

export function saleText(db: DB, sale: Sale): string {
  const lines = sale.lines.map(l => {
    const parts = saleLineParts(l, db.products.find(p => p.id === l.productId));
    return `• ${productName(db, l.productId)}: ${parts.join(' + ')} = ${fmtMoney(saleLineTotal(l))}`;
  });
  const out = [`*${db.settings.shopName}*`, `فاتورة رقم ${sale.no} — ${fmtDate(sale.date)}`, '', ...lines, ''];
  if (sale.discount) out.push(`خصم: ${fmtMoney(sale.discount)}`);
  out.push(`*الإجمالي: ${fmtMoney(sale.total)}*`, `المدفوع: ${fmtMoney(sale.paid)}`);
  if (sale.total > sale.paid) out.push(`الباقي: ${fmtMoney(sale.total - sale.paid)}`);
  out.push('', 'شكراً لتعاملكم معنا 🥚');
  return out.join('\n');
}

export function purchaseText(db: DB, p: Purchase): string {
  const lines = p.lines.map(l => {
    const prod = db.products.find(x => x.id === l.productId);
    return `• ${productName(db, l.productId)}: ${fmtQty(lineEggs(l, prod?.perCarton ?? 30), prod)} × ${l.cartonCost} ${hasCartons(prod) ? 'للكرتونة' : 'للقطعة'}`;
  });
  return [`*${db.settings.shopName}*`, `استلام رقم ${p.no} — ${fmtDate(p.date)}`, '', ...lines, '', `الإجمالي: ${fmtMoney(p.total)}`, `المدفوع: ${fmtMoney(p.paid)}`].join('\n');
}

export function statementText(db: DB, kind: 'supplier' | 'customer', party: Party): string {
  const rows = partyStatement(db, kind, party.id);
  const bal = rows.at(-1)?.balance ?? 0;
  const last = rows.slice(-8).map(r => `${r.date ? fmtDate(r.date) : '—'}  ${r.desc}  ${r.debit ? '+' + fmtMoney(r.debit) : '-' + fmtMoney(r.credit)}`);
  const balLine =
    bal === 0 ? 'الحساب خالص ✓' : kind === 'supplier' ? (bal > 0 ? `المستحق ليكم: ${fmtMoney(bal)}` : `رصيد مقدّم: ${fmtMoney(-bal)}`) : bal > 0 ? `المستحق علي حضرتك: ${fmtMoney(bal)}` : `رصيد ليك: ${fmtMoney(-bal)}`;
  return [`*${db.settings.shopName}*`, `كشف حساب: ${party.name}`, '', 'آخر الحركات:', ...last, '', `*${balLine}*`].join('\n');
}

export function reportText(db: DB, r: PeriodSummary): string {
  const period = r.from === r.to ? fmtDate(r.from) : `${fmtDate(r.from)} → ${fmtDate(r.to)}`;
  return [
    `*${db.settings.shopName} — تقرير ${period}*`,
    '',
    `🚚 استلام: ${fmtTotals({ eggs: r.eggsIn, pieces: r.piecesIn })}`,
    `🛒 بيع: ${fmtTotals({ eggs: r.eggsSold, pieces: r.piecesSold })}`,
    `💥 كسر / تالف: ${[r.eggsBroken ? `${r.eggsBroken} بيضة` : '', r.piecesBroken ? `${r.piecesBroken} قطعة` : ''].filter(Boolean).join(' + ') || '0'}`,
    '',
    `💵 المبيعات: ${fmtMoney(r.salesTotal)}`,
    `🚚 دفعت للموردين: ${fmtMoney(r.paidToSuppliers)}`,
    `🧾 المصروفات: ${fmtMoney(r.expensesTotal)}`,
    `📈 صافي الربح: ${fmtMoney(r.netProfit)}`,
    `💰 الخزنة آخر الفترة: ${fmtMoney(r.closingCash)}`,
  ].join('\n');
}

/** تنزيل جدول كملف CSV يفتح في Excel بالعربي */
export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
