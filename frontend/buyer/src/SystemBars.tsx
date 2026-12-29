import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { isDarkTheme } from './palette';
import { applyWebTheme } from './web-styles';

type Bar = typeof import('expo-navigation-bar').NavigationBar;
// An app built before this package was added does not contain its native part: leave the bar alone there instead of failing to open.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const NavigationBar: Bar | null = Platform.OS === 'android' && requireOptionalNativeModule('ExpoNavigationBar') ? require('expo-navigation-bar').NavigationBar : null;

// Android's bottom button area follows the app's own theme, not the phone's: light buttons on dark pages, dark buttons on light ones.
// On the web the browser's own bars and the page background follow it too. `dark` overrides the theme (Seller Studio has its own setting).
export default function SystemBars({ dark = isDarkTheme() }: { dark?: boolean }) {
  useEffect(() => { applyWebTheme(dark); return () => applyWebTheme(isDarkTheme()); }, [dark]);
  return NavigationBar ? <NavigationBar style={dark ? 'light' : 'dark'} /> : null;
}
