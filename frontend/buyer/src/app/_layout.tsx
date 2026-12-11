import { Stack, router } from 'expo-router';
import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text as NativeText, TextInput, View } from 'react-native';
import { warmServices } from '../warm-up';
import { installWebStyles } from '../web-styles';
import { AppText as Text } from '../AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BuyerProvider, useBuyer } from '../state';
import { colors, fonts, isDarkTheme, styles as s } from '../theme';
import { loadAppPrefs, takeReturnRoute, useAppPrefs } from '../app-preferences';
import WorkspaceSwitch from '../WorkspaceSwitch';
import { AuthProvider } from '../auth/AuthProvider';
import { t } from '../i18n';

function Notice() { const store = useBuyer(); const insets = useSafeAreaInsets(); return store.notice ? <View style={[s.toast, { bottom: 18 + insets.bottom }]} accessibilityLiveRegion="polite"><Text style={s.toastText}>{t(store.notice)}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Dismiss notification')} onPress={store.dismiss} style={{ padding: 10 }}><Text style={{ color: 'white', fontSize: 20 }}>×</Text></Pressable></View> : null; }
installWebStyles();
// Phones differ in their font-size setting. Cap how far it can enlarge text so every phone shows the same layout.
for (const Component of [NativeText, TextInput] as { defaultProps?: { maxFontSizeMultiplier?: number } }[]) Component.defaultProps = { ...Component.defaultProps, maxFontSizeMultiplier: 1.15 };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    AgentMartBody: require('../../assets/fonts/DMSans-Regular.ttf'),
    AgentMartBodySemiBold: require('../../assets/fonts/DMSans-SemiBold.ttf'),
    AgentMartBodyBold: require('../../assets/fonts/DMSans-Bold.ttf'),
    AgentMartHeading: require('../../assets/fonts/Manrope-Bold.ttf'),
    AgentMartHeadingExtraBold: require('../../assets/fonts/Manrope-ExtraBold.ttf'),
  });
  // On a slow connection the fonts can take a while. Show a visible loader, and stop waiting after a few seconds
  // so the app opens with system fonts instead of a blank screen (the custom fonts apply once they arrive).
  const [waited, setWaited] = useState(false), [prefsReady, setPrefsReady] = useState(false);
  // Language, theme and distance preferences are read before the first screen is drawn.
  useEffect(() => { void loadAppPrefs().finally(() => setPrefsReady(true)); }, []);
  // Changing one of them redraws every screen (the key below), then reopens the screen it was changed from.
  const { version } = useAppPrefs();
  useEffect(() => { const route = takeReturnRoute(); if (!route) return; const timer = setTimeout(() => router.replace(route as never), 0); return () => clearTimeout(timer); }, [version]);
  useEffect(() => { const timer = setTimeout(() => setWaited(true), 5000); return () => clearTimeout(timer); }, []);
  // Wake the hosted services when the app opens and when it comes back to the front (repeat calls within 4 minutes are skipped).
  useEffect(() => {
    warmServices();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') warmServices(); });
    return () => subscription.remove();
  }, []);
  if ((!fontsLoaded && !fontError && !waited) || (!prefsReady && !waited)) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator size="large" color={colors.green} /></View>;
  return <AuthProvider><BuyerProvider><View key={version} style={{ flex: 1, backgroundColor: colors.background }}><StatusBar style={isDarkTheme() ? 'light' : 'dark'} /><WorkspaceSwitch />
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.green, headerTitleStyle: { fontFamily: fonts.heading }, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'AgentMart' }} />
      <Stack.Screen name="seller" options={{ headerShown: false, title: 'AgentMart Seller' }} />
      <Stack.Screen name="account" options={{ headerShown: false, title: 'AgentMart account' }} />
      <Stack.Screen name="login" options={{ headerShown: false, title: 'AgentMart login' }} />
      <Stack.Screen name="oauthredirect" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="ec" options={{ headerShown: false, title: 'Encumbrance Certificate' }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack><Notice /></View></BuyerProvider></AuthProvider>;
}
