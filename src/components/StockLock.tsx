import { useState, type CSSProperties, type FormEvent } from 'react';
import { useAccount } from '../lib/account';
import { checkStockLock, makeStockLock } from '../lib/stockLock';
import { checkAccountPassword } from '../lib/supabase';
import type { StockLock } from '../lib/types';
import { Field, Modal } from './ui';

const MIN = 4;

/** خانة مخفية، من غير ما المتصفح يعرض يحفظها أو يلخبطها مع باسورد الدخول */
function SecretInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <input
      className="input"
      dir="ltr"
      type="text"
      style={{ WebkitTextSecurity: 'disc' } as CSSProperties}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      autoFocus={autoFocus}
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  );
}

/** يطلب باسورد الجرد، وينفّذ onOk لو صح */
export function AskStockPassword({ lock, title, okLabel, onOk, onClose }: { lock?: StockLock; title: string; okLabel: string; onOk: () => void; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const ok = await checkStockLock(lock, password).catch(() => false);
    setBusy(false);
    if (ok) return onOk();
    setPassword('');
    setError('الباسورد غلط');
  };

  return (
    <Modal open onClose={onClose} title={title}>
      <form className="space-y-3" onSubmit={submit}>
        <Field label="باسورد الجرد">
          <SecretInput autoFocus value={password} onChange={setPassword} />
        </Field>
        {error && <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy || !password}>
            {okLabel}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** تغيير باسورد الجرد: لازم باسورد دخول الحساب (أو باسورد الجرد الحالي لو البرنامج شغال من غير حسابات) */
export function ChangeStockPassword({ lock, onSave, onClose }: { lock?: StockLock; onSave: (lock: StockLock) => void; onClose: () => void }) {
  const account = useAccount();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < MIN) return setError(`الباسورد لازم يكون ${MIN} حروف أو أرقام على الأقل`);
    if (password !== again) return setError('الباسوردين مش زي بعض');
    setBusy(true);
    setError('');
    try {
      const wrong = account ? await checkAccountPassword(account.email, current) : (await checkStockLock(lock, current)) ? null : 'باسورد الجرد الحالي غلط';
      if (wrong) {
        setError(wrong);
        setBusy(false);
        return;
      }
      onSave(await makeStockLock(password));
    } catch {
      setError('المتصفح ده مش قادر يعمل الباسورد، جرّب من متصفح تاني');
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="تغيير باسورد الجرد">
      <form className="space-y-3" onSubmit={submit}>
        <p className="text-sm text-stone-600">
          {account ? (
            <>
              عشان نتأكد إنك صاحب الحساب، اكتب باسورد الدخول بتاع <b dir="ltr">{account.email}</b>
            </>
          ) : (
            'اكتب باسورد الجرد الحالي الأول.'
          )}
        </p>
        <Field label={account ? 'باسورد الدخول للحساب' : 'باسورد الجرد الحالي'}>
          <SecretInput autoFocus value={current} onChange={setCurrent} />
        </Field>
        <Field label="باسورد الجرد الجديد" hint="خليه غير باسورد الدخول">
          <SecretInput value={password} onChange={setPassword} />
        </Field>
        <Field label="اكتبه تاني">
          <SecretInput value={again} onChange={setAgain} />
        </Field>
        {error && <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy || !current}>
            حفظ الباسورد
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Modal>
  );
}
