import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { gradients, isDarkTheme } from './palette';
import { colors, themed } from './theme';
import { t } from './i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type PurposeChoice = 'All' | 'Sale' | 'Rent' | 'Commercial' | 'Agricultural';
const purposes: { value: PurposeChoice; label: string; icon: IconName; iconOn: IconName }[] = [
  { value: 'All', label: 'All', icon: 'apps-outline', iconOn: 'apps' },
  { value: 'Sale', label: 'Buy', icon: 'home-outline', iconOn: 'home' },
  { value: 'Rent', label: 'Rent', icon: 'key-outline', iconOn: 'key' },
  { value: 'Commercial', label: 'Commercial', icon: 'business-outline', iconOn: 'business' },
  { value: 'Agricultural', label: 'Agri land', icon: 'leaf-outline', iconOn: 'leaf' },
];

// Each choice's own pastel colour for its icon bubble: [bubble, icon].
const tints = (): Record<PurposeChoice, [string, string]> => isDarkTheme()
  ? { All: ['#3A2C5C', '#C3AEFF'], Sale: ['#4A2443', '#F3A3E1'], Rent: ['#21354D', '#9CC8F7'], Commercial: ['#45301E', '#F4B77E'], Agricultural: ['#1D3B30', '#86DDB5'] }
  : { All: ['#EFE7FF', '#6534DC'], Sale: ['#FDE7F5', '#C02B9E'], Rent: ['#E4F0FE', '#2F7BD6'], Commercial: ['#FFF0E0', '#D2731E'], Agricultural: ['#E3F7EE', '#1E9467'] };

// All / Buy / Rent / Commercial / Agri land as one rounded pill that stays in place and takes the free width of the row.
// Only the choices inside it scroll left and right; soft fades at its edges show there is more, and the chosen one slides into view.
export function PurposeSwitch({ value, onChange }: { value: string; onChange: (next: PurposeChoice) => void }) {
  const colours = tints();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null), spots = useRef<Record<string, number>>({});
  const [edges, setEdges] = useState({ left: false, right: false });
  const view = useRef({ x: 0, width: 0, content: 0 });
  const measure = () => { const v = view.current; setEdges(e => { const left = v.x > 2, right = v.x + v.width < v.content - 2; return e.left === left && e.right === right ? e : { left, right }; }); };
  useEffect(() => { const x = spots.current[value]; if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - 28), animated: true }); }, [value]);
  return <View accessibilityRole="tablist" style={st.switch}>
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32} contentContainerStyle={st.switchInner}
      onLayout={event => { view.current.width = event.nativeEvent.layout.width; measure(); }}
      onContentSizeChange={w => { view.current.content = w; measure(); }}
      onScroll={event => { view.current.x = event.nativeEvent.contentOffset.x; measure(); }}>
      {purposes.map(item => {
        const on = value === item.value, [tint, ink] = colours[item.value];
        return <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(item.value)}
          onLayout={event => { spots.current[item.value] = event.nativeEvent.layout.x; }}
          style={({ pressed }) => [st.segment, on && st.thumbStatic, pressed && { transform: [{ scale: 0.95 }] }]}>
          <View style={[st.segmentIcon, { backgroundColor: on ? 'rgba(255,255,255,0.24)' : tint }]}><Ionicons name={on ? item.iconOn : item.icon} size={13} color={on ? '#fff' : ink} /></View>
          <Text numberOfLines={1} style={[st.segmentText, on && st.segmentTextOn]}>{t(item.label)}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {edges.left && <View pointerEvents="none" style={[st.fade, st.fadeLeft]} />}
    {edges.right && <View pointerEvents="none" style={[st.fade, st.fadeRight]} />}
  </View>;
}

// A round, softly lifted icon button that sinks a little when pressed.
// "active" tints it to show that what it opens is in use (for example, the search box is open).
export function RoundButton({ icon, label, onPress, children, active }: { icon: IconName; label: string; onPress: () => void; children?: ReactNode; active?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} accessibilityState={active === undefined ? undefined : { expanded: active }} {...{ title: label }} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [st.round, active && st.roundActive, pressed && st.roundPressed]}>
    <Ionicons name={icon} size={19} color={colors.green} />
    {children}
  </Pressable>;
}

