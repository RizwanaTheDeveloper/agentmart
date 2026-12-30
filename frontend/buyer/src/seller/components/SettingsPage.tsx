// A Settings sub-page: a gradient bar with a back arrow over the content (Page in seller/app/seller-settings.tsx),
// and the pieces those pages are made of.
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { font, palettes } from '../lib/theme';

export type Theme = 'light' | 'dark';

export default function SettingsPage({ title, theme, back, onClose, children }: { title: string; theme: Theme; back: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const dark = theme === 'dark';
  return <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={[s.page, { backgroundColor: dark ? '#1B1520' : '#FDF0F8', backgroundImage: dark ? undefined : 'linear-gradient(180deg, #F6F0FF 0%, #FDF0F8 60%, #FFF6F0 100%)' }]}>
      <View style={[s.head, { paddingTop: insets.top, backgroundColor: '#6534DC', backgroundImage: dark ? 'linear-gradient(105deg, #7445BA, #A83CA4)' : 'linear-gradient(105deg, #6534DC, #C923C3)' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={back} onPress={onClose} style={s.back}><Feather name="arrow-left" size={22} color="#FFFFFF" /></Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={s.title}>{title}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 32 }]}>{children}</ScrollView>
    </View>
  </Modal>;
}

export function Card({ theme, children }: { theme: Theme; children: ReactNode }) {
  const c = palettes[theme];
  return <View style={[s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>{children}</View>;
}

export function Meta({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <Text style={[s.meta, { color: palettes[theme].muted }]}>{children}</Text>;
}

export function Problem({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <Text accessibilityRole="alert" style={[s.meta, { color: theme === 'dark' ? '#E58A7E' : '#B4473A' }]}>{children}</Text>;
}

export function Choice({ theme, label, caption, selected, first, onPress }: { theme: Theme; label: string; caption?: string; selected: boolean; first: boolean; onPress: () => void }) {
  const c = palettes[theme], soft = theme === 'dark' ? '#382A51' : '#EFE7FF';
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[s.row, !first && { borderTopWidth: 1, borderColor: c.line }, selected && { backgroundColor: soft }]}>
    <View style={s.rowBody}>
      <Text style={[s.rowText, { color: selected ? (theme === 'dark' ? '#C3AEFF' : '#6534DC') : c.ink }, selected && { fontWeight: '700' }]}>{label}</Text>
      {!!caption && <Text style={[s.rowSmall, { color: c.muted }]}>{caption}</Text>}
    </View>
    <View style={[s.radio, { borderColor: selected ? '#6534DC' : c.muted }]}>{selected && <View style={s.radioDot} />}</View>
  </Pressable>;
}

export function Field({ theme, label, children, ...input }: { theme: Theme; label: string; children?: ReactNode } & TextInputProps) {
  const c = palettes[theme];
  return <View style={s.field}>
    <Text style={[s.fieldLabel, { color: c.muted }]}>{label}</Text>
    <TextInput accessibilityLabel={label} autoCapitalize="none" {...input} style={[s.input, { color: c.ink, borderColor: c.line, backgroundColor: c.card }]} />
    {children}
  </View>;
}

export function Locked({ theme, label, value }: { theme: Theme; label: string; value: string }) {
  const c = palettes[theme];
  return <View style={s.field}>
    <Text style={[s.lockedLabel, { color: theme === 'dark' ? '#C3AEFF' : '#6534DC' }]}>{label.toUpperCase()}</Text>
    <View style={[s.locked, { backgroundColor: theme === 'dark' ? '#251D2D' : '#FFFFFF', borderColor: c.line, boxShadow: c.shadow }]}>
      <Text style={[s.lockedText, { color: c.ink }]}>{value}</Text><Feather name="lock" size={15} color="#C02B9E" />
    </View>
  </View>;
}

export function Action({ label, disabled, danger, onPress }: { label: string; disabled?: boolean; danger?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[s.action, { backgroundColor: danger ? '#B3261E' : '#6534DC', backgroundImage: danger ? undefined : 'linear-gradient(105deg, #6534DC, #C923C3)' }, disabled && { opacity: 0.5 }]}><Text style={s.actionText}>{label}</Text></Pressable>;
}

export function Empty({ theme, title, text }: { theme: Theme; title: string; text: string }) {
  const c = palettes[theme];
  return <Card theme={theme}><View style={s.empty}><Ionicons name="notifications-outline" size={26} color={c.muted} /><Text style={[s.rowText, { color: c.ink, fontWeight: '700' }]}>{title}</Text><Text style={[s.meta, { color: c.muted, textAlign: 'center' }]}>{text}</Text></View></Card>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, minHeight: 56 },
  back: { width: 44, height: 56, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: font, fontSize: 19, fontWeight: '700', color: '#FFFFFF' },
  body: { padding: 16, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  meta: { fontFamily: font, fontSize: 13, lineHeight: 19.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowText: { fontFamily: font, fontSize: 15, fontWeight: '600' },
  rowSmall: { fontFamily: font, fontSize: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#6534DC' },
  field: { gap: 4 },
  fieldLabel: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontFamily: font, fontSize: 15 },
  lockedLabel: { fontFamily: font, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.7, paddingLeft: 6 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingHorizontal: 16, borderWidth: 1, borderRadius: 18 },
  lockedText: { flex: 1, fontFamily: font, fontSize: 15, fontWeight: '600' },
  action: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: font, fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 20 },
});
