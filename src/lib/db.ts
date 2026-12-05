import { createContext, useContext } from 'react';
import type { CollectionKey, DB, Settings } from './types';
import { uid } from './utils';

export const STORAGE_KEY = 'egg-shop-erp:v1';

export const defaultSettings: Settings = {
  shopName: 'محل البيض',
  openingCash: 0,
  lowStockCartons: 5,
  expenseCategories: ['إيجار', 'كهرباء', 'مواصلات / نقل', 'أجور عمال', 'كراتين وأكياس', 'أخرى'],
};

export const emptyDB = (): DB => {
  const now = Date.now();
  return {
    version: 1,
    settings: { ...defaultSettings },
    products: [
      { id: uid(), name: 'بيض أبيض', perCarton: 30, cartonPrice: 150, eggPrice: 5.5, active: true, createdAt: now },
      { id: uid(), name: 'بيض أحمر', perCarton: 30, cartonPrice: 160, eggPrice: 6, active: true, createdAt: now + 1 },
      { id: uid(), name: 'بيض بلدي', perCarton: 30, cartonPrice: 190, eggPrice: 7, active: true, createdAt: now + 2 },
    ],
    suppliers: [],
    customers: [],
    sales: [],
    purchases: [],
    supplierPayments: [],
    customerPayments: [],
    expenses: [],
    adjustments: [],
    cashEntries: [],
    priceHistory: [],
    counters: { sale: 0, purchase: 0 },
  };
};

/** يكمّل أي حقول ناقصة في نسخة قديمة أو ملف مستورد */
export const normalizeDB = (raw: unknown): DB => {
  const base = emptyDB();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<DB>;
  return {
    ...base,
    ...r,
    version: 1,
    settings: { ...base.settings, ...(r.settings ?? {}) },
    counters: { ...base.counters, ...(r.counters ?? {}) },
    products: Array.isArray(r.products) ? r.products : base.products,
  } as DB;
};

export const loadDB = (): DB => {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    return s ? normalizeDB(JSON.parse(s)) : emptyDB();
  } catch {
    return emptyDB();
  }
};

type Item<K extends CollectionKey> = DB[K][number];
type NewItem<K extends CollectionKey> = Omit<Item<K>, 'id' | 'createdAt'> & Partial<Pick<Item<K>, 'id' | 'createdAt'>>;

export interface Store {
  db: DB;
  add<K extends CollectionKey>(key: K, item: NewItem<K>): Item<K>;
  update<K extends CollectionKey>(key: K, id: string, patch: Partial<Item<K>>): void;
  /** لو اتبعت label هيظهر إشعار فيه زرار تراجع */
  remove<K extends CollectionKey>(key: K, id: string, label?: string): void;
  /** يحجز رقم الفاتورة التالي */
  nextNo(kind: 'sale' | 'purchase'): number;
  setSettings(patch: Partial<Settings>): void;
  replaceDB(db: DB, label?: string): void;
}

export const StoreContext = createContext<Store | null>(null);

export const useStore = (): Store => {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore must be used inside <StoreProvider>');
  return s;
};

export const useDB = () => useStore().db;
