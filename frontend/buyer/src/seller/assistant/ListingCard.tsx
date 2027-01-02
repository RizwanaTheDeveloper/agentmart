// A listing that Airaa found, shown as a card under its answer. Only the seller's own listings can be opened; the others are labelled.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, themed } from '../../theme';
import { money, ui, type Lang } from './copy';

export type BotListing = { id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; bedrooms?: number; photo?: string };

export default function ListingCard({ listing: p, lang, own, onOpen }: { listing: BotListing; lang: Lang; own: boolean; onOpen?: () => void }) {
  const copy = ui[lang];
  const body = <>
    {p.photo ? <Image source={{ uri: p.photo }} style={s.photo} /> : <View style={[s.photo, s.noPhoto]}><Ionicons name="home-outline" size={22} color={colors.green} /></View>}
    <View style={s.copy}>
      <Text numberOfLines={1} style={s.title}>{p.title}</Text>
      <Text numberOfLines={1} style={s.meta}>{[p.bedrooms ? `${p.bedrooms} BHK` : '', p.type, `${p.area} ${p.unit}`].filter(Boolean).join(' · ')}</Text>
      <Text numberOfLines={1} style={s.meta}>{[p.locality, p.city].filter(Boolean).join(', ')}</Text>
      {!own && <Text style={s.other}>{copy.other}</Text>}
    </View>
    <Text style={s.price}>{money(p.price, lang)}{p.purpose === 'Rent' ? copy.month : ''}</Text>
  </>;
  if (!onOpen) return <View style={s.card}>{body}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}. ${copy.openListing}`} onPress={onOpen} style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}>{body}</Pressable>;
}

const s = themed(() => StyleSheet.create({
  card: { width: '92%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  photo: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.soft },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.ink, opacity: 0.8 },
  other: { fontSize: 12, color: colors.muted },
  price: { fontSize: 15, fontWeight: '700', color: colors.green },
}));
