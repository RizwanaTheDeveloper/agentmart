// Property cards, two a row with advertisements between them, like PropertyCard in seller/app/ui.tsx.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import PropertyCover from './PropertyCover';
import SellerAd, { adAfter } from './SellerAd';
import { font, palettes } from '../lib/theme';

// Colours the property pages use.
export const extra = {
  light: { tag: '#F1EBFE', tagText: '#6534DC', location: '#8A8E93', chip: '#F4F1FB', chip2: '#FDEAF6', stat: '#716B82', rule: '#E9ECF0', price: '#6534DC', coverBack: '#F4EBFA', badgeText: '#4C5764', badgeBack: 'rgba(255,255,255,0.94)',
    green: ['#1F5F4B', '#E3F4EA', '#CFE3D8'], gray: ['#737A83', '#FDECF3', '#E5E7EA'], due: ['#78571F', '#FBF5E9', '#EEE2C9'], link: '#187D68', row: '#EFF0F2', small: '#868A8F', avatar: 'linear-gradient(135deg, #EFE7FE, #FDE8F6)', avatarText: '#6534DC', iconBack: '#FFFFFF' },
  dark: { tag: '#35244C', tagText: '#C9B5FF', location: '#8F729D', chip: '#3B2E42', chip2: '#49273B', stat: '#BCACC8', rule: '#374250', price: '#B9C6D4', coverBack: '#33243D', badgeText: '#A5AFBB', badgeBack: 'rgba(42,32,47,0.94)',
    green: ['#A5E1CE', '#19281F', '#344B3F'], gray: ['#8F959D', '#2C1C23', '#3C414A'], due: ['#DCC397', '#2B251B', '#4C4435'], link: '#AEBAC8', row: '#3E424C', small: '#91759F', avatar: 'linear-gradient(135deg, #3B2B58, #4C2649)', avatarText: '#E0B5E9', iconBack: '#3B2E42' },
};
type Theme = 'light' | 'dark';
type CardProps = { property: any; index: number; enquiryCount: number; newViews?: string; theme: Theme; t: (text: string) => string; money: (value: number) => string; address: (src: string) => string; onOpen: () => void };

