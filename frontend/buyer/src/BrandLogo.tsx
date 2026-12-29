import { t } from './i18n';
import { Image, View } from 'react-native';

// Official iSmart Realty artwork, used exactly as supplied (no recolouring).
// BrandMark = the square app icon; BrandLockup = the full centered logo with name and tagline (transparent background).
export function BrandMark({ size = 96 }: { size?: number }) {
  return <Image source={require('../assets/icon.png')} accessibilityLabel="iSmart Realty logo" style={{ width: size, height: size, borderRadius: size * 0.22 }} resizeMode="cover" />;
}

export function BrandLockup({ width = 280 }: { width?: number }) {
  return <View style={{ width, height: width * 820 / 2040 }}><Image source={require('../assets/brand-logo.png')} accessibilityLabel={t('iSmart Realty. Real Estate. All in One.')} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>;
}
