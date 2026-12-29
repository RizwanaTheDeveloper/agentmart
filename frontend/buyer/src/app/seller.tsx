import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import SellerView from '../seller/SellerView';
import SystemBars from '../SystemBars';
import { isDarkTheme } from '../theme';

export default function SellerWorkspace() {
  // Seller Studio has its own Light / Dark setting and reports it, so the strip below it matches its bottom menu.
  const [dark, setDark] = useState(isDarkTheme);
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: dark ? '#251D2D' : '#FFFFFF' }}><SystemBars dark={dark} /><SellerView onTheme={setDark} /></SafeAreaView>;
}
