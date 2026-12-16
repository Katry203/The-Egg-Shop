import { useRef, useState } from 'react';
import { Card, Field, NumInput, PageHeader } from '../components/ui';
import { useAccount } from '../lib/account';
import { emptyDB, normalizeDB, useStore } from '../lib/db';
import { demoDB } from '../lib/demo';
import { useToast } from '../lib/toast';
import { today } from '../lib/utils';

export default function Settings() {
  const { db, setSettings, replaceDB, guard } = useStore();
  const s = db.settings;
  const account = useAccount();
  const [newCat, setNewCat] = useState('');
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const isEmpty = !db.sales.length && !db.purchases.length && !db.suppliers.length && !db.customers.length && !db.expenses.length && !db.adjustments.length && !db.cashEntries.length;

  const exportBackup = () => {
    const data = { ...db, settings: { ...db.settings, stockLock: undefined } };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `egg-shop-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setSettings({ lastBackupAt: Date.now() });
    toast('تم تنزيل النسخة الاحتياطية — احفظها في مكان آمن');
  };

  const importBackup = async (file: File) => {
    try {
      const data = normalizeDB(JSON.parse(await file.text()));
      if (!confirm(`استرجاع النسخة دي هيمسح البيانات الحالية ويحط مكانها:\n${data.sales.length} فاتورة بيع، ${data.purchases.length} فاتورة شراء.\nمتأكد؟`)) return;
      guard('🔒 استرجاع نسخة احتياطية', 'استرجاع', () => replaceDB(data, 'تم استرجاع النسخة الاحتياطية'));
    } catch {
      toast('الملف ده مش نسخة احتياطية صحيحة', { tone: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="الإعدادات" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="بيانات المحل">
          <div className="space-y-3">
            <Field label="اسم المحل">
              <input className="input" value={s.shopName} onChange={e => setSettings({ shopName: e.target.value })} />
            </Field>
            <Field label="رصيد الخزنة في البداية" hint="الفلوس اللي كانت في الدرج أول ما بدأت تستخدم البرنامج">
              <NumInput value={s.openingCash} onChange={v => setSettings({ openingCash: v })} />
            </Field>
            <Field label="نبهني لما مخزون البيض يقل عن (كرتونة)" hint="الأصناف بالقطعة ليها حد تنبيه خاص بيها من صفحة الأصناف">
              <NumInput value={s.lowStockCartons} step="1" onChange={v => setSettings({ lowStockCartons: Math.floor(v) })} />
            </Field>
          </div>
        </Card>

        <Card title="بنود المصروفات">
          <div className="mb-3 flex flex-wrap gap-2">
            {s.expenseCategories.map(c => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1 text-sm">
                {c}
                <button className="text-stone-400 hover:text-rose-600" onClick={() => guard(`🔒 حذف: بند ${c}`, 'حذف', () => setSettings({ expenseCategories: s.expenseCategories.filter(x => x !== c) }))} aria-label={`حذف ${c}`}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              const v = newCat.trim();
              if (v && !s.expenseCategories.includes(v)) setSettings({ expenseCategories: [...s.expenseCategories, v] });
              setNewCat('');
            }}
          >
            <input className="input" value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="بند جديد" />
            <button className="btn-secondary" type="submit">
              إضافة
            </button>
          </form>
        </Card>

        <Card title="النسخ الاحتياطي">
          <p className="mb-3 text-sm text-stone-600">{account ? 'البيانات محفوظة على حسابك، وبتفتح من أي جهاز تدخل منه.' : 'البيانات متخزنة على الجهاز ده في المتصفح.'} خد نسخة احتياطية كل فترة واحفظها على فلاشة أو ابعتها لنفسك.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={exportBackup}>
              ⬇ تنزيل نسخة احتياطية
            </button>
            <button className="btn-secondary" onClick={() => fileRef.current?.click()}>
              ⬆ استرجاع نسخة
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = ''; // عشان ينفع يختار نفس الملف تاني
                if (file) void importBackup(file);
              }} />
          </div>
        </Card>

        <Card title="بيانات تجريبية / مسح الكل">
          <p className="mb-3 text-sm text-stone-600">عايز تجرب البرنامج الأول؟ حمّل بيانات تجريبية لأسبوعين (موردين، مبيعات، مصروفات). لما تخلص امسح كله وابدأ ببياناتك.</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary"
              onClick={() => {
                const load = () => replaceDB(demoDB(), 'تم تحميل البيانات التجريبية');
                if (isEmpty) load();
                else if (confirm('ده هيمسح بياناتك الحالية ويحط بيانات تجريبية. متأكد؟')) guard('🔒 تحميل بيانات تجريبية', 'تحميل', load);
              }}
            >
              🧪 تحميل بيانات تجريبية
            </button>
            <button
              className="btn-danger"
              onClick={() => {
                if (confirm('هيتم مسح كل البيانات نهائياً (مبيعات، مشتريات، موردين...). خد نسخة احتياطية الأول لو محتاجها.\n\nمتأكد؟')) guard('🔒 مسح كل البيانات', 'مسح', () => replaceDB(emptyDB(), 'تم مسح كل البيانات'));
              }}
            >
              مسح كل البيانات
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
