import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NotificationResponse } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { buyerApi } from './api';
import { useNotificationPrefs } from './buyer-settings';
import { useBuyer } from './state';
import { useNotifications } from './notifications';

// Kept out of the web bundle. Expo Go has no remote-push support.
export default function NativePropertyPush() {
  const { session, refreshEnquiries } = useBuyer();
  useExpoGoAlerts(session?.user.id || '');
  const { prefs, ready } = useNotificationPrefs(session?.user.id || '');
  const token = session?.token;
  useEffect(() => {
    // Register this phone for push when either kind of property alert is on.
    if (!token || !ready || !(prefs.listings || prefs.promotions || prefs.savedSearches || prefs.priceDrops || prefs.visits) || Constants.executionEnvironment === 'storeClient') return;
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
      // Android push needs Firebase (google-services.json) in the build; without it, asking for a push token crashes the app on start. Set EXPO_PUBLIC_FCM_READY=1 once it is added.
      if (Platform.OS === 'android' && process.env.EXPO_PUBLIC_FCM_READY !== '1') return;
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
  }, [token, ready, prefs.listings, prefs.promotions, prefs.savedSearches, prefs.priceDrops, prefs.visits, refreshEnquiries]);
  return null;
}

// Expo Go cannot receive remote push. While the app is open or recently in the background,
// it shows each new in-app alert (a new property, a seller reply) as a local phone notification instead.
// An app built with EAS uses real push and skips this, so nothing is shown twice.
const isExpoGo = Constants.executionEnvironment === 'storeClient';
const shownKey = (userId: string) => `agentmart-expo-go-shown-v1:${userId}`;
const FRESH_MS = 15 * 60000;
let queue: Promise<unknown> = Promise.resolve();
let handlerReady = false;

function useExpoGoAlerts(userId: string) {
  const { notices } = useNotifications();
  // Permission, the Android channel, and tapping a notification to open the property.
  useEffect(() => {
    if (!isExpoGo || !userId) return;
    let active = true, cleanup = () => {};
    void import('expo-notifications').then(async Notifications => {
      if (!active) return;
      if (!handlerReady) { handlerReady = true; Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) }); }
      const tapped = Notifications.addNotificationResponseReceivedListener(response => {
        const propertyId = response.notification.request.content.data?.propertyId;
        if (typeof propertyId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(propertyId)) router.push({ pathname: '/property/[id]', params: { id: propertyId } });
      });
      cleanup = () => tapped.remove();
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('property-alerts', { name: 'New properties', importance: Notifications.AndroidImportance.HIGH });
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) await Notifications.requestPermissionsAsync();
    }).catch(() => undefined);
    return () => { active = false; cleanup(); };
  }, [userId]);
  // Only alerts from the last few minutes, each one once, so old alerts are never replayed when the list first loads.
  useEffect(() => {
    if (!isExpoGo || !userId) return;
    const fresh = notices.filter(n => Date.now() - (Date.parse(n.at) || 0) < FRESH_MS);
    if (!fresh.length) return;
    queue = queue.catch(() => undefined).then(async () => {
      const shown: string[] = JSON.parse((await AsyncStorage.getItem(shownKey(userId))) || '[]');
      const next = fresh.filter(n => !shown.includes(n.id)).slice(0, 3);
      if (!next.length) return;
      await AsyncStorage.setItem(shownKey(userId), JSON.stringify([...next.map(n => n.id), ...shown].slice(0, 200)));
      const Notifications = await import('expo-notifications');
      if (!(await Notifications.getPermissionsAsync()).granted) return;
      for (const n of next) await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body, sound: 'default', data: { propertyId: n.propertyId } }, trigger: Platform.OS === 'android' ? { channelId: 'property-alerts' } : null });
    });
  }, [notices, userId]);
}
