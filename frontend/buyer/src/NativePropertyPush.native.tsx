import type { NotificationResponse } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { buyerApi } from './api';
import { useNotificationPrefs } from './buyer-settings';
import { useBuyer } from './state';

// Kept out of the web bundle. Expo Go has no remote-push support.
export default function NativePropertyPush() {
  const { session, refreshEnquiries } = useBuyer();
  const { prefs, ready } = useNotificationPrefs(session?.user.id || '');
  const token = session?.token;
  useEffect(() => {
    // Register this phone for push when either kind of property alert is on.
    if (!token || !ready || !(prefs.listings || prefs.promotions) || Constants.executionEnvironment === 'storeClient') return;
    let active = true, cleanup = () => {};
    const start = async () => {
      const Notifications = await import('expo-notifications');
      if (!active) return;
      Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
      const open = (response: NotificationResponse) => {
        if (!active) return;
        const propertyId = response.notification.request.content.data?.propertyId;
        if (typeof propertyId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(propertyId)) {
          router.push({ pathname: '/property/[id]', params: { id: propertyId } });
          void Notifications.clearLastNotificationResponseAsync();
        }
      };
      const received = Notifications.addNotificationReceivedListener(() => { void refreshEnquiries(); });
      const tapped = Notifications.addNotificationResponseReceivedListener(open);
      cleanup = () => { received.remove(); tapped.remove(); };
      // Handle taps before waiting for device registration or a sleeping listings server.
      const previous = await Notifications.getLastNotificationResponseAsync();
      if (previous && active) open(previous);
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('property-alerts', { name: 'New properties', importance: Notifications.AndroidImportance.HIGH });
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
      if (!active || !permission.granted) return;
      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      if (!projectId) return;
      const result = await Notifications.getExpoPushTokenAsync({ projectId });
      if (!active) return;
      await buyerApi('push-device', { method: 'POST', token, body: { token: result.data } });
    };
    void start().catch(() => { /* OS permission or push credentials unavailable; in-app alerts still work. */ });
    return () => { active = false; cleanup(); };
  }, [token, ready, prefs.listings, prefs.promotions, refreshEnquiries]);
  return null;
}
