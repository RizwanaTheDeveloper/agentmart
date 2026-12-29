import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../../AppText';
import { t } from '../../i18n';
import { colors, themed } from '../../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={s.section}>
    <Text accessibilityRole="header" style={s.sectionTitle}>{t(title)}</Text>
    <View style={s.card}>{children}</View>
  </View>;
}

// One tappable (or display-only) settings row. right replaces the default chevron / value area (for example a Switch).
export function Row({ icon, label, caption, value, onPress, right, danger }: { icon: IconName; label: string; caption?: string; value?: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  const body = <>
    <View style={[s.rowIcon, danger && s.rowIconDanger]}><Ionicons name={icon} size={19} color={danger ? colors.danger : colors.green} /></View>
    <View style={s.rowBody}>
      <Text style={[s.rowLabel, danger && { color: colors.danger }]}>{t(label)}</Text>
      {!!caption && <Text style={s.rowCaption}>{t(caption)}</Text>}
    </View>
    {right ?? <>
      {!!value && <Text numberOfLines={1} style={s.rowValue}>{value}</Text>}
      {!!onPress && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </>}
  </>;
  if (onPress) return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} style={({ pressed }) => [s.row, pressed && s.pressed]}>{body}</Pressable>;
  return <View style={s.row}>{body}</View>;
}

export function Note({ text, error }: { text: string; error?: boolean }) {
  return <Text accessibilityRole={error ? 'alert' : undefined} style={[s.note, error && { color: colors.danger }]}>{t(text)}</Text>;
}

// A full-screen sub-page with a back arrow, like the buyer's Settings sheets.
export function SheetPage({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
    <SafeAreaProvider>
      <SafeAreaView style={s.page} edges={['top', 'bottom', 'left', 'right']}>
        <View style={s.pageHead}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onClose} hitSlop={10} style={s.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
          <Text accessibilityRole="header" numberOfLines={1} style={s.pageTitle}>{t(title)}</Text>
        </View>
        <ScrollView contentContainerStyle={s.pageBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}

// A centred confirmation card (sign out, delete account). danger is the red button; cancel closes without doing anything.
export function ConfirmDialog({ title, text, confirmLabel, onConfirm, onCancel, busy, confirmDisabled, children, style }: { title: string; text?: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; busy?: boolean; confirmDisabled?: boolean; children?: ReactNode; style?: ViewStyle }) {
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
    <View style={s.backdrop}>
      <Pressable accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onCancel} />
      <View accessibilityViewIsModal style={[s.dialog, style]}>
        <Text accessibilityRole="header" style={s.dialogTitle}>{t(title)}</Text>
        {!!text && <Text style={s.dialogText}>{t(text)}</Text>}
        {children}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy || !!confirmDisabled }} disabled={busy || confirmDisabled} onPress={onConfirm} style={({ pressed }) => [s.dialogDanger, pressed && s.pressed, (busy || confirmDisabled) && s.disabled]}><Text style={s.dialogDangerText}>{t(confirmLabel)}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={({ pressed }) => [s.dialogCancel, pressed && s.pressed]}><Text style={s.dialogCancelText}>{t('Cancel')}</Text></Pressable>
      </View>
    </View>
  </Modal>;
}

export const s = themed(() => StyleSheet.create({
  section: { gap: 8, marginBottom: 18 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage },
  rowIconDanger: { backgroundColor: 'rgba(179,38,30,0.12)' },
  rowBody: { flex: 1, gap: 2 },
  rowLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  rowCaption: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  rowValue: { maxWidth: '40%', color: colors.muted, fontSize: 14 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
  page: { flex: 1, backgroundColor: colors.background },
  pageHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink },
  pageBody: { padding: 16, gap: 14, paddingBottom: 40 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,12,40,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: 22, padding: 22, gap: 12 },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  dialogText: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  dialogDanger: { minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B3261E', marginTop: 4 },
  dialogDangerText: { color: 'white', fontSize: 16, fontWeight: '700' },
  dialogCancel: { minHeight: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage },
  dialogCancelText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
}));
