import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { t } from '../i18n';
import { colors, themed } from '../theme';
import { dim, type Floor, type Plan, type PlanInput, type Room } from './engine';
import { CuteHouse } from './HomeArt';
import { Banner, Bubble, Card, Facts, kit, tint, type Icon } from './ResultKit';

const sqft = (n: number) => `${Math.round(n).toLocaleString('en-IN')} sq ft`;
const isRoom = (r: Room) => r.kind !== 'open' && !r.outside;
export const countOf = (plan: Plan, kind: Room['kind']) => plan.floors.reduce((n, f) => n + f.rooms.filter(r => r.kind === kind).length, 0);

// The top of the Plan tab: what the plan is, and its cost, Vastu score and building time, each opening the tab that explains it.
export function PlanBanner({ title, sub, input, cost, vastu, months, onTab }: { title: string; sub: string; input: PlanInput; cost: string; vastu: string; months: number; onTab: (tab: number) => void }) {
  const go: [Icon, string, string, number][] = [['wallet-outline', cost, 'Total cost', 1], ['compass-outline', vastu, 'Vastu score', 2], ['time-outline', `${months} months`, 'Time to build', 1]];
  return <Banner>
    <View style={s.art}><CuteHouse ink="#D63ABD" floors={input.levels} width={104} /></View>
    <View style={{ gap: 4, paddingRight: 98, minHeight: 78, justifyContent: 'center' }}><Text style={kit.bannerTitle}>{title}</Text><Text style={kit.bannerText}>{sub}</Text></View>
    <View style={{ flexDirection: 'row', gap: 8 }}>{go.map(([icon, value, label, tab]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${t(label)}: ${t(value)}`} onPress={() => onTab(tab)} style={({ pressed }) => [s.glass, pressed && { opacity: 0.8 }]}><Ionicons name={icon} size={19} color="#fff" /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={s.glassValue}>{value}</Text><Text style={s.glassLabel}>{label}</Text></Pressable>)}</View>
  </Banner>;
}

export function PlanFacts({ plan }: { plan: Plan }) {
  const beds = countOf(plan, 'bed'), baths = countOf(plan, 'bath'), rooms = plan.floors.reduce((n, f) => n + f.rooms.filter(isRoom).length, 0);
  return <Facts items={[{ icon: 'map-outline', value: sqft(plan.plotArea), label: 'Your land' }, { icon: 'home-outline', value: sqft(plan.grossBuiltUp), label: plan.floors.length > 1 ? 'Built area, all floors' : 'Built area' },
    beds ? { icon: 'bed-outline', value: String(beds), label: 'Bedrooms' } : { icon: 'apps-outline', value: String(rooms), label: 'Rooms and spaces' }, { icon: 'water-outline', value: String(baths), label: 'Bathrooms' }]} />;
}

const LOOK: Record<Room['kind'], [Icon, number]> = { bed: ['bed-outline', 0], living: ['tv-outline', 1], bath: ['water-outline', 2], garden: ['leaf-outline', 3], kitchen: ['restaurant-outline', 4], pooja: ['flower-outline', 4], parking: ['car-outline', 3], stairs: ['trending-up-outline', 0], pool: ['water', 2], hall: ['film-outline', 1], unit: ['storefront-outline', 4], lift: ['swap-vertical-outline', 0], open: ['walk-outline', 3], room: ['cube-outline', 0] };
// Every room of the floor with its size, and how the floor is shared between rooms, passages and walls.
export function RoomList({ floor }: { floor: Floor }) {
  const parts: [string, number, string][] = [['Rooms', floor.area.usable, tint(0)[1]], ['Passages and stairs', floor.area.circulation, tint(4)[1]], ['Walls', floor.area.walls, colors.muted]];
  return <Card icon="apps-outline" k={1} title="Rooms and sizes" sub="Measured inside the walls">
    <View style={s.rooms}>{floor.rooms.filter(r => r.kind !== 'open').map(r => { const [icon, k] = /^(Dress|Walk-in)/.test(r.name) ? ['shirt-outline' as Icon, 1] : LOOK[r.kind]; return <View key={r.id} style={[s.room, { backgroundColor: tint(k)[0] }]}><View style={kit.row}><Ionicons name={icon} size={18} color={tint(k)[1]} /><Text style={[kit.label, kit.grow]}>{r.name}</Text></View><Text style={s.size}>{dim(r.inner.w, r.inner.h)}</Text><Text style={s.area}>{sqft(r.inner.w * r.inner.h)}</Text></View>; })}</View>
    <View style={kit.divider} />
    <Text style={kit.label}>How this floor is used</Text>
    <View style={s.split}>{parts.map(([label, n, color]) => <View key={label} style={{ flexGrow: Math.max(n, 0), flexBasis: 0, minWidth: 3, backgroundColor: color }} />)}</View>
    {parts.map(([label, n, color]) => <View key={label} style={kit.row}><View style={[s.dot, { backgroundColor: color }]} /><Text style={[kit.text, kit.grow]}>{label}</Text><Text style={kit.label}>{sqft(n)}</Text></View>)}
  </Card>;
}

// A big button with a picture, a title and one line that says what it does.
export function BigChoice({ icon, k, title, sub, onPress }: { icon: Icon; k: number; title: string; sub: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.choice, { backgroundColor: tint(k)[0] }, pressed && { opacity: 0.8 }]}><Bubble icon={icon} k={k} size={46} /><Text style={kit.h2}>{title}</Text><Text style={s.area}>{sub}</Text></Pressable>;
}

const s = themed(() => StyleSheet.create({
  art: { position: 'absolute', right: 10, top: 14 }, glass: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 11, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.17)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  glassValue: { color: '#fff', fontSize: 15.5, fontWeight: '800' }, glassLabel: { color: '#fff', fontSize: 11, textAlign: 'center' },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, room: { flexBasis: '45%', flexGrow: 1, minWidth: 0, padding: 12, borderRadius: 20, gap: 3 }, size: { fontSize: 14, fontWeight: '800', color: colors.ink }, area: { fontSize: 12, lineHeight: 17, color: colors.ink, opacity: 0.8 },
  split: { flexDirection: 'row', gap: 2, height: 12, borderRadius: 6, overflow: 'hidden' }, dot: { width: 10, height: 10, borderRadius: 5 },
  choice: { flex: 1, minWidth: 130, padding: 14, borderRadius: 22, gap: 6 },
}));
