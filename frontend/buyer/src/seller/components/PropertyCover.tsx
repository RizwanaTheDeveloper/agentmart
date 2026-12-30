// A property card's picture, like CardCover in seller/app/ui.tsx: several photos (or a video) become a strip you swipe.
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import PropertyArt from './PropertyArt';
import { font } from '../lib/theme';

type Props = { property: any; index: number; address: (src: string) => string; onOpen: () => void; children: React.ReactNode; height?: number };

export default function PropertyCover({ property: p, index, address, onOpen, children, height }: Props) {
  const photos: string[] = Array.isArray(p.photos) && p.photos.length ? p.photos : p.photo ? [p.photo] : [];
  const video = typeof p.video === 'string' && p.video !== '';
  const count = photos.length + (video ? 1 : 0);
  const [at, setAt] = useState(0), [width, setWidth] = useState(0);
  const picture = (src: string) => <Image source={{ uri: address(src) }} resizeMode="cover" style={s.image} />;
  // The video is not played inside the card: its slide shows a play button, and tapping it opens the details.
  const play = <View style={s.videoSlide}><View style={s.play}><Feather name="play" size={20} color="#FFFFFF" /></View></View>;
  return <View style={[s.cover, !!height && { aspectRatio: undefined, height }]} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    {count < 2
      ? <Pressable style={s.image} accessibilityLabel={'View ' + p.title} onPress={onOpen}>{photos[0] ? picture(photos[0]) : <PropertyArt type={p.type} variant={index} />}{video && <View style={StyleSheet.absoluteFill}>{play}</View>}</Pressable>
      : <ScrollView horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={e => { if (width) setAt(Math.round(e.nativeEvent.contentOffset.x / width)); }}>
        {photos.map((src, i) => <Pressable key={i} style={[s.slide, { width }]} accessibilityLabel={`View ${p.title}, photo ${i + 1} of ${count}`} onPress={onOpen}>{picture(src)}</Pressable>)}
        {video && <Pressable style={[s.slide, { width }]} accessibilityLabel={`View ${p.title}, video`} onPress={onOpen}>{play}</Pressable>}
      </ScrollView>}
    {children}
    {count > 1 && <>
      <Text style={s.count}>{at + 1}/{count}</Text>
      <View style={s.dots}>{Array.from({ length: count }, (_, i) => <View key={i} style={[s.dot, i === at && s.dotOn]} />)}</View>
    </>}
  </View>;
}

const s = StyleSheet.create({
  cover: { aspectRatio: 1, width: '100%' },
  image: { width: '100%', height: '100%' },
  slide: { height: '100%' },
  videoSlide: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  count: { position: 'absolute', right: 8, top: 8, pointerEvents: 'none', fontFamily: font, color: '#FFFFFF', fontSize: 11, fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.55)', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 6, pointerEvents: 'none', flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { width: 14, backgroundColor: '#FFFFFF' },
});
