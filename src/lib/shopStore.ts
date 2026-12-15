import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultSettings, emptyDB, normalizeDB, STORAGE_KEY } from './db';
import type { CollectionKey, DB } from './types';

/**
 * مخزن بيانات المحل.
 * - من غير حساب: البيانات في المتصفح بس (زي الأول).
 * - بحساب: نسخة على الجهاز + مزامنة مع Supabase. كل سجل (فاتورة، مورد...) بيترفع لوحده،
 *   والتعديلات اللي لسه ما اترفعتش متسجلة في dirty عشان ماتضيعش لو النت قطع أو الصفحة اتقفلت.
 */

const COLLECTIONS: CollectionKey[] = ['products', 'suppliers', 'customers', 'sales', 'purchases', 'supplierPayments', 'customerPayments', 'expenses', 'adjustments', 'cashEntries', 'priceHistory'];
const META = 'meta';
const TABLE = 'shop_records';
const PULL_PAGE = 1000;
const PUSH_CHUNK = 500;

type Item = { id: string; createdAt?: number };
interface Row {
  collection: string;
  id: string;
  data: unknown;
  rev: number;
}
interface SyncMeta {
  cursor: number;
  dirty: string[];
  /** بيانات الجهاز القديمة اتنقلت للحساب ده، وتتمسح من المكان القديم بعد ما تترفع */
  claimedLegacy?: boolean;
}

export interface ShopState {
  /** loading = أول تحميل، new = حساب جديد وفيه بيانات قديمة على الجهاز */
  phase: 'loading' | 'new' | 'ready';
  db: DB;
  status: 'syncing' | 'ok' | 'error';
  error: string;
  pending: number;
}

const list = (db: DB, c: CollectionKey) => db[c] as Item[];

/** السجلات اللي اتغيرت بين نسختين، بصيغة "collection/id" */
export function changedKeys(prev: DB, next: DB): string[] {
  const out: string[] = [];
  if (prev.settings !== next.settings) out.push(`${META}/settings`);
  if (prev.counters !== next.counters) out.push(`${META}/counters`);
  for (const c of COLLECTIONS) {
    if (prev[c] === next[c]) continue;
    const before = new Map(list(prev, c).map(x => [x.id, x]));
    for (const x of list(next, c)) {
      if (before.get(x.id) !== x) out.push(`${c}/${x.id}`);
      before.delete(x.id);
    }
    for (const id of before.keys()) out.push(`${c}/${id}`);
  }
  return out;
}

/** يطبّق سجلات السيرفر، ويسيب أي سجل متعدّل محلياً ولسه ما اترفعش */
export function applyRows(db: DB, rows: Row[], dirty: Set<string>): DB {
  const next = { ...db } as DB;
  const byCollection = new Map<string, Row[]>();
  for (const r of rows) {
    const isDirty = dirty.has(`${r.collection}/${r.id}`);
    if (r.collection === META) {
      if (r.id === 'settings' && !isDirty && r.data) next.settings = { ...defaultSettings, ...(r.data as DB['settings']) };
      if (r.id === 'counters' && r.data) {
        const c = r.data as DB['counters'];
        // لو فيه فواتير جديدة على الجهازين، كمّل من أعلى رقم
        next.counters = isDirty ? { sale: Math.max(c.sale, next.counters.sale), purchase: Math.max(c.purchase, next.counters.purchase) } : c;
      }
    } else if (!isDirty) {
      byCollection.set(r.collection, [...(byCollection.get(r.collection) ?? []), r]);
    }
  }
  for (const c of COLLECTIONS) {
    const changes = byCollection.get(c);
    if (!changes) continue;
    const items = new Map(list(next, c).map(x => [x.id, x]));
    for (const r of changes) {
      if (r.data) items.set(r.id, r.data as Item);
      else items.delete(r.id);
    }
    (next as unknown as Record<string, Item[]>)[c] = [...items.values()].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  }
  return next;
}

const blankDB = (): DB => ({ ...emptyDB(), products: [] });

/** البيانات اللي كانت على الجهاز قبل الحسابات (لو فيها شغل فعلي) */
export function legacyDB(): DB | null {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (!s) return null;
    const db = normalizeDB(JSON.parse(s));
    const used = COLLECTIONS.some(c => c !== 'products' && list(db, c).length > 0) || db.products.length !== 3 || db.settings.shopName !== defaultSettings.shopName;
    return used ? db : null;
  } catch {
    return null;
  }
}

