import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Image, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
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
  // On the property page a tap on a photo opens it full screen; swipe between photos, tap the X to close.
  const [viewing, setViewing] = useState<number | null>(null);
  // The photo currently on screen in the viewer, updated as the buyer swipes (drives the 1 / 6 counter).
  const [shown, setShown] = useState(0);
  const screen = useWindowDimensions();
  // On the property page the photos can slide by themselves: every few seconds, looping, paused while the buyer swipes or watches the video.
  // The play/pause button turns it off. Phones set to reduce motion start with it off.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null), holdUntil = useRef(0), at = useRef(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => { at.current = index; }, [index]);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(on => { if (on) setAuto(false); }).catch(() => undefined); }, []);
  useEffect(() => {
    if (!playHere || !auto || !width || count < 2 || playing || viewing !== null) return;
    const timer = setInterval(() => {
      if (Date.now() < holdUntil.current) return;
      const next = (at.current + 1) % count;
      scroll.current?.scrollTo({ x: next * width, animated: next !== 0 });
      at.current = next; setIndex(next);
    }, 3000);
    return () => clearInterval(timer);
  }, [playHere, auto, width, count, playing, viewing]);
  const label = `${t('View')} ${p.title}`;
  const slide = (key: string, body: ReactNode, press: () => void, name: string) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={name} onPress={press} style={{ width, height: '100%' }}>{body}</Pressable>;
  const onEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => { if (width) setIndex(Math.max(0, Math.min(count - 1, Math.round(event.nativeEvent.contentOffset.x / width)))); };
  const openPhoto = (i: number) => { if (playHere) setViewing(i); else onPress(); };
  const viewer = playHere ? <Modal visible={viewing !== null} transparent animationType="fade" onRequestClose={() => setViewing(null)} onShow={() => setShown(viewing ?? 0)}>
    <View style={st.viewer}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (viewing ?? 0) * screen.width, y: 0 }} onScroll={event => setShown(Math.round(event.nativeEvent.contentOffset.x / screen.width))} onMomentumScrollEnd={event => setShown(Math.round(event.nativeEvent.contentOffset.x / screen.width))} scrollEventThrottle={16} style={st.fill}>
        {photos.map((uri, i) => <View key={i} style={{ width: screen.width, height: screen.height, justifyContent: 'center' }}><Image source={{ uri }} accessibilityLabel={`${p.title} ${i + 1}`} style={{ width: screen.width, height: screen.height }} resizeMode="contain" /></View>)}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Close photo')} onPress={() => setViewing(null)} hitSlop={10} style={st.viewerClose}><Ionicons name="close" size={22} color="#fff" /></Pressable>
      <View pointerEvents="none" style={st.viewerCounter}><Text style={st.counterText}>{shown + 1} / {photos.length}</Text></View>
    </View>
  </Modal> : null;
  if (count < 2) return <View style={st.fill}><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={video && !photos.length && playHere ? () => setPlaying(true) : playHere && photos[0] ? () => setViewing(0) : onPress} style={st.fill}>{photos[0] ? <Image source={{ uri: photos[0] }} accessibilityLabel={p.title} style={st.fill} resizeMode="cover" /> : fallback}{video && !photos.length ? <View style={st.shade}><View style={st.play}><Ionicons name="play" size={22} color="#fff" /></View></View> : null}</Pressable>{overlay ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{overlay}</View> : null}{playHere && <VideoPlayerModal url={playing ? video || null : null} title={p.title} onClose={() => setPlaying(false)} />}{viewer}</View>;
  return <View style={st.fill} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {width > 0 && <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} nestedScrollEnabled onScrollBeginDrag={() => { holdUntil.current = Date.now() + 6000; }} onScroll={onEnd} onMomentumScrollEnd={onEnd} scrollEventThrottle={16} style={st.fill} accessibilityLabel={t('Property photos and video')}>
      {photos.map((uri, i) => slide(`p${i}`, <Image source={{ uri }} accessibilityLabel={`${p.title} ${i + 1}`} style={st.fill} resizeMode="cover" />, () => openPhoto(i), `${label}, ${t('photo')} ${i + 1} / ${count}`))}
      {video ? slide('video', <>{photos.length || p.videoPoster ? <Image source={{ uri: p.videoPoster || photos[0] }} style={st.fill} resizeMode="cover" /> : <View style={[st.fill, { backgroundColor: '#1c1730' }]} />}<View style={st.shade}><View style={st.play}><Ionicons name="play" size={22} color="#fff" /></View></View></>, playHere ? () => setPlaying(true) : onPress, `${t('Watch video')}: ${p.title}`) : null}
    </ScrollView>}
    {overlay ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{overlay}</View> : null}
    {playHere && <Pressable accessibilityRole="button" accessibilityLabel={auto ? t('Pause automatic slide') : t('Play automatic slide')} accessibilityState={{ selected: auto }} hitSlop={8} onPress={() => setAuto(on => !on)} style={st.auto}><Ionicons name={auto ? 'pause' : 'play'} size={14} color="#fff" /></Pressable>}
    <View pointerEvents="none" style={st.counter}><Text style={st.counterText}>{index + 1}/{count}</Text></View>
    <View pointerEvents="none" style={st.dots}>{Array.from({ length: count }, (_, i) => <View key={i} style={[st.dot, i === index && st.dotOn]} />)}</View>
    {playHere && <VideoPlayerModal url={playing ? video || null : null} title={p.title} onClose={() => setPlaying(false)} />}
    {viewer}
  </View>;
}

const st = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.22)', alignItems: 'center', justifyContent: 'center' },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(101,52,220,0.9)', alignItems: 'center', justifyContent: 'center' },
  auto: { position: 'absolute', left: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', right: 8, top: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)' },
  counterText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { width: 14, backgroundColor: '#fff' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  viewerClose: { position: 'absolute', right: 14, top: 40, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  viewerCounter: { position: 'absolute', left: 0, right: 0, bottom: 28, alignItems: 'center' },
});