// The little number bubble on a round button (for example, how many filters are on).
export function CountBadge({ count }: { count: number }) {
  return count > 0 ? <View pointerEvents="none" style={st.badge}><Text style={st.badgeText}>{count}</Text></View> : null;
}

// How many properties match, as a soft pill. With onReset, a small reset button sits inside it and spins when tapped.
export function ResultCount({ count, onReset }: { count: number; onReset?: () => void }) {
  const [spin] = useState(() => new Animated.Value(0));
  function reset() {
    spin.setValue(0);
    Animated.timing(spin, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    onReset?.();
  }
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return <View style={st.count}>
    <View accessible accessibilityLabel={t(count === 1 ? '{count} property' : '{count} properties', { count })} style={st.countText}>
      <View style={st.countCircle}><Text numberOfLines={1} style={st.countNumber}>{count.toLocaleString('en-IN')}</Text></View>
    </View>
    {onReset ? <Pressable accessibilityRole="button" accessibilityLabel={t('Reset filters')} {...{ title: t('Reset filters') }} hitSlop={8} onPress={reset}
      style={({ pressed }) => [st.reset, pressed && { transform: [{ scale: 0.88 }] }]}>
      <Animated.View style={{ transform: [{ rotate }] }}><Ionicons name="refresh" size={14} color={colors.green} /></Animated.View>
    </Pressable> : null}
  </View>;
}

const st = themed(() => {
  const surface = colors.surface, line = isDarkTheme() ? colors.line : 'rgba(101,52,220,0.12)';
  return StyleSheet.create({
  // The purpose pill: fixed in the row, its choices scroll inside it
  switch: { flex: 1, minWidth: 0, height: 44, justifyContent: 'center', borderRadius: 999, overflow: 'hidden', backgroundColor: surface, borderWidth: 1, borderColor: line, boxShadow: '0 8px 20px -12px rgba(101,52,220,0.45)' },
  switchInner: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 3 },
  thumbStatic: { backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 6px 14px -6px rgba(101,52,220,0.7)' },
  segment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexShrink: 0, gap: 6, height: 36, paddingLeft: 4, paddingRight: 12, borderRadius: 999 },
  segmentIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  segmentTextOn: { color: '#fff', fontWeight: '800' },
  fade: { position: 'absolute', top: 0, bottom: 0, width: 22 },
  fadeLeft: { left: 0, backgroundImage: `linear-gradient(90deg, ${surface}, transparent)` },
  fadeRight: { right: 0, backgroundImage: `linear-gradient(270deg, ${surface}, transparent)` },
  // Round buttons
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: surface, borderWidth: 1, borderColor: line, boxShadow: '0 8px 18px -10px rgba(101,52,220,0.5)' },
  roundActive: { backgroundImage: gradients.soft, borderColor: colors.green },
  roundPressed: { backgroundColor: colors.soft, transform: [{ scale: 0.92 }] },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, borderWidth: 2, borderColor: surface },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 10 },
  // The count: a soft gradient bubble (reset button beside it while filters are on)
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, flexShrink: 0, borderRadius: 999, justifyContent: 'center' },
  countText: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reset: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: surface, borderWidth: 1, borderColor: line, boxShadow: '0 2px 6px rgba(101,52,220,0.18)' },
  countCircle: { minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: surface, borderWidth: 1, borderColor: line, boxShadow: '0 8px 18px -10px rgba(101,52,220,0.5)' },
  countNumber: { fontSize: 16, fontWeight: '900', color: colors.green },
  });
});
