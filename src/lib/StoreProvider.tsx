import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import FullScreen from '../components/FullScreen';
import { AskStockPassword } from '../components/StockLock';
import { AccountContext, type Account } from './account';
import { StoreContext, type Store } from './db';
import { legacyDB, ShopStore } from './shopStore';
import { authErrorText, supabase } from './supabase';
import { useToast } from './toast';
import type { CollectionKey, DB } from './types';
import { uid } from './utils';

export default function StoreProvider({ user, children }: { user?: { id: string; email: string }; children: ReactNode }) {
  const [shop] = useState(() => new ShopStore(user ? supabase : null, user?.id));
  const { db, phase, status, error, pending } = useSyncExternalStore(shop.subscribe, shop.getState);
  const toast = useToast();
  /** عملية مستنية الرقم السري */
  const [asking, setAsking] = useState<{ title: string; okLabel: string; action: () => void } | null>(null);

  useEffect(() => {
    shop.start();
    return () => shop.stop();
  }, [shop]);

  const store = useMemo<Store>(() => {
    const add: Store['add'] = (key, item) => {
      const full = { id: uid(), createdAt: Date.now(), ...item } as DB[typeof key][number];
      shop.mutate(prev => ({ ...prev, [key]: [...(prev[key] as unknown[]), full] }));
      return full;
    };
    const update: Store['update'] = (key, id, patch) => {
      shop.mutate(prev => ({
        ...prev,
        [key]: (prev[key] as { id: string }[]).map(x => (x.id === id ? { ...x, ...patch } : x)),
      }));
    };
    const guard: Store['guard'] = (title, okLabel, action) => setAsking({ title, okLabel, action });
    const removeNow = (key: CollectionKey, id: string, label: string) => {
      // البيانات ممكن تكون اتحدّثت من جهاز تاني والشاشة مستنية الرقم السري
      const list = shop.getState().db[key] as { id: string }[];
      const index = list.findIndex(x => x.id === id);
      const item = list[index];
      shop.mutate(prev => ({ ...prev, [key]: (prev[key] as { id: string }[]).filter(x => x.id !== id) }));
      if (item)
        toast(`اتحذف: ${label}`, {
          tone: 'info',
          action: {
            label: 'تراجع',
            onClick: () =>
              shop.mutate(prev => {
                const cur = prev[key] as { id: string }[];
                if (cur.some(x => x.id === id)) return prev;
                const next = [...cur];
                next.splice(Math.min(index, next.length), 0, item);
                return { ...prev, [key]: next };
              }),
          },
        });
    };
    const remove: Store['remove'] = (key, id, label, after) =>
      guard(`🔒 حذف: ${label}`, 'حذف', () => {
        removeNow(key, id, label);
        after?.();
      });
    const nextNo: Store['nextNo'] = kind => {
      const n = db.counters[kind] + 1;
      shop.mutate(prev => ({ ...prev, counters: { ...prev.counters, [kind]: Math.max(prev.counters[kind], n) } }));
      return n;
    };
    return {
      db,
      add,
      update,
      remove,
      guard,
      nextNo,
      setSettings: patch => shop.mutate(prev => ({ ...prev, settings: { ...prev.settings, ...patch } })),
      replaceDB: (next, label) => {
        const before = shop.getState().db;
        // مسح البيانات أو استرجاع نسخة مايشيلش باسورد الجرد
        shop.mutate(prev => ({ ...next, settings: { ...next.settings, stockLock: prev.settings.stockLock } }));
        if (label) toast(label, { action: { label: 'تراجع', onClick: () => shop.mutate(() => before) }, duration: 8000 });
      },
    };
  }, [db, shop, toast]);

  const account = useMemo<Account | null>(() => {
    if (!user) return null;
    const signOut = async () => {
      await shop.sync();
      const left = shop.getState().pending;
      if (left && !confirm(`فيه ${left} تعديل لسه ما اترفعش على حسابك (غالباً النت فاصل).\nلو خرجت هيفضلوا على الجهاز ده، وهيترفعوا لما تدخل بنفس الحساب تاني من هنا.\n\nتخرج برضه؟`)) return;
      shop.stop();
      const { error: e } = await supabase!.auth.signOut({ scope: 'local' });
      if (e) {
        shop.start();
        toast(authErrorText(e), { tone: 'error' });
        return;
      }
      // الجهاز ممكن يستخدمه حد تاني: ماتسيبش بيانات الحساب عليه
      if (!left) shop.clearCache();
    };
    return { email: user.email, status, pending, signOut: () => void signOut() };
  }, [user, shop, status, pending, toast]);

  if (phase === 'loading')
    return (
      <FullScreen>
        {status === 'error' ? (
          <div className="space-y-3 text-center">
            <p className="font-bold text-rose-600">مش قادر أحمّل بياناتك</p>
            <p className="text-sm text-stone-500">{error}</p>
            <div className="flex justify-center gap-2">
              <button className="btn-primary" onClick={() => void shop.sync()}>
                جرّب تاني
              </button>
              <button className="btn-secondary" onClick={account?.signOut}>
                خروج
              </button>
            </div>
          </div>
        ) : (
          <p className="text-center text-stone-500">بيحمّل بياناتك...</p>
        )}
      </FullScreen>
    );

  if (phase === 'new') return <MoveOldData email={user?.email ?? ''} onChoose={shop.beginNew.bind(shop)} />;

  return (
    <AccountContext.Provider value={account}>
      <StoreContext.Provider value={store}>
        {account && status === 'error' && (
          <div role="status" className="no-print fixed inset-x-0 top-0 z-[55] bg-rose-600 px-4 py-1 text-center text-xs font-semibold text-white">
            {error} — شغلك محفوظ على الجهاز ده وهيترفع لوحده {pending > 0 && `(${pending} تعديل مستني)`}
          </div>
        )}
        {children}
        {asking && (
          <AskStockPassword
            lock={db.settings.stockLock}
            title={asking.title}
            okLabel={asking.okLabel}
            onClose={() => setAsking(null)}
            onOk={() => {
              setAsking(null);
              asking.action();
            }}
          />
        )}
      </StoreContext.Provider>
    </AccountContext.Provider>
  );
}

/** حساب جديد على جهاز عليه شغل قديم من قبل ما يبقى فيه حسابات */
function MoveOldData({ email, onChoose }: { email: string; onChoose: (useLegacy: boolean) => void }) {
  const [old] = useState(legacyDB);
  return (
    <FullScreen>
      <h1 className="mb-2 text-lg font-extrabold">لقينا بيانات قديمة على الجهاز ده</h1>
      <p className="mb-3 text-sm text-stone-600">
        محل «{old?.settings.shopName}»: {old?.sales.length ?? 0} فاتورة بيع، {old?.purchases.length ?? 0} فاتورة شراء. لو دي بياناتك انقلها لحسابك <b dir="ltr">{email}</b>.
      </p>
      <div className="space-y-2">
        <button className="btn-primary w-full" onClick={() => onChoose(true)}>
          دي بياناتي — انقلها لحسابي
        </button>
        <button className="btn-secondary w-full" onClick={() => onChoose(false)}>
          لأ، ابدأ من الأول
        </button>
      </div>
      <p className="mt-3 text-xs text-stone-500">لو نقلتها هتبقى في حسابك بس، وهتتشال من الجهاز بعد ما تترفع.</p>
    </FullScreen>
  );
}
