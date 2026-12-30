import { t } from './i18n';
import { Image, View } from 'react-native';
import { isDarkTheme } from './palette';

// iSmart Realty artwork in the official logo colours.
// BrandMark = the square app icon; BrandLockup = the icon with the name and tagline beside it (transparent background).
export function BrandMark({ size = 96 }: { size?: number }) {
  return <Image source={require('../assets/icon.png')} accessibilityLabel="iSmart Realty logo" style={{ width: size, height: size, borderRadius: size * 0.22 }} resizeMode="cover" />;
}

export function BrandLockup({ width = 280 }: { width?: number }) {
  return <View style={{ width, height: width * 223 / 1218 }}><Image source={require('../assets/brand-header.png')} accessibilityLabel={t('iSmart Realty. Real Estate. All in One.')} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>;
}

// The logo straight on a page or bar. In the dark theme it sits on a small white plate, so its own colours stay readable.
export function PageLogo({ width = 200 }: { width?: number }) {
  if (!isDarkTheme()) return <BrandLockup width={width} />;
  return <View style={{ alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 11, padding: 4 }}><BrandLockup width={width - 8} /></View>;
}
