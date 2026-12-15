import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { money } from './components';
import { t } from './i18n';
import type { BuyerListing } from './data/listings';
import VideoPlayerModal from './VideoPlayerModal';
import { colors, themed } from './theme';

// "Property videos": a row of video cards on Discover. Tap a card to watch the seller's short walkthrough.
export default function PropertyVideos({ properties }: { properties: BuyerListing[] }) {
  const [playing, setPlaying] = useState<BuyerListing | null>(null);
  const withVideo = properties.filter(p => p.video);
  if (!withVideo.length) return null;
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={st.heading}>{t('Property videos')}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
      {withVideo.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${t('Watch video')}: ${p.title}`} onPress={() => setPlaying(p)} style={st.card}>
        {p.videoPoster || p.photo ? <Image source={{ uri: p.videoPoster || p.photo }} style={st.poster} resizeMode="cover" /> : <View style={[st.poster, { backgroundColor: '#EFE7FB' }]} />}
        <View style={st.shade} />
        <View style={st.play}><Ionicons name="play" size={22} color="#fff" /></View>
        <View style={st.caption}><Text numberOfLines={1} style={st.title}>{p.title}</Text><Text numberOfLines={1} style={st.meta}>{money(p.price)} · {p.locality || p.city}</Text></View>
      </Pressable>)}
    </ScrollView>
    <VideoPlayerModal url={playing?.video || null} title={playing?.title || ''} onClose={() => setPlaying(null)} />
  </View>;
}

const st = themed(() => StyleSheet.create({
  heading: { fontSize: 16, fontWeight: '700', color: colors.ink },
  card: { width: 150, height: 230, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' },
  poster: { ...StyleSheet.absoluteFill },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.22)' },
  play: { position: 'absolute', top: '38%', alignSelf: 'center', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(101,52,220,0.9)', alignItems: 'center', justifyContent: 'center' },
  caption: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  title: { color: '#fff', fontWeight: '700', fontSize: 13 },
  meta: { color: '#fff', opacity: 0.9, fontSize: 12, marginTop: 2 },
}));

// Button on the property page that opens the same player.
export function WatchVideoButton({ property: p }: { property: BuyerListing }) {
  const [open, setOpen] = useState(false);
  if (!p.video) return null;
  return <>
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={bt.button}><Ionicons name="play-circle" size={20} color={colors.green} /><Text style={bt.text}>{t('Watch property video')}</Text></Pressable>
    <VideoPlayerModal url={open ? p.video || null : null} title={p.title} onClose={() => setOpen(false)} />
  </>;
}
const bt = themed(() => StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  text: { color: colors.green, fontWeight: '700', fontSize: 14 },
}));
