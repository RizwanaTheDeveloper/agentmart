import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { gradients } from './palette';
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

// Buy / Rent / Commercial / Agri land as one rounded switch: a purple bubble slides under the chosen side.
export function PurposeSwitch({ value, onChange }: { value: string; onChange: (next: PurposeChoice) => void }) {
  return <View accessibilityRole="tablist" style={st.switch}>
    {purposes.map(item => {
      const on = value === item.value;
      return <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(item.value)}
        style={({ pressed }) => [st.segment, on && st.thumbStatic, pressed && !on && { opacity: 0.7 }]}>
        <Ionicons name={on ? item.iconOn : item.icon} size={15} color={on ? '#fff' : colors.muted} />
        <Text numberOfLines={1} style={[st.segmentText, on && st.segmentTextOn]}>{t(item.label)}</Text>
      </Pressable>;
    })}
  </View>;
}

// A round, softly lifted icon button that sinks a little when pressed.
// "active" tints it to show that what it opens is in use (for example, the search box is open).
export function RoundButton({ icon, label, onPress, children, active }: { icon: IconName; label: string; onPress: () => void; children?: ReactNode; active?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={active === undefined ? undefined : { expanded: active }} {...{ title: label }} hitSlop={6} onPress={onPress}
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
  return <View style={[st.count, onReset && { paddingRight: 4 }]}>
    <View accessible accessibilityLabel={t(count === 1 ? '{count} property' : '{count} properties', { count })} style={st.countText}>
      <View style={st.countCircle}><Text style={st.countNumber}>{count.toLocaleString('en-IN')}</Text></View>
    </View>
    {onReset ? <Pressable accessibilityRole="button" accessibilityLabel={t('Reset filters')} {...{ title: t('Reset filters') }} hitSlop={8} onPress={reset}
      style={({ pressed }) => [st.reset, pressed && { transform: [{ scale: 0.88 }] }]}>
      <Animated.View style={{ transform: [{ rotate }] }}><Ionicons name="refresh" size={14} color={colors.green} /></Animated.View>
    </Pressable> : null}
  </View>;
}

const st = themed(() => StyleSheet.create({
  switch: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, padding: 3, gap: 2, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 3px 12px rgba(101,52,220,0.10)' },
  thumbStatic: { backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 3px 10px rgba(101,52,220,0.35)' },
  segment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexShrink: 0, gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 999 },
  segmentText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  segmentTextOn: { color: '#fff', fontWeight: '700' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 3px 12px rgba(101,52,220,0.10)' },
  roundActive: { backgroundColor: colors.soft, borderColor: colors.green },
  roundPressed: { backgroundColor: colors.soft, transform: [{ scale: 0.92 }] },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary, borderWidth: 2, borderColor: colors.surface },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 10 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'transparent', borderWidth: 0, justifyContent: 'center' },
  countText: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reset: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 1px 4px rgba(101,52,220,0.18)' },
  countCircle: { minWidth: 32, height: 32, borderRadius: 16, paddingHorizontal: 6, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  countNumber: { fontSize: 17, fontWeight: '900', color: '#7A3DD8', letterSpacing: 0.5, textShadowColor: 'rgba(201,35,195,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
}));
