// A property as a card: first photo (or a plain placeholder), the title, where it is, the main facts, the price and the listing status.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { money } from '../../components';
import { st } from './styles';
import { Badge } from './common';
import { badgeFor, photoOf, type Item } from './property-view';

export function PropertyCard({ property: p, enquiries, onPress }: { property: Item; enquiries: number; onPress: () => void }) {
  const photo = photoOf(p);
  const facts = [p.area ? `${Number(p.area).toLocaleString('en-IN')} ${p.unit || ''}`.trim() : '', p.bhk ? `${p.bhk} BHK` : p.facing || p.status].filter(Boolean);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${p.title}`} onPress={onPress}
    style={({ pressed }) => [{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }, pressed && { opacity: 0.9 }]}>
    {photo
      ? <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={{ width: '100%', height: 170, backgroundColor: colors.soft }} resizeMode="cover" />
      : <View style={{ height: 120, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="business-outline" size={40} color={colors.green} /></View>}
    <View style={{ padding: 14, gap: 6 }}>
      <View style={st.between}>
        <Text style={st.caption}>{p.type} / {p.purpose}</Text>
        <Badge label={badgeFor(p)} />
      </View>
      <Text style={st.subheading} numberOfLines={2}>{p.title}</Text>
      <View style={st.row}><Ionicons name="location-outline" size={14} color={colors.muted} /><Text style={st.muted} numberOfLines={1}>{[p.village, p.city].filter(Boolean).join(', ')}</Text></View>
      {!!facts.length && <Text style={st.muted}>{facts.join('  ·  ')}</Text>}
      {p.published && <View style={st.row}>
        <Ionicons name="eye-outline" size={15} color={colors.muted} /><Text style={st.caption}>{Number(p.views) || 0} views</Text>
        <Ionicons name="chatbubble-outline" size={14} color={colors.muted} /><Text style={st.caption}>{enquiries} {enquiries === 1 ? 'enquiry' : 'enquiries'}</Text>
      </View>}
      <View style={[st.between, { marginTop: 2 }]}>
        <Text style={st.subheading}>{money(Number(p.price) || 0)}{p.purpose === 'Rent' ? <Text style={st.caption}> / month</Text> : null}</Text>
      </View>
    </View>
  </Pressable>;
}
