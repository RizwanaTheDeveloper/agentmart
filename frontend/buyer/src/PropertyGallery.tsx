import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { AppText as Text } from './AppText';
import type { BuyerListing } from './data/listings';
import { t } from './i18n';
import VideoPlayerModal from './VideoPlayerModal';

// A property's pictures as slides you swipe sideways, with the video (if there is one) as the last slide, like a card after the photos.
// On a list card a tap opens the property. On the property page a tap on the video slide plays it (playHere).
// With one picture or none it looks and works like a single cover.
export default function PropertyGallery({ property: p, fallback, onPress, playHere, overlay }: { property: BuyerListing; fallback: ReactNode; onPress: () => void; playHere?: boolean; overlay?: ReactNode }) {
  const photos = p.photos?.length ? p.photos : p.photo ? [p.photo] : [];
  const video = p.video, count = photos.length + (video ? 1 : 0);
  const [width, setWidth] = useState(0), [index, setIndex] = useState(0), [playing, setPlaying] = useState(false);
  const label = `${t('View')} ${p.title}`;
  const slide = (key: string, body: ReactNode, press: () => void, name: string) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={name} onPress={press} style={{ width, height: '100%' }}>{body}</Pressable>;
  const onEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => { if (width) setIndex(Math.max(0, Math.min(count - 1, Math.round(event.nativeEvent.contentOffset.x / width)))); };
  if (count < 2) return <View style={st.fill}><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={video && !photos.length && playHere ? () => setPlaying(true) : onPress} style={st.fill}>{photos[0] ? <Image source={{ uri: photos[0] }} accessibilityLabel={p.title} style={st.fill} resizeMode="cover" /> : fallback}{video && !photos.length ? <View style={st.shade}><View style={st.play}><Ionicons name="play" size={22} color="#fff" /></View></View> : null}</Pressable>{overlay ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{overlay}</View> : null}{playHere && <VideoPlayerModal url={playing ? video || null : null} title={p.title} onClose={() => setPlaying(false)} />}</View>;
  return <View style={st.fill} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {width > 0 && <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} nestedScrollEnabled onMomentumScrollEnd={onEnd} scrollEventThrottle={16} style={st.fill} accessibilityLabel={t('Property photos and video')}>
      {photos.map((uri, i) => slide(`p${i}`, <Image source={{ uri }} accessibilityLabel={`${p.title} ${i + 1}`} style={st.fill} resizeMode="cover" />, onPress, `${label}, ${t('photo')} ${i + 1} / ${count}`))}
      {video ? slide('video', <>{photos.length || p.videoPoster ? <Image source={{ uri: p.videoPoster || photos[0] }} style={st.fill} resizeMode="cover" /> : <View style={[st.fill, { backgroundColor: '#1c1730' }]} />}<View style={st.shade}><View style={st.play}><Ionicons name="play" size={22} color="#fff" /></View></View></>, playHere ? () => setPlaying(true) : onPress, `${t('Watch video')}: ${p.title}`) : null}
    </ScrollView>}
    {overlay ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{overlay}</View> : null}
    <View pointerEvents="none" style={st.counter}><Text style={st.counterText}>{index + 1}/{count}</Text></View>
    <View pointerEvents="none" style={st.dots}>{Array.from({ length: count }, (_, i) => <View key={i} style={[st.dot, i === index && st.dotOn]} />)}</View>
    {playHere && <VideoPlayerModal url={playing ? video || null : null} title={p.title} onClose={() => setPlaying(false)} />}
  </View>;
}

const st = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.22)', alignItems: 'center', justifyContent: 'center' },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(101,52,220,0.9)', alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', right: 8, top: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)' },
  counterText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { width: 14, backgroundColor: '#fff' },
});
