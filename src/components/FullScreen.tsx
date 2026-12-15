import type { ReactNode } from 'react';

/** كارت في نص الشاشة (الدخول، التحميل...) */
export default function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center overflow-auto p-4">
      <div className="w-full max-w-sm">
        <div className="mb-4 flex items-center justify-center gap-2">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-3xl">🥚</span>
          <span className="text-xl font-extrabold text-stone-900">إدارة محل البيض</span>
        </div>
        <div className="card p-5">{children}</div>
      </div>
    </div>
  );
}
