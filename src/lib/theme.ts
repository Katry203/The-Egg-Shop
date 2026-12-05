import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'egg-shop-theme';

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export const readTheme = (): ThemeMode => {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
};

const apply = (mode: ThemeMode) => {
  const dark = mode === 'dark' || (mode === 'system' && systemDark());
  document.documentElement.classList.toggle('dark', dark);
};

/** الوضع الفاتح / الليلي — بيتحفظ على الجهاز، و"تلقائي" بيمشي مع إعداد الجهاز */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(readTheme);

  useEffect(() => {
    apply(mode);
    if (mode === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  return [mode, setMode] as const;
}
