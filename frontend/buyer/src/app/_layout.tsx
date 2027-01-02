import ListingAlertsBridge from '../ListingAlertsBridge';
import { Stack, router } from 'expo-router';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Pressable, Text as NativeText, TextInput, View } from 'react-native';
import { warmServices } from '../warm-up';
import { installWebStyles } from '../web-styles';
import { AppText as Text } from '../AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BuyerProvider, useBuyer } from '../state';
import { colors, fonts, isDarkTheme, styles as s } from '../theme';
import { loadAppPrefs, takeReturnRoute, useAppPrefs } from '../app-preferences';
import { languageLayout } from '../LanguageScope';
import WorkspaceSwitch from '../WorkspaceSwitch';
import SellerHost from '../seller/web-view/SellerHost';
import SystemBars from '../SystemBars';
import { AuthProvider } from '../auth/AuthProvider';
import { t } from '../i18n';
import AnimatedSplash from '../AnimatedSplash';

function Notice() { const store = useBuyer(); const insets = useSafeAreaInsets(); return store.notice ? <View style={[s.toast, { bottom: 18 + insets.bottom }]} accessibilityLiveRegion="polite"><Text style={s.toastText}>{t(store.notice)}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Dismiss notification')} onPress={store.dismiss} style={{ padding: 10 }}><Text style={{ color: 'white', fontSize: 20 }}>×</Text></Pressable></View> : null; }
installWebStyles();
// Phones differ in their font-size setting. Cap how far it can enlarge text so every phone shows the same layout.
for (const Component of [NativeText, TextInput] as { defaultProps?: { maxFontSizeMultiplier?: number } }[]) Component.defaultProps = { ...Component.defaultProps, maxFontSizeMultiplier: 1.15 };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
  });
  // On a slow connection the fonts can take a while. Show a visible loader, and stop waiting after a few seconds
  // so the app opens instead of leaving a blank screen while the icon font loads.
  const [waited, setWaited] = useState(false), [prefsReady, setPrefsReady] = useState(false);
  // Language, theme and distance preferences are read before the first screen is drawn.
  useEffect(() => { void loadAppPrefs().finally(() => setPrefsReady(true)); }, []);
  // Changing the theme, currency or distance redraws every screen (the key below), then reopens the screen it was changed from.
  const { redraw } = useAppPrefs();
  useEffect(() => { const route = takeReturnRoute(); if (!route) return; const timer = setTimeout(() => router.replace(route as never), 0); return () => clearTimeout(timer); }, [redraw]);
  useEffect(() => { const timer = setTimeout(() => setWaited(true), 5000); return () => clearTimeout(timer); }, []);
  // Wake the hosted services when the app opens and when it comes back to the front (repeat calls within 4 minutes are skipped).
  useEffect(() => {
    warmServices();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') warmServices(); });
    return () => subscription.remove();
  }, []);
  const [splashDone, setSplashDone] = useState(false);
  const loading = (!fontsLoaded && !fontError && !waited) || (!prefsReady && !waited);
  // The opening animation covers the app while it loads, then fades away; it plays once each time the app opens.
  const splash = splashDone ? null : <AnimatedSplash ready={!loading} onDone={() => setSplashDone(true)} />;

  // The animation sits outside the app (and outside its theme-change key) so it keeps playing without restarting.
  const app = loading ? null : <AuthProvider><BuyerProvider><View key={redraw} style={{ flex: 1, backgroundColor: colors.background }}><StatusBar style={isDarkTheme() ? 'light' : 'dark'} /><SystemBars /><WorkspaceSwitch />
    <ListingAlertsBridge />{/* Opening a page: a soft crossfade by default; detail pages such as the EC page slide in from the right. */}
    <Stack screenLayout={languageLayout} screenOptions={{ animation: 'fade', animationDuration: 260, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.green, headerTitleStyle: { fontFamily: fonts.heading }, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'iSmart Realty' }} />
      <Stack.Screen name="seller" options={{ headerShown: false, title: 'iSmart Realty Seller' }} />
      <Stack.Screen name="studio" options={{ headerShown: false, title: 'iSmart Realty Seller' }} />
      <Stack.Screen name="account" options={{ headerShown: false, title: 'iSmart Realty account' }} />
      <Stack.Screen name="login" options={{ headerShown: false, title: 'iSmart Realty login' }} />

      <Stack.Screen name="oauthredirect" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="ec" options={{ headerShown: false, title: 'Encumbrance Certificate', animation: 'ios_from_right' }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="wallet" options={{ headerShown: false, title: 'Wallet' }} />
      <Stack.Screen name="coins" options={{ headerShown: false }} />
    </Stack><SellerHost /><Notice /></View></BuyerProvider></AuthProvider>;
  return <KeyboardProvider preload={false} statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge><View style={{ flex: 1, backgroundColor: colors.background }}>{app}{splash}</View></KeyboardProvider>;
}
