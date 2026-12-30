import { useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SellerView from '../seller/web-view/SellerView';
import SellerDomView from '../seller/web-view/SellerDomView';
import SystemBars from '../SystemBars';
import { isDarkTheme } from '../theme';

// Seller Studio's screens are built by this Expo app, like the Buyer screens (DOM component).
// EXPO_PUBLIC_SELLER_DOM=0 goes back to loading the website in a WebView.
const useDom = process.env.EXPO_PUBLIC_SELLER_DOM !== '0' && Platform.OS !== 'web';

export default function SellerWorkspace() {
  // Seller Studio has its own Light / Dark setting and reports it, so the strip below it matches its bottom menu.
  const [dark, setDark] = useState(isDarkTheme);
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: dark ? '#251D2D' : '#FFFFFF' }}><SystemBars dark={dark} />{useDom ? <SellerDomView onTheme={setDark} /> : <SellerView onTheme={setDark} />}</SafeAreaView>;
}
