import type { DateStr, Product, PurchaseLine, SaleLine } from './types';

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
export const fmtEggs = (eggs: number, perCarton = 30): string => {
  if (eggs === 0) return '0';
  const sign = eggs < 0 ? '-' : '';
  const abs = Math.abs(eggs);
  const c = Math.floor(abs / perCarton);
  const e = abs % perCarton;
  const parts: string[] = [];
  if (c) parts.push(`${fmtNum(c)} كرتونة`);
  if (e) parts.push(`${e} بيضة`);
  return sign + parts.join(' و ');
};

export const splitEggs = (eggs: number, perCarton = 30) => ({
  cartons: Math.floor(Math.abs(eggs) / perCarton) * Math.sign(eggs || 1),
  eggs: (Math.abs(eggs) % perCarton) * Math.sign(eggs || 1),
});

export const lineEggs = (l: { cartons: number; eggs: number }, perCarton = 30) =>
  num(l.cartons) * perCarton + num(l.eggs);

export const saleLineTotal = (l: SaleLine) => round2(num(l.cartons) * num(l.cartonPrice) + num(l.eggs) * num(l.eggPrice));

export const purchaseLineTotal = (l: PurchaseLine, perCarton = 30) =>
  round2((num(l.cartons) + num(l.eggs) / perCarton) * num(l.cartonCost));

export const perCartonOf = (products: Product[], id: string) => products.find(p => p.id === id)?.perCarton ?? 30;
