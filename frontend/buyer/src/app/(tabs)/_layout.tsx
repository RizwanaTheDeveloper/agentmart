import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Stack, router, usePathname } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import BuyerNavigation from '../../BuyerNavigation';
import { useAuth } from '../../auth/AuthProvider';
import { colors, fonts } from '../../theme';
import { t } from '../../i18n';

export default function BuyerLayout() {
  // There is no guest mode: every buyer page needs a signed-in account.
  const auth = useAuth();
  const pathname = usePathname();
  if (auth.restoring) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.green} /></View>;
  // Signing out of Seller Studio happens on top of this layout; its own sign-in screen opens there, so do not flash the buyer one.
  if (!auth.session && (pathname === "/seller" || pathname === "/login")) return null;
  if (!auth.session) return <Redirect href={{ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }} />;
  return <BuyerNavigation><Stack screenOptions={{ headerShown: false, animation: 'fade', animationDuration: 260, headerTitleStyle: { fontFamily: fonts.heading }, contentStyle: { backgroundColor: colors.background } }}>
    <Stack.Screen name="discover" />
    <Stack.Screen name="saved" />
    <Stack.Screen name="compare" />
    <Stack.Screen name="calculators" />
    <Stack.Screen name="legal" />
    <Stack.Screen name="chats" />
    {/* Notifications opens like a new page, sliding in from the right (from Profile, the bell or Settings). */}
    <Stack.Screen name="notifications" options={{ animation: 'ios_from_right' }} />
    <Stack.Screen name="tools" />
    <Stack.Screen name="profile" />
    <Stack.Screen name="subscription" />
    <Stack.Screen name="wallet" />
    <Stack.Screen name="master-plan" />
    <Stack.Screen name="planner" />
    {/* Record services from the Legal page slide in like a new page. */}
    <Stack.Screen name="record/[id]" options={{ animation: 'ios_from_right' }} />
    {/* Compact header: the built-in one added extra status-bar space under the app's own top bars. */}
    {/* Bottom-navigation pages crossfade (Stack default above); a property opens like a new page, sliding in. */}
    <Stack.Screen name="property/[id]" options={{ animation: 'ios_from_right', headerShown: true, headerTransparent: true, header: () => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 48, backgroundColor: 'transparent' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}><Ionicons name="arrow-back" size={24} color={colors.green} /></Pressable>
      <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.heading, fontSize: 20, color: colors.green, backgroundColor: '#DCEBFC', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t('Property details')}</Text>
    </View> }} />
  </Stack></BuyerNavigation>;
}
