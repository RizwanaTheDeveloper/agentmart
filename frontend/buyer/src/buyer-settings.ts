import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

// Which in-app notifications the buyer wants, saved per account on this device.
// Each key matches a kind of notice built in notifications.ts.
// promotions: every newly listed property on the app, not only ones matching the buyer's interests.
export type NotificationPrefs = { replies: boolean; status: boolean; followUps: boolean; listings: boolean; promotions: boolean; savedSearches: boolean; priceDrops: boolean; visits: boolean };
export const defaultNotificationPrefs: NotificationPrefs = { replies: true, status: true, followUps: true, listings: true, promotions: true, savedSearches: true, priceDrops: true, visits: true };

const key = (userId: string) => `agentmart-buyer-notification-prefs-v1:${userId}`;
// Shared by every screen, so turning a switch off in Settings updates the bell badge straight away.
const cache: Record<string, NotificationPrefs> = {};
const loaded = new Set<string>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());

function parse(raw: string | null): NotificationPrefs {
  if (!raw) return defaultNotificationPrefs;
  try {
    const value = JSON.parse(raw);
    const read = (name: keyof NotificationPrefs) => (typeof value?.[name] === 'boolean' ? value[name] : defaultNotificationPrefs[name]);
    return { replies: read('replies'), status: read('status'), followUps: read('followUps'), listings: read('listings'), promotions: read('promotions'), savedSearches: read('savedSearches'), priceDrops: read('priceDrops'), visits: read('visits') };
  } catch { return defaultNotificationPrefs; }
}

export function useNotificationPrefs(userId: string) {
  const [, bump] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => { const listener = () => bump(value => value + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  useEffect(() => {
    if (!userId || loaded.has(userId)) return;
    void AsyncStorage.getItem(key(userId)).catch(() => null).then(raw => { loaded.add(userId); cache[userId] = parse(raw); publish(); });
  }, [userId]);
  const prefs = (userId && cache[userId]) || defaultNotificationPrefs;
  const ready = !userId || loaded.has(userId);
  const set = useCallback((name: keyof NotificationPrefs, on: boolean) => {
    if (!userId) return;
    const previous = cache[userId] || defaultNotificationPrefs;
    cache[userId] = { ...previous, [name]: on }; publish(); setError('');
    AsyncStorage.setItem(key(userId), JSON.stringify(cache[userId])).catch(() => {
      cache[userId] = previous; publish();
      setError('Could not save this setting on your device. Please try again.');
    });
  }, [userId]);
  // Turns every notification on or off at once (the master switch in Settings).
  const setAll = useCallback((on: boolean) => {
    if (!userId) return;
    const previous = cache[userId] || defaultNotificationPrefs;
    const next = Object.fromEntries(Object.keys(defaultNotificationPrefs).map(name => [name, on])) as NotificationPrefs;
    cache[userId] = next; publish(); setError('');
    AsyncStorage.setItem(key(userId), JSON.stringify(next)).catch(() => {
      cache[userId] = previous; publish();
      setError('Could not save this setting on your device. Please try again.');
    });
  }, [userId]);
  return { prefs, ready, set, setAll, error };
}
