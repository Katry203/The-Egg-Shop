import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

// روابط الإيميل (تأكيد / نسيت الباسورد) بترجع بالمعلومات في آخر العنوان، ولازم تتقري قبل ما المكتبة تمسحها
const hash = new URLSearchParams(window.location.hash.replace(/^#\/?/, ''));
export const openedFromRecovery = hash.get('type') === 'recovery' && hash.has('access_token');
export const linkFailed = hash.has('error_code') || hash.has('error_description');

/** null = الحسابات مش متفعّلة، والبرنامج شغال على الجهاز بس */
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'implicit' } }) : null;

/** الرابط اللي إيميلات Supabase ترجّع المستخدم عليه */
export const appUrl = () => window.location.origin + window.location.pathname;

/** يتأكد إن ده صاحب الحساب فعلاً، من غير ما يلمس الدخول الحالي. بيرجّع رسالة الخطأ أو null لو صح */
export async function checkAccountPassword(email: string, password: string): Promise<string | null> {
  const probe = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'egg-shop-check' } });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) return error.code === 'invalid_credentials' ? 'باسورد الدخول غلط' : authErrorText(error);
  void probe.auth.signOut({ scope: 'local' });
  return null;
}

export function authErrorText(e: { code?: string; message?: string; name?: string }): string {
  switch (e.code) {
    case 'invalid_credentials':
      return 'الإيميل أو الباسورد غلط';
    case 'user_already_exists':
    case 'email_exists':
      return 'الإيميل ده ليه حساب بالفعل — ادخل بيه';
    case 'weak_password':
      return 'الباسورد ضعيف — اختار واحد أطول أو أصعب';
    case 'same_password':
      return 'ده نفس الباسورد القديم — اختار واحد جديد';
    case 'email_not_confirmed':
      return 'لازم تأكد الإيميل الأول من الرسالة اللي وصلتك';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'الإيميل مش مكتوب صح';
    case 'signup_disabled':
      return 'عمل حسابات جديدة مقفول دلوقتي';
    case 'email_address_not_authorized':
      return 'إرسال الإيميلات لسه مش متفعّل — كلّم صاحب البرنامج';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'محاولات كتير — استنى شوية وجرب تاني';
  }
  if (e.name === 'AuthRetryableFetchError' || /fetch|network/i.test(e.message ?? '')) return 'مفيش اتصال بالسيرفر — اتأكد من النت وجرب تاني';
  return `حصلت مشكلة: ${e.message ?? 'غير معروفة'}`;
}