const readCache = (key: string): DB | null => {
  try {
    const s = localStorage.getItem(key);
    return s ? normalizeDB(JSON.parse(s)) : null;
  } catch {
    return null;
  }
};

export class ShopStore {
  private state: ShopState;
  private listeners = new Set<() => void>();
  private cloud: SupabaseClient | null;
  private userId: string;
  private dbKey: string;
  private metaKey: string;
  private memMeta: SyncMeta = { cursor: 0, dirty: [] };
  /** false لو مساحة المتصفح خلصت: ساعتها نعتمد على الذاكرة والسيرفر */
  private cacheOk = true;
  private stopped = true;
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private interval: ReturnType<typeof setInterval> | undefined;

  constructor(cloud: SupabaseClient | null, userId = '') {
    this.cloud = cloud;
    this.userId = userId;
    this.dbKey = cloud ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
    this.metaKey = `egg-shop-sync:${userId}`;
    const cached = readCache(this.dbKey);
    if (cached && cloud) {
      try {
        this.memMeta = { ...this.memMeta, ...JSON.parse(localStorage.getItem(this.metaKey) ?? '{}') };
      } catch {
        /* نبدأ بتحميل كامل */
      }
    }
    this.state = {
      phase: cached || !cloud ? 'ready' : 'loading',
      db: cached ?? (cloud ? blankDB() : emptyDB()),
      status: cloud ? 'syncing' : 'ok',
      error: '',
      pending: this.memMeta.dirty.length,
    };
  }

