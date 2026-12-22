import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { gradients } from './palette';
import { colors, themed } from './theme';
import { t } from './i18n';

const banners = [
  { image: require('../assets/ads/apartments-banner.jpg'), title: 'Find your next home' },
  { image: require('../assets/ads/homes-banner.jpg'), title: 'Space to live more' },
  { image: require('../assets/ads/plots-banner.jpg'), title: 'Land for your plans' },
  { image: require('../assets/ads/commercial-banner.jpg'), title: 'Room for your business' },
] as const;
const advertiserUrl = 'https://1acre.in/buy-land';
const slideMs = 4000;

// Cards between banners: 4, then 6, 6, and 8 each time after that. So banners follow cards 4, 10, 16, 24, 32 and so on.
// All are even numbers, so a banner never splits a row of two cards.
const firstGaps = [4, 6, 6], laterGap = 8;
export const firstAdAfter = firstGaps[0];
// Which banner (0, 1, 2...) comes right after this many cards, or -1 for none.
export function adAfter(cards: number) {
  let at = 0;
  for (let ad = 0; at < cards; ad++) {
    at += firstGaps[ad] ?? laterGap;
    if (at === cards) return ad;
  }
  return -1;
}

// An advertisement slideshow shown between rows of properties. It moves by itself and can be swiped.
// The index picks the first banner, so ads down the page do not all show the same one.
export default function BuyerAd({ index = 0 }: { index?: number }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const position = useRef(0), held = useRef(false);
  const [width, setWidth] = useState(0), [active, setActive] = useState(0), [still, setStill] = useState(false);
  const [linkError, setLinkError] = useState('');
  const count = banners.length;
  // The first banner is repeated at the end, so the slideshow always moves forward.
  const slides = Array.from({ length: count + 1 }, (_, i) => banners[(index + i) % count]);

  // People who turned off animations on their device swipe by hand instead.
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(on => { if (mounted) setStill(on); }).catch(() => undefined);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => { mounted = false; listener?.remove(); };
  }, []);
  useEffect(() => { scroll.current?.scrollTo({ x: position.current * width, animated: false }); }, [width]);
  // Runs only while this page is open.
  useFocusEffect(useCallback(() => {
    if (!width || still) return;
    let frame = 0;
    const timer = setInterval(() => {
      if (held.current) return;
      if (position.current >= count) { position.current = 0; scroll.current?.scrollTo({ x: 0, animated: false }); }
      const next = position.current + 1;
      frame = requestAnimationFrame(() => scroll.current?.scrollTo({ x: next * width, animated: true }));
    }, slideMs);
    return () => { clearInterval(timer); cancelAnimationFrame(frame); };
  }, [width, still, count]));

  return <View testID="buyer-ad" style={styles.section}>
    <Text style={styles.label}>{t('ADVERTISEMENT · AGENTMART')}</Text>
    <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
        onTouchStart={() => { held.current = true; }} onTouchEnd={() => { held.current = false; }} onTouchCancel={() => { held.current = false; }}
        onScroll={event => {
          if (!width) return;
          position.current = Math.max(0, Math.min(count, Math.round(event.nativeEvent.contentOffset.x / width)));
          setActive(position.current % count);
        }}>
        {slides.map((banner, i) => {
          const shown = i % count === active;
          return <Pressable key={i} accessibilityRole="link" accessibilityLabel={t(banner.title)} accessibilityHint={t('Open the 1acre buy-land website in your browser')}
            accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'} tabIndex={shown && i < count ? 0 : -1}
            onHoverIn={() => { held.current = true; }} onHoverOut={() => { held.current = false; }}
            {...(Platform.OS === 'web'
              ? { href: advertiserUrl, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
              : { onPress: () => {
                setLinkError('');
                void Linking.openURL(advertiserUrl).catch(() => setLinkError(t('Could not open 1acre.in. Please try again.')));
              } })}
            style={({ pressed }) => [{ width: width || 1, aspectRatio: 2 }, pressed && styles.pressed]}>
            <Image source={banner.image} accessible={false} resizeMode="contain" style={styles.image} />
          </Pressable>;
        })}
      </ScrollView>
    </View>
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {banners.map((banner, i) => <View key={banner.title} style={[styles.dot, i === active && styles.dotActive]} />)}
    </View>
    {!!linkError && <Text accessibilityRole="alert" style={styles.note}>{linkError}</Text>}
  </View>;
}

const styles = themed(() => StyleSheet.create({
  // The banner sits on a soft white card like the property cards: a lilac pill label, rounded picture, lilac dots and a gradient active dot.
  section: { gap: 8, width: '100%', padding: 12, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(237,227,241,0.9)', boxShadow: '0 10px 28px rgba(101,52,220,0.09)' },
  label: { alignSelf: 'flex-start', fontSize: 10, fontWeight: '700', letterSpacing: 1, color: colors.green, backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  frame: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.soft, width: '100%', aspectRatio: 2 },
  image: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E4D9F7' },
  dotActive: { width: 22, backgroundColor: colors.green, backgroundImage: gradients.primary },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
  pressed: { opacity: 0.8 },
}));
