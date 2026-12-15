import { createContext, useContext } from 'react';

export interface Account {
  email: string;
  status: 'syncing' | 'ok' | 'error';
  /** عدد التعديلات اللي لسه ما اترفعتش */
  pending: number;
  signOut: () => void;
}

/** null = البرنامج شغال من غير حسابات */
export const AccountContext = createContext<Account | null>(null);

export const useAccount = () => useContext(AccountContext);
