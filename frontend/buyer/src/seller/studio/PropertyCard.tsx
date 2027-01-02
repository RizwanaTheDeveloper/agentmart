// A property as a card, as on the web's Overview: the first photo (or a soft placeholder), the type and purpose, the title, the place,
// the area and BHK or facing as chips, the views and enquiries, then the price and the listing status.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, View, type ViewStyle } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, isDarkTheme } from '../../theme';
import { money } from '../../components';
import { st } from './styles';
import { Badge } from './common';
import { badgeFor, photoOf, type Item } from './property-view';

// compact is the two-to-a-row phone card: a shorter photo and tighter padding, as the Next app's phone grid.
export function PropertyCard({ property: p, enquiries, onPress, style, compact }: { property: Item; enquiries: number; onPress: () => void; style?: ViewStyle; compact?: boolean }) {
  const photo = photoOf(p);
  const dark = isDarkTheme();
  const chips = [p.area ? `${Number(p.area).toLocaleString('en-IN')} ${p.unit || ''}`.trim() : '', p.bhk ? `${p.bhk} BHK` : p.facing || p.status].filter(Boolean);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${p.title}`} onPress={onPress}
    style={({ pressed }) => [{ backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.outline, overflow: 'hidden', shadowColor: colors.green, shadowOpacity: dark ? 0 : 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3 }, style, pressed && { opacity: 0.9 }]}>
    {photo
      ? <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={{ width: '100%', height: compact ? 128 : 160, backgroundColor: colors.soft }} resizeMode="cover" />
      : <View style={{ height: 120, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="business-outline" size={40} color={colors.green} /></View>}
    <View style={{ padding: compact ? 10 : 14, gap: compact ? 5 : 7 }}>
      <View style={st.between}>
        <Text style={[st.caption, { color: colors.green, fontWeight: '700' }]}>{p.type} / {p.purpose}</Text>
        <Badge label={badgeFor(p)} />
      </View>
      <Text style={[st.subheading, { fontSize: compact ? 14 : 16 }]} numberOfLines={2}>{p.title}</Text>
      <View style={st.row}><Ionicons name="location-outline" size={14} color={colors.muted} /><Text style={st.muted} numberOfLines={1}>{[p.village, p.city].filter(Boolean).join(', ')}</Text></View>
      {!!chips.length && <View style={st.wrap}>
        {chips.map(chip => <View key={chip} style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: dark ? colors.soft : colors.sage }}>
          <Text style={[st.caption, { color: colors.ink, fontWeight: '600' }]}>{chip}</Text>
        </View>)}
      </View>}
      {p.published && <View style={st.row}>
        <Ionicons name="eye-outline" size={15} color={colors.muted} /><Text style={st.caption}>{Number(p.views) || 0} views</Text>
        <Ionicons name="chatbubble-outline" size={14} color={colors.muted} /><Text style={st.caption}>{enquiries} {enquiries === 1 ? 'enquiry' : 'enquiries'}</Text>
      </View>}
      <View style={[st.between, { marginTop: 2 }]}>
        <Text style={{ color: colors.green, fontSize: 18, fontWeight: '800' }}>{money(Number(p.price) || 0)}{p.purpose === 'Rent' ? <Text style={st.caption}> / month</Text> : null}</Text>
      </View>
    </View>
  </Pressable>;
}
