import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { buyerApi } from './api';
import { useBuyerAuth } from './state';

export type Plan = { id: string; name: string; pricePaise: number; months: number; benefits: string[]; active: boolean; recommended: boolean };
export type Access = {
  coins: number; unlockCost: number; freeViews: number; freeViewsUsed: number; freeViewsLeft: number;
  subscription: { planId: string; planName: string; expires: number; active: boolean } | null;
};
export type Summary = Access & { plans: Plan[]; paymentsAvailable: boolean };
export type CoinTransaction = { id: string; kind: string; amount: number; balanceAfter: number; note: string; created: number };
export type Wallet = Access & { earned: number; spent: number; freeCoins: number; transactions: CoinTransaction[] };
export type Payment = { id: string; planName: string; amountPaise: number; status: string; paymentId: string; created: number };
export type Order = { orderId: string; keyId: string; amountPaise: number; currency: string; planName: string; name: string; email: string };

// Plans are always charged in rupees, whatever currency property prices are shown in.
export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
export const shortDate = (at: number) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Views, unlocks and payments change the figures. Calling this refreshes every screen showing them, including the menu.
const watchers = new Set<() => void>();
export const billingChanged = () => watchers.forEach(reload => reload());

// Loads a billing endpoint, again each time the screen comes back into view or the figures change.
export function useBilling<T>(path: string) {
  const { signedIn, getToken } = useBuyerAuth();
  const [data, setData] = useState<T | null>(null), [error, setError] = useState(''), [round, setRound] = useState(0);
  const reload = useCallback(() => setRound(n => n + 1), []);
  useFocusEffect(reload);
  useEffect(() => { watchers.add(reload); return () => { watchers.delete(reload); }; }, [reload]);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void getToken().then(token => buyerApi<T>(path, { token }))
      .then(next => { if (active) { setData(next); setError(''); } })
      .catch(e => { if (active) setError((e as Error).message); });
    return () => { active = false; };
    // getToken changes on every render; the path, sign-in state and reload count decide when to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, signedIn, round]);
  return { data, error, reload, getToken };
}
