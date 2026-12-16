export type ID = string;
/** تاريخ بصيغة YYYY-MM-DD */
export type DateStr = string;

/** egg = بيض بيتباع بالكرتونة وبالبيضة، piece = صنف تاني بيتباع بالقطعة (وبالكرتونة لو perCarton أكبر من 1) */
export type ProductUnit = 'egg' | 'piece';

export interface Product {
  id: ID;
  name: string;
  /** نوع الصنف (لو مش متحدد يبقى بيض — عشان البيانات القديمة) */
  unit?: ProductUnit;
  /** عدد البيض أو القطع في الكرتونة — 1 للصنف اللي ملوش كرتونة */
  perCarton: number;
  /** سعر بيع الكرتونة — للصنف اللي ملوش كرتونة = سعر القطعة */
  cartonPrice: number;
  /** سعر بيع البيضة الواحدة — للأصناف بالقطعة = سعر القطعة */
  eggPrice: number;
  /** للأصناف بالقطعة: نبهني لما المخزون يقل عن العدد ده */
  minStock?: number;
  active: boolean;
  createdAt: number;
}

/** مورد أو عميل */
export interface Party {
  id: ID;
  name: string;
  phone?: string;
  notes?: string;
  /** رصيد أول المدة: للمورد = فلوس ليه عندي، للعميل = فلوس ليا عنده */
  openingBalance: number;
  createdAt: number;
}

export interface SaleLine {
  productId: ID;
  cartons: number;
  eggs: number;
  cartonPrice: number;
  eggPrice: number;
  /** عدد القطع في الكرتونة وقت الفاتورة (لو مش موجود: عدد الصنف الحالي) */
  perCarton?: number;
}

export interface Sale {
  id: ID;
  no: number;
  date: DateStr;
  customerId?: ID;
  lines: SaleLine[];
  discount: number;
  total: number;
  paid: number;
  notes?: string;
  createdAt: number;
}

export interface PurchaseLine {
  productId: ID;
  cartons: number;
  eggs: number;
  /** سعر شراء الكرتونة */
  cartonCost: number;
  /** سعر شراء القطعة لو السعر مكتوب بالقطعة (ساعتها cartonCost = السعر ده × عدد الكرتونة) */
  pieceCost?: number;
  /** عدد القطع في الكرتونة وقت الفاتورة (لو مش موجود: عدد الصنف الحالي) */
  perCarton?: number;
}

export interface Purchase {
  id: ID;
  no: number;
  date: DateStr;
  supplierId: ID;
  lines: PurchaseLine[];
  total: number;
  paid: number;
  notes?: string;
  createdAt: number;
}

export interface Payment {
  id: ID;
  date: DateStr;
  partyId: ID;
  amount: number;
  notes?: string;
  createdAt: number;
}

export interface Expense {
  id: ID;
  date: DateStr;
  category: string;
  amount: number;
  notes?: string;
  createdAt: number;
}

export type AdjustmentReason = 'broken' | 'stocktake' | 'opening' | 'other';

export interface Adjustment {
  id: ID;
  date: DateStr;
  productId: ID;
  /** فرق عدد البيض (سالب = نقص) */
  eggs: number;
  reason: AdjustmentReason;
  notes?: string;
  createdAt: number;
}

export interface CashEntry {
  id: ID;
  date: DateStr;
  kind: 'in' | 'out';
  amount: number;
  notes?: string;
  createdAt: number;
}

export interface PriceChange {
  id: ID;
  date: DateStr;
  productId: ID;
  oldCartonPrice: number;
  oldEggPrice: number;
  cartonPrice: number;
  eggPrice: number;
  createdAt: number;
}

/** باسورد الجرد متشفّر */
export interface StockLock {
  salt: string;
  hash: string;
}

export interface Settings {
  shopName: string;
  openingCash: number;
  /** تنبيه لما المخزون يقل عن عدد الكراتين ده */
  lowStockCartons: number;
  expenseCategories: string[];
  /** آخر مرة اتاخدت نسخة احتياطية */
  lastBackupAt?: number;
  /** باسورد تعديل الجرد (لو مش موجود: لسه الباسورد الأولاني) */
  stockLock?: StockLock;
}

export interface DB {
  version: 1;
  settings: Settings;
  products: Product[];
  suppliers: Party[];
  customers: Party[];
  sales: Sale[];
  purchases: Purchase[];
  supplierPayments: Payment[];
  customerPayments: Payment[];
  expenses: Expense[];
  adjustments: Adjustment[];
  cashEntries: CashEntry[];
  priceHistory: PriceChange[];
  counters: { sale: number; purchase: number };
}

export type CollectionKey = Exclude<keyof DB, 'version' | 'settings' | 'counters'>;
