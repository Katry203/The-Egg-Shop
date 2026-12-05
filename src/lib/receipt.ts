import type { DB, Sale } from './types';
import { fmtDate, fmtNum, saleLineTotal } from './utils';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** يطبع فاتورة بيع صغيرة (مقاس طابعة الكاشير 80 مم، وتنفع على A4 برضه) */
export function printSaleReceipt(db: DB, sale: Sale) {
  const customer = sale.customerId ? db.customers.find(c => c.id === sale.customerId)?.name ?? '' : 'عميل نقدي';
  const rows = sale.lines
    .map(l => {
      const name = esc(db.products.find(p => p.id === l.productId)?.name ?? '—');
      const qty = [l.cartons ? `${l.cartons} كرتونة × ${fmtNum(l.cartonPrice)}` : '', l.eggs ? `${l.eggs} بيضة × ${fmtNum(l.eggPrice)}` : ''].filter(Boolean).join('<br>');
      return `<tr><td>${name}<div class="q">${qty}</div></td><td class="n">${fmtNum(saleLineTotal(l))}</td></tr>`;
    })
    .join('');
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${sale.no}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: Tahoma, 'Segoe UI', sans-serif; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; }
  h1 { font-size: 17px; text-align: center; margin: 4px 0; }
  .c { text-align: center; } .m { color: #444; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  td { padding: 4px 0; border-bottom: 1px dashed #999; vertical-align: top; }
  .n { text-align: left; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .q { color: #444; font-size: 11px; }
  .t td { border: 0; padding: 2px 0; } .big td { font-size: 15px; font-weight: bold; border-top: 2px solid #000; padding-top: 6px; }
  hr { border: 0; border-top: 1px dashed #999; }
</style></head><body>
  <h1>🥚 ${esc(db.settings.shopName)}</h1>
  <div class="c m">فاتورة رقم ${sale.no} — ${fmtDate(sale.date)}</div>
  <div class="c m">${esc(customer)}</div>
  <table>${rows}</table>
  <table class="t">
    ${sale.discount ? `<tr><td>خصم</td><td class="n">${fmtNum(sale.discount)}</td></tr>` : ''}
    <tr class="big"><td>الإجمالي</td><td class="n">${fmtNum(sale.total)} ج.م</td></tr>
    <tr><td>المدفوع</td><td class="n">${fmtNum(sale.paid)}</td></tr>
    ${sale.total > sale.paid ? `<tr><td>الباقي</td><td class="n">${fmtNum(sale.total - sale.paid)}</td></tr>` : ''}
  </table>
  ${sale.notes ? `<div class="m">${esc(sale.notes)}</div>` : ''}
  <hr><div class="c m">شكراً لتعاملكم معنا</div>
  <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 300); };</script>
</body></html>`;
  const w = window.open('', '_blank', 'width=420,height=640');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  return true;
}
