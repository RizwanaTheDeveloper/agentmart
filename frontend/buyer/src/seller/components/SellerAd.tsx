// The advertisement slideshow of seller/app/seller-ad.tsx: the same banners, link, timing and card positions.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { ONE_ACRE_BUY_LAND_URL } from '../../../../shared/seller-lib/constants';
import { font, palettes } from '../lib/theme';

const banners = [['/ads/apartments-banner.jpg', 'Find your next home'], ['/ads/homes-banner.jpg', 'Space to live more'], ['/ads/plots-banner.jpg', 'Land for your plans'], ['/ads/commercial-banner.jpg', 'Room for your business']];
// Banners follow cards 4, 10, 16, 24, 32 and so on.
export const firstAdAfter = 4;
export function adAfter(cards: number) {
  let at = 0;
  for (let ad = 0; at < cards; ad++) { at += [4, 6, 6][ad] ?? 8; if (at === cards) return ad; }
  return -1;
}

export default function SellerAd({ index = 0, origin, theme, t }: { index?: number; origin: string; theme: 'light' | 'dark'; t: (text: string) => string }) {
  const c = palettes[theme];
  const track = useRef<ScrollViewInstance>(null), held = useRef(false), at = useRef(0);
  const [active, setActive] = useState(0), [width, setWidth] = useState(0);
  const slides = banners.map((_, i) => banners[(index + i) % banners.length]);
  function go(i: number, animated = true) { at.current = i; setActive(i); track.current?.scrollTo({ x: i * width, animated }); }
  useEffect(() => {
    if (!width) return;
    let timer: ReturnType<typeof setInterval> | undefined, stopped = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(still => {
      if (!still && !stopped) timer = setInterval(() => {
        if (held.current) return;
        const next = (at.current + 1) % banners.length;
        go(next, next > 0);
      }, 4000);
    });
    return () => { stopped = true; if (timer) clearInterval(timer); };
  }, [width]);
  return <View style={s.ad} accessibilityLabel={t('Advertisement')}>
    <Text style={[s.label, { color: c.muted }]}>{t('ADVERTISEMENT · iSMART REALTY')}</Text>
    <View style={s.track} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView ref={track} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false}
        onTouchStart={() => { held.current = true; }} onTouchEnd={() => { held.current = false; }} onTouchCancel={() => { held.current = false; }}
        onMomentumScrollEnd={e => { if (!width) return; at.current = Math.round(e.nativeEvent.contentOffset.x / width); setActive(at.current); held.current = false; }}>
        {slides.map(([image, title]) => <Pressable key={title} accessibilityRole="link" accessibilityLabel={`${t(title)}. ${t('Open the 1acre buy-land website in your browser')}`} onPress={() => void Linking.openURL(ONE_ACRE_BUY_LAND_URL)} style={{ width, height: width / 2 }}>
          <Image source={{ uri: origin + image }} resizeMode="contain" style={s.image} />
        </Pressable>)}
      </ScrollView>
    </View>
    <View style={s.dots}>{slides.map(([, title], i) => <Pressable key={title} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${t('Show advertisement')} ${i + 1}`} onPress={() => go(i)} style={[s.dot, i === active && { width: 22, backgroundColor: c.violet }]} />)}</View>
  </View>;
}

const s = StyleSheet.create({
  ad: { gap: 6, marginVertical: 4, width: '100%', maxWidth: 760, alignSelf: 'center' },
  label: { fontFamily: font, fontSize: 10, letterSpacing: 1.2 },
  track: { aspectRatio: 2, borderRadius: 14, overflow: 'hidden', backgroundColor: '#302642' },
  image: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#bcc9da' },
});
