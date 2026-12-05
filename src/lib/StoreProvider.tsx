import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadDB, STORAGE_KEY, StoreContext, type Store } from './db';
import { useToast } from './toast';
import type { CollectionKey, DB } from './types';
import { uid } from './utils';

export default function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDB] = useState<DB>(loadDB);
  const toast = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      console.error('تعذر حفظ البيانات', e);
    }
  }, [db]);

  // لو المحل مفتوح في أكتر من تاب، خلّي التابات متزامنة
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setDB(loadDB());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const store = useMemo<Store>(() => {
    const add: Store['add'] = (key, item) => {
      const full = { id: uid(), createdAt: Date.now(), ...item } as DB[typeof key][number];
      setDB(prev => ({ ...prev, [key]: [...(prev[key] as unknown[]), full] }));
      return full;
    };
    const update: Store['update'] = (key, id, patch) => {
      setDB(prev => ({
        ...prev,
        [key]: (prev[key] as { id: string }[]).map(x => (x.id === id ? { ...x, ...patch } : x)),
      }));
    };
    const remove = (key: CollectionKey, id: string, label?: string) => {
      const list = db[key] as { id: string }[];
      const index = list.findIndex(x => x.id === id);
      const item = list[index];
      setDB(prev => ({ ...prev, [key]: (prev[key] as { id: string }[]).filter(x => x.id !== id) }));
      if (label && item)
        toast(`اتحذف: ${label}`, {
          tone: 'info',
          action: {
            label: 'تراجع',
            onClick: () =>
              setDB(prev => {
                const cur = prev[key] as { id: string }[];
                if (cur.some(x => x.id === id)) return prev;
                const next = [...cur];
                next.splice(Math.min(index, next.length), 0, item);
                return { ...prev, [key]: next };
              }),
          },
        });
    };
    const nextNo: Store['nextNo'] = kind => {
      const n = db.counters[kind] + 1;
      setDB(prev => ({ ...prev, counters: { ...prev.counters, [kind]: Math.max(prev.counters[kind], n) } }));
      return n;
    };
    return {
      db,
      add,
      update,
      remove,
      nextNo,
      setSettings: patch => setDB(prev => ({ ...prev, settings: { ...prev.settings, ...patch } })),
      replaceDB: (next, label) => {
        const before = db;
        setDB(next);
        if (label) toast(label, { action: { label: 'تراجع', onClick: () => setDB(before) }, duration: 8000 });
      },
    };
  }, [db, toast]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
