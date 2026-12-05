import { createContext, useContext } from 'react';

export interface ToastOptions {
  tone?: 'success' | 'info' | 'error';
  action?: { label: string; onClick: () => void };
  /** بالمللي ثانية — افتراضي 4 ثواني، و6 لو فيه زرار */
  duration?: number;
}

export type ToastFn = (message: string, opts?: ToastOptions) => void;

export const ToastContext = createContext<ToastFn>(() => {});

export const useToast = () => useContext(ToastContext);