  getState = () => this.state;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  private set(patch: Partial<ShopState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  start() {
    this.stopped = false;
    window.addEventListener('storage', this.onStorage);
    if (!this.cloud) {
      this.saveDB(this.state.db);
      return;
    }
    window.addEventListener('online', this.onWake);
    document.addEventListener('visibilitychange', this.onWake);
    this.interval = setInterval(this.onWake, 60_000);
    void this.sync();
  }

  stop() {
    this.stopped = true;
    window.removeEventListener('storage', this.onStorage);
    window.removeEventListener('online', this.onWake);
    document.removeEventListener('visibilitychange', this.onWake);
    clearInterval(this.interval);
    clearTimeout(this.timer);
  }

  /** كل تعديل في البرنامج بيعدي من هنا */
  mutate(fn: (db: DB) => DB) {
    const prev = this.state.db;
    const next = fn(prev);
    if (next === prev) return;
    if (this.cloud) {
      const meta = this.readMeta();
      this.writeMeta({ ...meta, dirty: [...new Set([...meta.dirty, ...changedKeys(prev, next)])] });
    }
    this.saveDB(next);
    this.set({ db: next, pending: this.memMeta.dirty.length });
    if (this.cloud) this.schedule(400);
  }

  /** حساب جديد: ينقل بيانات الجهاز القديمة أو يبدأ من الأول */
  beginNew(useLegacy: boolean) {
    const legacy = useLegacy ? legacyDB() : null;
    this.writeMeta({ ...this.readMeta(), claimedLegacy: !!legacy });
    this.mutate(() => ({ ...(legacy ?? emptyDB()) }));
    this.set({ phase: 'ready' });
  }

  /** يمسح نسخة الحساب من الجهاز عند تسجيل الخروج */
  clearCache() {
    localStorage.removeItem(this.dbKey);
    localStorage.removeItem(this.metaKey);
  }

  sync = (): Promise<void> => {
    if (!this.cloud || this.stopped) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.loop().finally(() => {
      this.running = null;
    });
    return this.running;
  };

  private async loop() {
    do {
      this.again = false;
      if (this.state.status !== 'error') this.set({ status: 'syncing' });
      try {
        await this.push();
        await this.pull();
        if (this.stopped) return;
        this.set({ status: 'ok', error: '', pending: this.readMeta().dirty.length });
      } catch (e) {
        if (this.stopped) return;
        console.error('تعذرت المزامنة', e);
        this.set({ status: 'error', error: syncErrorText(e) });
        this.schedule(15_000);
        return;
      }
    } while (this.again && !this.stopped);
  }

  private async push() {
    const dirty = this.readMeta().dirty;
    for (let i = 0; i < dirty.length; i += PUSH_CHUNK) {
      const keys = dirty.slice(i, i + PUSH_CHUNK);
      const sentDB = this.state.db;
      const sent = new Map(keys.map(k => [k, valueOf(sentDB, k)]));
      const rows = keys.map(k => {
        const cut = k.indexOf('/');
        return { user_id: this.userId, collection: k.slice(0, cut), id: k.slice(cut + 1), data: sent.get(k) ?? null };
      });
      const { error } = await this.cloud!.from(TABLE).upsert(rows, { onConflict: 'user_id,collection,id' }).abortSignal(AbortSignal.timeout(30_000));
      if (error) throw error;
      if (this.stopped) return;
      // لو السجل اتعدّل تاني وهو بيترفع، يفضل في القايمة
      const now = this.state.db;
      const meta = this.readMeta();
      this.writeMeta({ ...meta, dirty: meta.dirty.filter(k => !sent.has(k) || sent.get(k) !== valueOf(now, k)) });
    }
    const meta = this.readMeta();
    if (meta.claimedLegacy && !meta.dirty.length) {
      localStorage.removeItem(STORAGE_KEY);
      this.writeMeta({ ...meta, claimedLegacy: false });
    }
  }

  private async pull() {
    const rows: Row[] = [];
    let cursor = this.readMeta().cursor;
    for (;;) {
      const { data, error } = await this.cloud!
        .from(TABLE)
        .select('collection,id,data,rev')
        .eq('user_id', this.userId)
        .gt('rev', cursor)
        .order('rev')
        .limit(PULL_PAGE)
        .abortSignal(AbortSignal.timeout(30_000));
      if (error) throw error;
      if (this.stopped) return;
      if (!data.length) break;
      rows.push(...(data as Row[]));
      cursor = data[data.length - 1].rev;
    }
    if (rows.length) {
      const next = applyRows(this.state.db, rows, new Set(this.readMeta().dirty));
      this.saveDB(next);
      this.writeMeta({ ...this.readMeta(), cursor });
      this.set({ db: next, phase: 'ready' });
    } else if (this.state.phase === 'loading') {
      if (legacyDB()) this.set({ phase: 'new' });
      else this.beginNew(false);
    }
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), ms);
  }

  private onWake = () => {
    if (document.visibilityState === 'visible') void this.sync();
  };

  // لو المحل مفتوح في أكتر من تاب، خلّي التابات متزامنة
  private onStorage = (e: StorageEvent) => {
    if (e.key !== this.dbKey || !e.newValue) return;
    const db = readCache(this.dbKey);
    if (db) this.set({ db, phase: 'ready' });
  };

  private saveDB(db: DB) {
    if (!this.cacheOk) return;
    try {
      localStorage.setItem(this.dbKey, JSON.stringify(db));
    } catch (e) {
      console.error('تعذر حفظ البيانات على الجهاز', e);
      if (!this.cloud) return;
      // نسخة قديمة على الجهاز أخطر من مفيش نسخة: المرة الجاية يتحمّل كله من السيرفر
      this.cacheOk = false;
      this.clearCache();
    }
  }

  private readMeta(): SyncMeta {
    if (this.cacheOk) {
      try {
        const s = localStorage.getItem(this.metaKey);
        if (s) this.memMeta = { cursor: 0, dirty: [], ...JSON.parse(s) };
      } catch {
        /* نكمّل بالنسخة اللي في الذاكرة */
      }
    }
    return this.memMeta;
  }

  private writeMeta(meta: SyncMeta) {
    this.memMeta = meta;
    if (!this.cacheOk) return;
    try {
      localStorage.setItem(this.metaKey, JSON.stringify(meta));
    } catch {
      this.cacheOk = false;
      this.clearCache();
    }
  }
}

function valueOf(db: DB, key: string): unknown {
  const cut = key.indexOf('/');
  const c = key.slice(0, cut);
  const id = key.slice(cut + 1);
  if (c === META) return id === 'settings' ? db.settings : db.counters;
  return list(db, c as CollectionKey).find(x => x.id === id);
}

function syncErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === 'PGRST205' || code === '42P01') return 'قاعدة البيانات لسه متجهزتش — شغّل ملف supabase/schema.sql في Supabase';
  if (!navigator.onLine) return 'مفيش نت';
  return 'مش قادر أوصل للسيرفر';
}
