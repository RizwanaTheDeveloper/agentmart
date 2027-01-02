// The Seller notification switches, and when notifications were last opened, kept on this device per seller
// (seller/lib/seller-preferences.ts). The bars and the Settings page read them from here.
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSellerPrefs, type SellerPrefs } from '../../../../shared/seller-lib/seller-preferences';

type Kept = { prefs: SellerPrefs; seen: string };
const empty: Kept = { prefs: defaultSellerPrefs, seen: '' };
const kept = new Map<string, Kept>();
const listeners = new Set<() => void>();
const storageKey = (userId: string) => `agentmart-seller-notices-v1:${userId}`;

function write(userId: string, next: Kept) {
  kept.set(userId, next);
  listeners.forEach(listener => listener());
  return AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function useSellerNotices(userId: string) {
  const saved = useSyncExternalStore(subscribe, () => kept.get(userId), () => undefined);
  useEffect(() => {
    if (!userId || kept.has(userId)) return;
    void AsyncStorage.getItem(storageKey(userId)).then(raw => {
      if (kept.has(userId)) return;
      const stored = JSON.parse(raw || '{}') as Partial<Kept>;
      kept.set(userId, { prefs: { ...defaultSellerPrefs, ...stored.prefs }, seen: stored.seen || '' });
      listeners.forEach(listener => listener());
    }).catch(() => undefined);
  }, [userId]);
  const now = saved ?? empty;
  return {
    prefs: now.prefs, seen: now.seen, ready: !!saved,
    set: (name: keyof SellerPrefs, on: boolean) => write(userId, { ...now, prefs: { ...now.prefs, [name]: on } }),
    markSeen: (newest: string) => { if (newest > now.seen) void write(userId, { ...now, seen: newest }).catch(() => undefined); },
  };
}
