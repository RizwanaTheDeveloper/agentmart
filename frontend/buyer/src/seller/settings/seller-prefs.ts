import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

// Seller notification switches, saved per account on this device. Same four switches and defaults as Seller Studio on the web
// (lib/seller-preferences.ts), stored under their own key so they never mix with the buyer's notification settings.
export type SellerPrefs = { newEnquiries: boolean; followUps: boolean; views: boolean; saves: boolean };
export const defaultSellerPrefs: SellerPrefs = { newEnquiries: true, followUps: true, views: true, saves: true };

const key = (userId: string) => `agentmart-seller-prefs-v1:${userId}`;
const cache: Record<string, SellerPrefs> = {};
const loaded = new Set<string>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());

function parse(raw: string | null): SellerPrefs {
  if (!raw) return defaultSellerPrefs;
  try {
    const value = JSON.parse(raw);
    const read = (name: keyof SellerPrefs) => (typeof value?.[name] === 'boolean' ? value[name] : defaultSellerPrefs[name]);
    return { newEnquiries: read('newEnquiries'), followUps: read('followUps'), views: read('views'), saves: read('saves') };
  } catch { return defaultSellerPrefs; }
}

export function useSellerPrefs(userId: string) {
  const [, bump] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => { const listener = () => bump(value => value + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  useEffect(() => {
    if (!userId || loaded.has(userId)) return;
    void AsyncStorage.getItem(key(userId)).catch(() => null).then(raw => { loaded.add(userId); cache[userId] = parse(raw); publish(); });
  }, [userId]);
  const prefs = (userId && cache[userId]) || defaultSellerPrefs;
  const ready = !userId || loaded.has(userId);
  const set = useCallback((name: keyof SellerPrefs, on: boolean) => {
    if (!userId) return;
    const previous = cache[userId] || defaultSellerPrefs;
    const next = { ...previous, [name]: on };
    cache[userId] = next; publish(); setError('');
    AsyncStorage.setItem(key(userId), JSON.stringify(next)).catch(() => {
      cache[userId] = previous; publish();
      setError('Could not save this setting on your device. Please try again.');
    });
  }, [userId]);
  return { prefs, ready, set, error };
}