function PropertyCard({ property: p, index: i, enquiryCount, newViews, theme, t, money, address, onOpen }: CardProps) {
  const c = palettes[theme], x = extra[theme];
  const badge = (label: string, [text, back, line]: string[]) => <Text style={[s.badge, { color: text, backgroundColor: back, borderColor: line }]}>{label}</Text>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${p.title}`} onPress={onOpen} style={[s.property, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={{ backgroundColor: x.coverBack }}><PropertyCover property={p} index={i} address={address} onOpen={onOpen}>
        <Text style={[s.coverBadge, { color: x.badgeText, backgroundColor: x.badgeBack }]}>{p.sample ? 'Sample · ' : ''}{t(p.published ? 'Published' : 'Private draft')}</Text>
      </PropertyCover></View>
      <View style={s.content}>
        <Text style={[s.tag, { color: x.tagText, backgroundColor: x.tag }]}>{t(p.type)} <Text style={{ color: c.pink }}>/</Text> {t(p.purpose)}</Text>
        <Text numberOfLines={2} style={[s.title, { color: c.ink }]}>{p.title}</Text>
        <View style={s.location}><Ionicons name="location-outline" size={13} color={c.pink} /><Text numberOfLines={1} ellipsizeMode="clip" style={[s.locationText, { color: x.location }]}>{p.village}, {p.city}</Text></View>
        <View style={s.facts}>
          <Text style={[s.chip, { color: c.ink, backgroundColor: x.chip }]}>{Number(p.area).toLocaleString('en-IN')} {p.unit}</Text>
          <Text style={[s.chip, { color: c.ink, backgroundColor: x.chip2 }]}>{p.bhk ? p.bhk + ' BHK' : t(p.facing || p.status)}</Text>
        </View>
        {p.published && <View style={s.cardStats}>{([['eye', Number(p.views) || 0], ['message-circle', enquiryCount], ['bookmark', Number(p.saves) || 0]] as const).map(([icon, value]) => <View key={icon} style={s.cardStat}><Feather name={icon} size={14} color={x.stat} /><Text style={[s.statText, { color: x.stat }]}>{value.toLocaleString('en-IN')}</Text></View>)}</View>}
        {!!newViews && <Text style={[s.statText, s.newViews, { color: c.pink }]}>{newViews}</Text>}
        <View style={[s.cardBottom, { borderColor: x.rule }]}>
          <Text style={[s.price, { color: x.price }]}>{money(p.price)}{p.purpose === 'Rent' && <Text style={[s.perMonth, { color: x.small }]}> / month</Text>}</Text>
          {badge(t(p.status), p.status === 'Available' ? x.green : x.gray)}
        </View>
      </View>
  </Pressable>;
}

type GridProps = { properties: any[]; enquiries: any[]; newViews: string[]; theme: Theme; t: (text: string) => string; money: (value: number) => string; origin: string; onOpen: (property: any, index: number) => void };

export default function PropertyGrid({ properties, enquiries, newViews, theme, t, money, origin, onOpen }: GridProps) {
  const address = (src: string) => src.startsWith('/') ? origin + src : src;
  const card = (p: any, i: number) => <PropertyCard key={p.id} property={p} index={i} enquiryCount={enquiries.filter(e => e.propertyId === p.id).length} newViews={newViews[i]} theme={theme} t={t} money={money} address={address} onOpen={() => onOpen(p, i)} />;
  // Two cards a row, with an advertisement after the positions the web page uses.
  const grid: React.ReactNode[] = [];
  for (let i = 0; i < properties.length; i += 2) {
    grid.push(<View key={'row' + i} style={s.gridRow}>{card(properties[i], i)}{properties[i + 1] ? card(properties[i + 1], i + 1) : <View style={s.spacer} />}</View>);
    for (const cards of [i + 1, i + 2]) { const ad = cards <= properties.length ? adAfter(cards) : -1; if (ad >= 0) grid.push(<SellerAd key={'ad' + cards} index={ad} origin={origin} theme={theme} t={t} />); }
  }
  return <View style={s.grid}>{grid}</View>;
}

const s = StyleSheet.create({
  grid: { gap: 5, marginBottom: 16 },
  gridRow: { flexDirection: 'row', gap: 5 },
  spacer: { flex: 1 },
  property: { flex: 1, borderWidth: 1, borderRadius: 24, overflow: 'hidden' },
  coverBadge: { position: 'absolute', pointerEvents: 'none', left: 9, top: 9, fontFamily: font, fontSize: 11, fontWeight: '700', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, overflow: 'hidden' },
  content: { padding: 8, paddingTop: 12, flex: 1 },
  tag: { alignSelf: 'flex-start', fontFamily: font, fontSize: 12, fontWeight: '700', paddingVertical: 2, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  title: { fontFamily: font, fontSize: 15, fontWeight: '800', lineHeight: 20, marginTop: 13, marginBottom: 9 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  locationText: { fontFamily: font, fontSize: 12, lineHeight: 18, flex: 1 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 10 },
  chip: { fontFamily: font, fontSize: 11, fontWeight: '600', paddingVertical: 3, paddingHorizontal: 7, borderRadius: 999, overflow: 'hidden' },
  cardStats: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 3, marginBottom: 7 },
  cardStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontFamily: font, fontSize: 11 },
  newViews: { fontWeight: '700', textAlign: 'center', marginTop: 2 },
  cardBottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: 'auto', paddingTop: 6, paddingBottom: 2, borderTopWidth: 1 },
  price: { fontFamily: font, fontSize: 14.04, fontWeight: '700' },
  perMonth: { fontSize: 10, fontWeight: '400' },
  badge: { fontFamily: font, fontSize: 11, fontWeight: '600', paddingVertical: 3, paddingHorizontal: 8, borderWidth: 1, borderRadius: 999, overflow: 'hidden' },
});
