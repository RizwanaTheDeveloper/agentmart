import { useEffect } from 'react';
import { AppState } from 'react-native';
import { buyerApi } from './api';
import { readBuyerPreferences, subscribeBuyerPreferences } from './buyer-preferences';
import { useNotificationPrefs } from './buyer-settings';
import { useBuyer } from './state';
import NativePropertyPush from './NativePropertyPush';

const syncQueues = new Map<string, Promise<unknown>>();

// Sync interests to the server; delivery does not depend on a running buyer app.
export default function ListingAlertsBridge() {
  const { session } = useBuyer();
  const userId = session?.user.id || '', token = session?.token;
  const { prefs, ready } = useNotificationPrefs(userId);
  useEffect(() => {
    if (!token || !ready) return;
    let active = true;
    const sync = () => {
      const work = (syncQueues.get(userId) || Promise.resolve()).catch(() => undefined).then(async () => {
        if (!active) return;
        const saved = await readBuyerPreferences(userId);
        if (active) await buyerApi('listing-alert-preferences', { method: 'PUT', token, body: { city: saved?.city || '', type: saved?.type || '', maxPrice: saved?.maxPrice || '', enabled: prefs.listings, promotions: prefs.promotions, savedSearches: prefs.savedSearches, priceDrops: prefs.priceDrops, visitReminders: prefs.visits } });
      });
      syncQueues.set(userId, work);
      return work;
    };
    void sync().catch(() => undefined);
    const unsubscribe = subscribeBuyerPreferences(() => { void sync().catch(() => undefined); });
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void sync().catch(() => undefined); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void sync().catch(() => undefined); }, 45000);
    return () => { active = false; unsubscribe(); sub.remove(); clearInterval(timer); };
  }, [token, userId, ready, prefs.listings, prefs.promotions, prefs.savedSearches, prefs.priceDrops, prefs.visits]);
  return <NativePropertyPush />;
}
