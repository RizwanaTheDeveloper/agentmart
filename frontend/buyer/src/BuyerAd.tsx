import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, themed } from './theme';
import { t } from './i18n';

const banners = [
  { image: require('../assets/ads/apartments-banner.jpg'), title: 'Find your next home' },
  { image: require('../assets/ads/homes-banner.jpg'), title: 'Space to live more' },
  { image: require('../assets/ads/plots-banner.jpg'), title: 'Land for your plans' },
  { image: require('../assets/ads/commercial-banner.jpg'), title: 'Room for your business' },
] as const;
const advertiserUrl = 'https://1acre.in/buy-land';

// One advertisement shown between rows of properties. The index picks the banner, so ads down the page take turns.
export default function BuyerAd({ index = 0 }: { index?: number }) {
  const [linkError, setLinkError] = useState('');
  const banner = banners[index % banners.length];
  return <View testID="buyer-ad" style={styles.section}>
    <Text style={styles.label}>{t('ADVERTISEMENT · AGENTMART')}</Text>
    <Pressable accessibilityRole="link" accessibilityLabel={t(banner.title)} accessibilityHint={t('Open the 1acre buy-land website in your browser')}
      {...(Platform.OS === 'web'
        ? { href: advertiserUrl, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
        : { onPress: () => {
          setLinkError('');
          void Linking.openURL(advertiserUrl).catch(() => setLinkError(t('Could not open 1acre.in. Please try again.')));
        } })}
      style={({ pressed }) => [styles.frame, pressed && styles.pressed]}>
      <Image source={banner.image} accessible={false} resizeMode="contain" style={styles.image} />
    </Pressable>
    {!!linkError && <Text accessibilityRole="alert" style={styles.note}>{linkError}</Text>}
  </View>;
}

const styles = themed(() => StyleSheet.create({
  section: { gap: 6, width: '100%' },
  label: { fontSize: 10, letterSpacing: 1.2, color: colors.muted },
  frame: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#302642', width: '100%', aspectRatio: 2 },
  image: { width: '100%', height: '100%' },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
  pressed: { opacity: 0.8 },
}));
