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

/** يطلب الرقم السري بتاع الجرد والحذف، وينفّذ onOk لو صح */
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
    setError('الرقم السري غلط');
  };

  return (
    <Modal open onClose={onClose} title={title}>
      <form className="space-y-3" onSubmit={submit}>
        <Field label="الرقم السري">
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

/** تغيير الرقم السري: لازم باسورد دخول الحساب (أو باسورد الجرد الحالي لو البرنامج شغال من غير حسابات) */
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
    if (password.length < MIN) return setError(`الرقم السري لازم يكون ${MIN} أرقام أو حروف على الأقل`);
    if (password !== again) return setError('الرقمين مش زي بعض');
    setBusy(true);
    setError('');
    try {
      const wrong = account ? await checkAccountPassword(account.email, current) : (await checkStockLock(lock, current)) ? null : 'الرقم السري الحالي غلط';
      if (wrong) {
        setError(wrong);
        setBusy(false);
        return;
      }
      onSave(await makeStockLock(password));
    } catch {
      setError('المتصفح ده مش قادر يحفظ الرقم السري، جرّب من متصفح تاني');
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="تغيير الرقم السري (الجرد والحذف)">
      <form className="space-y-3" onSubmit={submit}>
        <p className="text-sm text-stone-600">
          {account ? (
            <>
              عشان نتأكد إنك صاحب الحساب، اكتب باسورد الدخول بتاع <b dir="ltr">{account.email}</b>
            </>
          ) : (
            'اكتب الرقم السري الحالي الأول.'
          )}
        </p>
        <Field label={account ? 'باسورد الدخول للحساب' : 'الرقم السري الحالي'}>
          <SecretInput autoFocus value={current} onChange={setCurrent} />
        </Field>
        <Field label="الرقم السري الجديد" hint="خليه غير باسورد الدخول">
          <SecretInput value={password} onChange={setPassword} />
        </Field>
        <Field label="اكتبه تاني">
          <SecretInput value={again} onChange={setAgain} />
        </Field>
        {error && <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy || !current}>
            حفظ الرقم السري
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Modal>
  );
}
