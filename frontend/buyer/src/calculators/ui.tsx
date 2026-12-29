import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { Chip, Primary } from '../components';
import { t } from '../i18n';
import { colors, gradients, themed } from '../theme';
import { areaUnits, parseNumber, type AreaUnitId } from '../../../shared/calculators-math';

// Shared pieces for the property calculators. Nothing here is saved: inputs live only while the screen is open.

// Reads a number field: returns the number, null when blank, or an error text (shown under the field).
export function read(text: string, label: string, options: { required?: boolean; positive?: boolean } = {}): { value: number | null; error: string } {
  const parsed = parseNumber(text);
  if ('error' in parsed) return { value: null, error: t(parsed.error) };
  if ('empty' in parsed) return { value: null, error: options.required ? t('Enter {name}.', { name: t(label).toLowerCase() }) : '' };
  if (options.positive && parsed.value <= 0) return { value: null, error: t('{name} must be greater than zero.', { name: t(label) }) };
  return { value: parsed.value, error: '' };
}

export function Field({ label, value, onChangeText, error, hint, suffix, keyboardType = 'decimal-pad' }: { label: string; value: string; onChangeText: (text: string) => void; error?: string; hint?: string; suffix?: string; keyboardType?: 'decimal-pad' | 'number-pad' | 'default' }) {
  return <View style={st.field}>
    <Text style={st.label}>{t(label)}</Text>
    <View style={[st.inputRow, !!error && st.inputError]}>
      <TextInput accessibilityLabel={t(label)} value={value} onChangeText={onChangeText} keyboardType={keyboardType} placeholder="0" placeholderTextColor={colors.muted} style={st.input} />
      {!!suffix && <Text style={st.suffix}>{suffix}</Text>}
    </View>
    {!!error && <Text accessibilityRole="alert" style={st.error}>{error}</Text>}
    {!error && !!hint && <Text style={st.hint}>{t(hint)}</Text>}
  </View>;
}

export function Segment<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (next: T) => void }) {
  return <View style={st.segment}>{options.map(option => <Chip key={option.value} small label={t(option.label)} active={option.value === value} onPress={() => onChange(option.value)} />)}</View>;
}

export function UnitChips({ value, onChange, label }: { value: AreaUnitId; onChange: (next: AreaUnitId) => void; label: string }) {
  return <View style={st.field}><Text style={st.label}>{t(label)}</Text><View style={st.segment}>{areaUnits.map(unit => <Chip key={unit.id} small label={t(unit.label)} active={unit.id === value} onPress={() => onChange(unit.id)} />)}</View></View>;
}

export function Actions({ onCalculate, onReset, calculateLabel = 'Calculate' }: { onCalculate?: () => void; onReset: () => void; calculateLabel?: string }) {
  return <View style={st.actions}>
    {onCalculate && <View style={{ flex: 1 }}><Primary label={t(calculateLabel)} onPress={onCalculate} /></View>}
    <Pressable accessibilityRole="button" accessibilityLabel={t('Reset')} onPress={onReset} style={st.reset}><Text style={st.resetText}>{t('Reset')}</Text></Pressable>
  </View>;
}

export type ResultRow = { label: string; value: string; strong?: boolean };
export function Results({ title, rows, notes, summary, children }: { title: string; rows: ResultRow[]; notes?: string[]; summary: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  // The notes are not drawn on screen, but go into the copied or shared text so the assumptions travel with the figures.
  const text = `${summary}\n\n${(notes || []).map(note => t(note)).join('\n')}`.trim();
  async function copy() {
    try { await (globalThis as { navigator?: { clipboard?: { writeText: (value: string) => Promise<void> } } }).navigator?.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { /* No clipboard on this device: Share below does the same job. */ }
  }
  const canCopy = !!(globalThis as { navigator?: { clipboard?: unknown } }).navigator?.clipboard;
  return <View style={st.results} accessibilityLiveRegion="polite">
    <View style={st.resultsHead}><View style={st.resultsSpark}><Ionicons name="sparkles" size={13} color="#fff" /></View><Text style={st.resultsTitle}>{t(title)}</Text></View>
    {rows.map(row => <View key={row.label} style={st.resultRow}><Text style={[st.resultLabel, row.strong && { fontWeight: '700', color: colors.ink }]}>{t(row.label)}</Text><Text style={[st.resultValue, row.strong && st.resultStrong]}>{row.value}</Text></View>)}
    {children}
    <View style={st.shareRow}>
      {canCopy && <Pressable accessibilityRole="button" onPress={() => void copy()} style={st.share}><Ionicons name="copy-outline" size={16} color={colors.green} /><Text style={st.shareText}>{copied ? t('Copied') : t('Copy result')}</Text></Pressable>}
      <Pressable accessibilityRole="button" onPress={() => void Share.share({ message: text }).catch(() => undefined)} style={st.share}><Ionicons name="share-outline" size={16} color={colors.green} /><Text style={st.shareText}>{t('Share')}</Text></Pressable>
    </View>
  </View>;
}

export const st = themed(() => StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted },
  inputRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, boxShadow: '0 4px 12px -10px rgba(101,52,220,0.5)' },
  inputError: { borderColor: '#c0392b' },
  input: { flex: 1, minWidth: 0, fontSize: 17, fontWeight: '600', color: colors.ink, paddingVertical: 8 },
  suffix: { fontSize: 13, color: colors.muted, marginLeft: 8 },
  error: { fontSize: 12, color: colors.danger },
  hint: { fontSize: 12, color: colors.muted },
  segment: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reset: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  resetText: { fontWeight: '700', color: colors.green },
  // Results: a soft gradient card with a sparkle title
  results: { gap: 10, backgroundColor: colors.soft, backgroundImage: gradients.soft, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: colors.line },
  resultsHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultsSpark: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary },
  resultsTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  resultLabel: { flex: 1, fontSize: 13, color: colors.muted },
  resultValue: { fontSize: 14, fontWeight: '600', color: colors.ink, textAlign: 'right', flexShrink: 1 },
  resultStrong: { fontSize: 24, fontWeight: '900', color: colors.green },
  note: { fontSize: 12, lineHeight: 17, color: colors.muted },
  shareRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.surface },
  shareText: { fontWeight: '700', color: colors.green, fontSize: 13 },
}));
