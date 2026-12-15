import { NavLink } from 'react-router-dom';
import { useAccount } from '../lib/account';
import { useDB } from '../lib/db';

const groups = [
  {
    title: '',
    items: [{ name: 'الرئيسية', path: '/', icon: '🏠' }],
  },
  {
    title: 'الشغل اليومي',
    items: [
      { name: 'المبيعات', path: '/sales', icon: '🛒' },
      { name: 'المشتريات (استلام)', path: '/purchases', icon: '🚚' },
      { name: 'المصروفات', path: '/expenses', icon: '🧾' },
      { name: 'الخزنة', path: '/cashbox', icon: '💰' },
    ],
  },
  {
    title: 'الحسابات',
    items: [
      { name: 'الموردين', path: '/suppliers', icon: '🏭' },
      { name: 'العملاء', path: '/customers', icon: '👥' },
      { name: 'الآجل والتحصيل', path: '/credit', icon: '📝' },
    ],
  },
  {
    title: 'البضاعة',
    items: [
      { name: 'المخزون', path: '/inventory', icon: '📦' },
      { name: 'الجرد', path: '/stocktaking', icon: '📋' },
      { name: 'الأصناف والأسعار', path: '/products', icon: '🥚' },
    ],
  },
  {
    title: '',
    items: [
      { name: 'التقارير', path: '/reports', icon: '📊' },
      { name: 'الإعدادات', path: '/settings', icon: '⚙️' },
    ],
  },
];

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const db = useDB();
  const account = useAccount();
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}
      <aside
        className={`no-print fixed inset-y-0 start-0 z-40 w-60 shrink-0 flex-col border-e border-stone-200 bg-surface shadow-xl lg:static lg:flex lg:shadow-none ${open ? 'flex' : 'hidden'}`}
      >
        <div className="flex items-center gap-2 border-b border-stone-100 px-4 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-2xl">🥚</span>
          <div className="min-w-0">
            <div className="truncate font-extrabold text-stone-900">{db.settings.shopName}</div>
            <div className="text-xs text-stone-500">إدارة المحل</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {groups.map((g, i) => (
            <div key={i} className="mb-2">
              {g.title && <div className="px-3 pb-1 pt-2 text-[11px] font-bold text-stone-400">{g.title}</div>}
              {g.items.map(item => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      isActive ? 'bg-brand-100 text-brand-900' : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                    }`
                  }
                >
                  <span className="w-5 text-center">{item.icon}</span>
                  {item.name}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {account && (
          <div className="flex items-center justify-between gap-2 border-t border-stone-100 px-4 py-3">
            <div className="min-w-0 text-xs">
              <div dir="ltr" className="truncate text-end font-semibold text-stone-700" title={account.email}>
                {account.email}
              </div>
              <div className={account.status === 'error' ? 'text-rose-600' : 'text-stone-500'}>
                {account.status === 'error' ? 'مستني النت' : account.pending || account.status === 'syncing' ? 'بيحفظ...' : 'محفوظ على حسابك ✓'}
              </div>
            </div>
            <button className="btn-secondary btn-sm shrink-0" onClick={account.signOut}>
              خروج
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
