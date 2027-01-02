import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { isDarkTheme } from '../palette';
import { colors, gradients, themed } from '../theme';

// The building blocks of a project's four tabs (Plan, Estimate, Vastu, Overview): a banner with the answer, picture tiles for the
// main facts, white cards, and folded cards for the details only some people need.
export type Icon = React.ComponentProps<typeof Ionicons>['name'];
// Soft pastel colours that cycle across tiles and icon bubbles: [background, icon].
export const tint = (k: number) => (isDarkTheme()
  ? [['#3A2C5C', '#C3AEFF'], ['#4A2443', '#F3A3E1'], ['#21354D', '#9CC8F7'], ['#1D3B30', '#86DDB5'], ['#45301E', '#F4B77E']]
  : [['#F3EDFF', '#6534DC'], ['#FDEEF7', '#C02B9E'], ['#EAF3FE', '#2468B4'], ['#E9F8F1', '#14774F'], ['#FFF3E6', '#AD5510']])[((k % 5) + 5) % 5];

export function Bubble({ icon, k, size = 42 }: { icon: Icon; k: number; size?: number }) {
  const [bg, ink] = tint(k);
  return <View style={{ width: size, height: size, borderRadius: size * 0.36, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}><Ionicons name={icon} size={size * 0.5} color={ink} /></View>;
}
export function Banner({ children }: { children: ReactNode }) {
  return <View style={kit.banner}><View style={kit.orbA} /><View style={kit.orbB} />{children}</View>;
}
export function Title({ icon, k, title, sub, end }: { icon: Icon; k: number; title: string; sub?: string; end?: ReactNode }) {
  return <View style={kit.head}><Bubble icon={icon} k={k} /><View style={kit.grow}><Text accessibilityRole="header" style={kit.h2}>{title}</Text>{sub ? <Text style={kit.note}>{sub}</Text> : null}</View>{end}</View>;
}
export function Card({ icon, k, title, sub, end, children }: { icon: Icon; k: number; title: string; sub?: string; end?: ReactNode; children: ReactNode }) {
  return <View style={kit.card}><Title icon={icon} k={k} title={title} sub={sub} end={end} />{children}</View>;
}
// A card that shows only its title until it is pressed.
export function Fold({ icon, k, title, sub, children }: { icon: Icon; k: number; title: string; sub?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View style={kit.card}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}><Title icon={icon} k={k} title={title} sub={sub} end={<View style={kit.round}><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.green} /></View>} /></Pressable>{open ? children : null}</View>;
}
// Facts as picture tiles, two in a row. Texts are translated by the Text component.
export function Facts({ items }: { items: { icon: Icon; value: string; label: string }[] }) {
  return <View style={kit.facts}>{items.map(({ icon, value, label }, k) => <View key={label} style={kit.fact}><Bubble icon={icon} k={k} size={38} /><View style={kit.grow}><Text style={kit.factValue}>{value}</Text><Text style={kit.note}>{label}</Text></View></View>)}</View>;
}
// A label on the left and its value on the right.
export function Line({ label, value, strong, icon, k = 0, hint }: { label: string; value: string; strong?: boolean; icon?: Icon; k?: number; hint?: string }) {
  return <View style={kit.line}>{icon ? <Bubble icon={icon} k={k} size={34} /> : null}<View style={kit.grow}><Text style={strong ? kit.h2 : kit.text}>{label}</Text>{hint ? <Text style={kit.note}>{hint}</Text> : null}</View><Text style={[strong ? kit.h2 : kit.label, strong && { color: colors.green }, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text></View>;
}
export function Note({ children, icon = 'information-circle-outline' }: { children: string; icon?: Icon }) {
  return <View style={kit.info}><Ionicons name={icon} size={18} color={colors.muted} /><Text style={[kit.note, kit.grow]}>{children}</Text></View>;
}

export const kit = themed(() => StyleSheet.create({
  banner: { padding: 20, borderRadius: 28, gap: 14, overflow: 'hidden', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 16px 36px -8px rgba(101,52,220,0.4)' },
  orbA: { position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.12)' }, orbB: { position: 'absolute', left: -50, bottom: -80, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.08)' },
  bannerLabel: { color: '#fff', fontSize: 13, fontWeight: '700' }, bannerValue: { color: '#fff', fontSize: 34, lineHeight: 42, fontWeight: '800' }, bannerTitle: { color: '#fff', fontSize: 22, lineHeight: 28, fontWeight: '800' }, bannerText: { color: '#fff', fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, gap: 14, borderWidth: 1, borderColor: colors.line, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 }, grow: { flex: 1, minWidth: 0 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h2: { fontSize: 17, fontWeight: '800', color: colors.ink }, label: { fontSize: 14, fontWeight: '700', color: colors.ink }, text: { fontSize: 13.5, lineHeight: 20, color: colors.ink }, note: { fontSize: 12, lineHeight: 17, color: colors.muted },
  round: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft, backgroundImage: gradients.soft },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, fact: { flexBasis: '45%', flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, factValue: { fontSize: 15.5, lineHeight: 21, fontWeight: '800', color: colors.ink },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 }, divider: { height: 1, backgroundColor: colors.line },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: colors.soft, backgroundImage: gradients.soft },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16, backgroundColor: '#fff' }, verdictText: { flex: 1, fontSize: 13.5, fontWeight: '800' },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.soft, backgroundImage: gradients.soft }, pillText: { fontSize: 12, fontWeight: '800', color: colors.green },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.soft },
}));
