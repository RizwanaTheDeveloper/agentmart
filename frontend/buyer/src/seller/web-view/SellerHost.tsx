// Keeps Seller Studio ready behind the Buyer app, so switching to Seller shows it at once instead of starting it each time.
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../auth/AuthProvider';
import { useRoleSwitch } from '../../role-switch';
import SystemBars from '../../SystemBars';
import { isDarkTheme } from '../../theme';
import SellerStart from '../components/SellerStart';
import { useStartView } from '../lib/start-view';
import SellerDomView from './SellerDomView';

// Seller Studio's screens are built by this Expo app, like the Buyer screens (DOM component).
// EXPO_PUBLIC_SELLER_DOM=0 goes back to loading the website in a WebView, inside the /seller page itself.
export const sellerIsHosted = process.env.EXPO_PUBLIC_SELLER_DOM !== '0' && Platform.OS !== 'web';

export default function SellerHost() { return sellerIsHosted ? <Host /> : null; }

function Host() {
  const auth = useAuth(), insets = useSafeAreaInsets(), switching = useRoleSwitch();
  const visible = usePathname() === '/seller';
  const [dark, setDark] = useState(isDarkTheme);
  // Only people who have used Seller on this phone get it in the background, a moment after the Buyer app has opened.
  const sellerBefore = !!useStartView(auth.session?.user.id || '')?.data;
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (warm || !sellerBefore) return;
    const timer = setTimeout(() => setWarm(true), visible ? 0 : 3000);
    return () => clearTimeout(timer);
  }, [warm, sellerBefore, visible]);

  const signedOut = !auth.restoring && !auth.session;
  useEffect(() => { if (visible && signedOut) router.replace({ pathname: '/login', params: { workspace: 'seller', mode: 'login' } }); }, [visible, signedOut]);
  // A buyer account belongs here only while it is being switched. The wait lets a switch that has just finished arrive.
  const buyer = auth.session?.user.role === 'BUYER' && !switching;
  useEffect(() => {
    if (!visible || !buyer) return;
    const timer = setTimeout(() => router.replace('/discover'), 3000);
    return () => clearTimeout(timer);
  }, [visible, buyer]);

  if (!visible && !(warm && sellerBefore)) return null;
  // Out of sight it keeps its full size, moved off the screen, so the page is already laid out when it is needed.
  return <View pointerEvents={visible ? 'auto' : 'none'} accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom, backgroundColor: dark ? '#251D2D' : '#FFFFFF', transform: [{ translateX: visible ? 0 : 10000 }] }}>
    {visible && <SystemBars dark={dark} />}
    {auth.session ? <SellerDomView visible={visible} onTheme={setDark} /> : auth.restoring && <View style={{ flex: 1, marginTop: insets.top }}><SellerStart start={null} origin="" press={() => undefined} /></View>}
  </View>;
}
