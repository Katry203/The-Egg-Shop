import type { Session } from '@supabase/supabase-js';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import StoreProvider from '../lib/StoreProvider';
import { appUrl, authErrorText, linkFailed, openedFromRecovery, supabase } from '../lib/supabase';
import FullScreen from './FullScreen';
import { Field } from './ui';

const MIN_PASSWORD = 8;

/** مفيش حد يوصل للبرنامج غير لما يدخل بحسابه، وكل حساب بيفتح بياناته هو بس */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(openedFromRecovery);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) return <StoreProvider>{children}</StoreProvider>;
  if (session === undefined)
    return (
      <FullScreen>
        <p className="text-center text-stone-500">لحظة واحدة...</p>
      </FullScreen>
    );
  if (!session) return <Login />;
  if (recovery) return <NewPassword onDone={() => setRecovery(false)} />;
  return <SignedIn key={session.user.id} id={session.user.id} email={session.user.email ?? ''}>{children}</SignedIn>;
}

function SignedIn({ id, email, children }: { id: string; email: string; children: ReactNode }) {
  const [user] = useState({ id, email });
  return <StoreProvider user={user}>{children}</StoreProvider>;
}

type Mode = 'login' | 'signup' | 'forgot';

function Login() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkFailed ? 'الرابط ده انتهى أو اتستخدم قبل كده — اطلب واحد جديد' : '');
  const [info, setInfo] = useState('');

  const go = (m: Mode) => {
    setMode(m);
    setError('');
    setInfo('');
    setPassword('');
    setAgain('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'signup') {
      if (password.length < MIN_PASSWORD) return setError(`الباسورد لازم يكون ${MIN_PASSWORD} حروف أو أرقام على الأقل`);
      if (password !== again) return setError('الباسورد مش زي بعضه في الخانتين');
    }
    setBusy(true);
    try {
      const auth = supabase!.auth;
      const mail = email.trim();
      if (mode === 'login') {
        const { error: err } = await auth.signInWithPassword({ email: mail, password });
        if (err) setError(authErrorText(err));
      } else if (mode === 'signup') {
        const { data, error: err } = await auth.signUp({ email: mail, password, options: { emailRedirectTo: appUrl() } });
        if (err) setError(authErrorText(err));
        else if (!data.session) {
          go('login');
          setInfo('لو الإيميل ده جديد هتوصلك رسالة عليه: افتح الرابط اللي فيها وبعدين ادخل من هنا. ولو ليك حساب بيه قبل كده ادخل بيه على طول.');
        }
      } else {
        const { error: err } = await auth.resetPasswordForEmail(mail, { redirectTo: appUrl() });
        if (err) setError(authErrorText(err));
        else setInfo('لو الإيميل ده ليه حساب، هتوصلك رسالة فيها رابط تختار منه باسورد جديد.');
      }
    } finally {
      setBusy(false);
    }
  };

  const title = { login: 'دخول', signup: 'حساب جديد', forgot: 'نسيت الباسورد' }[mode];
  const action = { login: 'دخول', signup: 'اعمل الحساب', forgot: 'ابعتلي الرابط' }[mode];

  return (
    <FullScreen>
      <h1 className="mb-4 text-lg font-extrabold">{title}</h1>
      <form className="space-y-3" onSubmit={submit}>
        <Field label="الإيميل">
          <input className="input" dir="ltr" type="email" name="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </Field>
        {mode !== 'forgot' && (
          <Field label="الباسورد" hint={mode === 'signup' ? `${MIN_PASSWORD} حروف أو أرقام على الأقل` : undefined}>
            <input className="input" dir="ltr" type="password" name="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required value={password} onChange={e => setPassword(e.target.value)} />
          </Field>
        )}
        {mode === 'signup' && (
          <Field label="اكتب الباسورد تاني">
            <input className="input" dir="ltr" type="password" name="password-again" autoComplete="new-password" required value={again} onChange={e => setAgain(e.target.value)} />
          </Field>
        )}
        {error && <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        {info && <div role="status" className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-700">{info}</div>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'لحظة...' : action}
        </button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-stone-100 pt-3 text-sm">
        {mode === 'login' ? (
          <>
            <button className="cursor-pointer font-bold text-brand-700" onClick={() => go('signup')}>
              ماعندكش حساب؟ اعمل واحد
            </button>
            <button className="cursor-pointer text-stone-500" onClick={() => go('forgot')}>
              نسيت الباسورد؟
            </button>
          </>
        ) : (
          <button className="cursor-pointer font-bold text-brand-700" onClick={() => go('login')}>
            عندك حساب؟ ادخل
          </button>
        )}
      </div>
    </FullScreen>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`الباسورد لازم يكون ${MIN_PASSWORD} حروف أو أرقام على الأقل`);
    setBusy(true);
    const { error: err } = await supabase!.auth.updateUser({ password });
    setBusy(false);
    if (err) setError(authErrorText(err));
    else onDone();
  };
  return (
    <FullScreen>
      <h1 className="mb-4 text-lg font-extrabold">اختار باسورد جديد</h1>
      <form className="space-y-3" onSubmit={submit}>
        <Field label="الباسورد الجديد" hint={`${MIN_PASSWORD} حروف أو أرقام على الأقل`}>
          <input className="input" dir="ltr" type="password" name="new-password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </Field>
        {error && <div role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'لحظة...' : 'حفظ ودخول'}
        </button>
      </form>
    </FullScreen>
  );
}
