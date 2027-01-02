import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SellerView from '../seller/web-view/SellerView';
import { sellerIsHosted } from '../seller/web-view/SellerHost';
import SystemBars from '../SystemBars';
import { isDarkTheme } from '../theme';

export default function SellerWorkspace() {
  // Seller Studio has its own Light / Dark setting and reports it, so the strip below it matches its bottom menu.
  const [dark, setDark] = useState(isDarkTheme);
  // In the phone app Seller Studio is kept ready outside the pages (SellerHost.tsx) and covers this one.
  if (sellerIsHosted) return <View style={{ flex: 1, backgroundColor: dark ? '#251D2D' : '#FFFFFF' }} />;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: dark ? '#251D2D' : '#FFFFFF' }}><SystemBars dark={dark} /><SellerView onTheme={setDark} /></SafeAreaView>;
}
