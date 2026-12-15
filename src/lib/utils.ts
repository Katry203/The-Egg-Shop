import type { DateStr, Product, PurchaseLine, SaleLine, Settings } from './types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
  return Number.isFinite(n) ? n : 0;
};

/* ---------- التواريخ ---------- */

export const toDateStr = (d: Date): DateStr => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const today = (): DateStr => toDateStr(new Date());

export const addDays = (date: DateStr, days: number): DateStr => {
  const [y, m, d] = date.split('-').map(Number);
  return toDateStr(new Date(y, m - 1, d + days));
};

export const startOfMonth = (date: DateStr): DateStr => date.slice(0, 8) + '01';

/** بداية الأسبوع (السبت) */
export const startOfWeek = (date: DateStr): DateStr => {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = (dt.getDay() + 1) % 7; // السبت = 0
  return addDays(date, -diff);
};

export const inRange = (date: DateStr, from: DateStr, to: DateStr) => date >= from && date <= to;

const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const dayName = (date: DateStr) => {
  const [y, m, d] = date.split('-').map(Number);
  return dayNames[new Date(y, m - 1, d).getDay()];
};

export const fmtDate = (date: DateStr) => {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
};

/* ---------- الفلوس والكميات ---------- */

const moneyFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 });

export const fmtNum = (n: number) => moneyFmt.format(round2(n));

export const fmtMoney = (n: number) => `${fmtNum(n)} ج.م`;

/** يحوّل عدد بيض لنص زي "5 كرتونة و 12 بيضة" */
export const fmtEggs = (eggs: number, perCarton = 30, unit = 'بيضة'): string => {
  if (eggs === 0) return '0';
  const sign = eggs < 0 ? '-' : '';
  const abs = Math.abs(eggs);
  const c = Math.floor(abs / perCarton);
  const e = abs % perCarton;
  const parts: string[] = [];
  if (c) parts.push(`${fmtNum(c)} كرتونة`);
  if (e) parts.push(`${fmtNum(e)} ${unit}`);
  return sign + parts.join(' و ');
};

export const splitEggs = (eggs: number, perCarton = 30) => ({
  cartons: Math.floor(Math.abs(eggs) / perCarton) * Math.sign(eggs || 1),
  eggs: (Math.abs(eggs) % perCarton) * Math.sign(eggs || 1),
});

/** كمية السطر بالبيضة أو بالقطعة — عدد الكرتونة المحفوظ في الفاتورة ليه الأولوية */
export const lineEggs = (l: { cartons: number; eggs: number; perCarton?: number }, perCarton = 30) =>
  num(l.cartons) * (l.perCarton ?? perCarton) + num(l.eggs);

export const saleLineTotal = (l: SaleLine) => round2(num(l.cartons) * num(l.cartonPrice) + num(l.eggs) * num(l.eggPrice));

export const purchaseLineTotal = (l: PurchaseLine, perCarton = 30) =>
  round2((num(l.cartons) + num(l.eggs) / (l.perCarton ?? perCarton)) * num(l.cartonCost));

export const perCartonOf = (products: Product[], id: string) => products.find(p => p.id === id)?.perCarton ?? 30;

/* ---------- الأصناف بالقطعة ---------- */

/** الصنف ده بيتباع بالقطعة (مش بيض)؟ */
export const isPiece = (p?: Pick<Product, 'unit'>) => p?.unit === 'piece';

/** الصنف ليه كرتونة؟ (كل البيض، وأي صنف متحدد ليه عدد في الكرتونة) */
export const hasCartons = (p?: Pick<Product, 'unit' | 'perCarton'>) => !isPiece(p) || (p?.perCarton ?? 1) > 1;

export const productIcon = (p?: Pick<Product, 'unit'>) => (isPiece(p) ? '📦' : '🥚');

export const fmtPieces = (n: number) => (n === 0 ? '0' : `${fmtNum(n)} قطعة`);

/** الكمية بوحدة الصنف: "5 كرتونة و 3 بيضة" أو "2 كرتونة و 10 قطعة" أو "12 قطعة" */
export const fmtQty = (qty: number, p?: Product) => 
  !hasCartons(p) ? fmtPieces(qty) : fmtEggs(qty, p?.perCarton ?? 30, isPiece(p) ? 'قطعة' : 'بيضة');

/** يجمع كميات سطور فيها أصناف مختلفة: البيض لوحده والقطع لوحدها */
export function qtyTotals(products: Product[], lines: { productId: string; cartons: number; eggs: number; perCarton?: number }[]) {
  let eggs = 0;
  let pieces = 0;
  for (const l of lines) {
    const p = products.find(x => x.id === l.productId);
    const q = lineEggs(l, p?.perCarton ?? 30);
    if (isPiece(p)) pieces += q;
    else eggs += q;
  }
  return { eggs, pieces };
}

/** "10 كرتونة + 4 قطعة" */
export const fmtTotals = ({ eggs, pieces }: { eggs: number; pieces: number }) =>
  [eggs ? fmtEggs(eggs) : '', pieces ? fmtPieces(pieces) : ''].filter(Boolean).join(' + ') || '0';

/** وصف كمية سطر البيع: ["2 كرتونة × 150", "5 بيضة × 5.5"] أو ["3 قطعة × 10"] */
export function saleLineParts(l: SaleLine, p?: Product, fmt: (n: number) => string = String): string[] {
  if (isPiece(p))
    return [l.cartons ? `${l.cartons} كرتونة (${l.perCarton ?? p?.perCarton} قطعة) × ${fmt(l.cartonPrice)}` : '', l.eggs ? `${l.eggs} قطعة × ${fmt(l.eggPrice)}` : ''].filter(Boolean);
  return [l.cartons ? `${l.cartons} كرتونة × ${fmt(l.cartonPrice)}` : '', l.eggs ? `${l.eggs} بيضة × ${fmt(l.eggPrice)}` : ''].filter(Boolean);
}

/** الحد اللي لو المخزون قل عنه يبقى "قرب يخلص" (بالبيض أو بالقطع) */
export const lowStockLimit = (p: Product, s: Settings) => (isPiece(p) ? p.minStock ?? 5 : s.lowStockCartons * p.perCarton);
