// Small pieces every Seller Studio screen uses: full-screen sheets, buttons, labelled inputs, pills, badges and a toast.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../../AppText';
import { colors, isDarkTheme } from '../../theme';
import { st } from './styles';
import type { IconName } from './model';

// A full-screen sheet for a property, a chat, a form. The phone's back gesture closes it.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <SafeAreaView style={st.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={st.sheetHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={st.iconButton} hitSlop={8}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
        <Text style={st.sheetTitle} numberOfLines={1}>{title}</Text>
      </View>
      {children}
    </SafeAreaView>
  </Modal>;
}

// A bottom message that hides itself after a few seconds, like the web studio's toast.
export function Toast({ message, onHide }: { message: string; onHide: () => void }) {
  useEffect(() => { const timer = setTimeout(onHide, 4500); return () => clearTimeout(timer); }, [message, onHide]);
  return <Pressable accessibilityRole="alert" onPress={onHide} style={st.toast}>
    <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
    <Text style={st.toastText}>{message}</Text>
  </Pressable>;
}

export function Button({ label, onPress, icon, disabled, variant = 'primary' }: { label: string; onPress: () => void; icon?: IconName; disabled?: boolean; variant?: 'primary' | 'ghost' | 'danger' }) {
  const primary = variant === 'primary';
  const color = primary ? colors.onPrimary : variant === 'danger' ? colors.danger : colors.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [primary ? st.button : st.ghost, variant === 'danger' && st.danger, disabled && st.disabled, pressed && { opacity: 0.85 }]}>
    {icon && <Ionicons name={icon} size={17} color={color} />}
    <Text style={primary ? st.buttonText : variant === 'danger' ? [st.ghostText, st.dangerText] : st.ghostText}>{label}</Text>
  </Pressable>;
}

export function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, maxLength, editable = true }: {
  label: string; value: string; onChangeText: (next: string) => void; placeholder?: string; multiline?: boolean;
  keyboardType?: KeyboardTypeOptions; maxLength?: number; editable?: boolean;
}) {
  return <View style={{ gap: 6 }}>
    <Text style={st.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted}
      multiline={multiline} keyboardType={keyboardType} maxLength={maxLength} editable={editable} autoCapitalize="sentences"
      style={[st.input, multiline && st.multiline, !editable && st.disabled]} />
  </View>;
}

// A row of pills: the selected one is filled. Scrolls sideways when there are many.
export function Pills<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string; count?: number; icon?: IconName }[]; value: T; onChange: (next: T) => void; label: string }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabsRow} accessibilityLabel={label}>
    {options.map(option => {
      const on = option.value === value;
      return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(option.value)}
        style={[st.tab, { backgroundColor: on ? colors.green : colors.surface, borderWidth: on ? 0 : 1, borderColor: colors.line }]}>
        {option.icon && <Ionicons name={option.icon} size={15} color={on ? colors.onPrimary : colors.muted} />}
        <Text style={[st.tabText, on && st.tabTextOn]}>{option.label}</Text>
        {option.count !== undefined && <Text style={[st.caption, on && { color: colors.onPrimary }]}>{option.count}</Text>}
      </Pressable>;
    })}
  </ScrollView>;
}

// tone "warn" is the web's orange follow-up badge.
export function Badge({ label, live, tone }: { label: string; live?: boolean; tone?: 'warn' }) {
  return <View style={[st.badge, live && st.badgeLive, tone === 'warn' && { backgroundColor: colors.amberTint }]}><Text style={[st.badgeText, live && st.badgeLiveText, tone === 'warn' && { color: colors.amber }]}>{label}</Text></View>;
}

export function Count({ value }: { value: number }) {
  return <View style={st.count}><Text style={st.countText}>{value > 99 ? '99+' : value}</Text></View>;
}

export function Avatar({ name }: { name: string }) {
  return <View style={st.avatar}><Text style={st.avatarText}>{(name || '?').slice(0, 1).toUpperCase()}</Text></View>;
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <View style={st.empty}>
    <Text style={st.emptyTitle}>{title}</Text>
    <Text style={st.emptyText}>{text}</Text>
    {action}
  </View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <View style={st.panel}>
    <View style={st.between}><Text style={st.subheading}>{title}</Text>{action}</View>
    {children}
  </View>;
}

// The web's overview tiles (cute-pages.css): a pastel gradient per tone, a white icon bubble, and a big number in the tone's colour.
const tones = () => ({
  violet: { tone: colors.green, tint: colors.tint, tint2: '#FBF8FF' },
  pink: { tone: colors.pink, tint: colors.pinkTint, tint2: '#FFF8FC' },
  sky: { tone: colors.sky, tint: colors.skyTint, tint2: '#F7FBFF' },
}) as const;
export type MetricTone = keyof ReturnType<typeof tones>;

export function Metric({ value, label, icon, tone = 'violet', onPress }: { value: string | number; label: string; note?: string; icon: IconName; tone?: MetricTone; onPress?: () => void }) {
  const t = tones()[tone];
  const dark = isDarkTheme();
  const body = <>
    {/* A soft bubble in the corner of each tile, as the web's cute-pages.css. */}
    <View pointerEvents="none" style={{ position: 'absolute', right: -22, top: -22, width: 74, height: 74, borderRadius: 37, backgroundColor: t.tone, opacity: 0.08 }} />
    <View style={[st.metricIcon, { backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={18} color={dark ? colors.green : t.tone} />
    </View>
    <Text style={[st.metricValue, { color: dark ? colors.green : t.tone }]}>{value}</Text>
    <Text style={st.metricLabel}>{label}</Text>
  </>;
  const shell = [st.metric, { backgroundColor: dark ? colors.surface : t.tint, borderColor: colors.outline }];
  return onPress
    ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [...shell, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}>{body}</Pressable>
    : <View style={shell}>{body}</View>;
}

// A labelled bar: how much of the total this row is.
// The web's mix bars: a coloured dot, the count in a tinted pill, and a tinted track with a filled part in the same colour.
export function Bar({ label, value, total, color = colors.green }: { label: string; value: number; total: number; color?: string }) {
  const width = total > 0 ? Math.round((value / total) * 100) : 0;
  return <View style={{ gap: 6 }}>
    <View style={st.between}>
      <View style={[st.row, { flex: 1 }]}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} /><Text style={st.body}>{label}</Text></View>
      <Text style={[st.subheading, { color, backgroundColor: colors.soft, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', fontSize: 13 }]}>{value}</Text>
    </View>
    <View style={[st.bar, { height: 10, borderRadius: 999, backgroundColor: colors.soft }]}><View style={[st.barFill, { width: `${width}%`, height: 10, borderRadius: 999, backgroundColor: color }]} /></View>
  </View>;
}

// A label and a value on one line, for property facts.
export function Fact({ label, value }: { label: string; value?: string | number | null }) {
  return <View style={[st.between, { alignItems: 'flex-start' }]}>
    <Text style={[st.caption, { flex: 1 }]}>{label}</Text>
    <Text style={[st.body, { flex: 1, textAlign: 'right', fontWeight: '600' }]}>{value === undefined || value === null || value === '' ? 'Not supplied' : String(value)}</Text>
  </View>;
}
