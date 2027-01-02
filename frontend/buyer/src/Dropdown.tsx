import { gradients } from './palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, styles as s, themed } from './theme';
import { storedTranslation, t } from './i18n';

export type Option = { label: string; value: string };
// Adds a "Custom" row that lets the person type their own number. preview turns the typed amount into a friendly label.
export type CustomEntry = { placeholder: string; preview?: (amount: number) => string };

// A labelled drop-down: tap the field, choose one option from the list. Works the same on web, Android and iOS.
// searchable puts a search box at the top of the list; the first option (e.g. "All") always stays visible below it.
// soft: a lavender pill field and a rounded list whose chosen row is tinted (used by the Filters sheet).
export default function Dropdown({ title, options, value, onChange, inline, custom, searchable, compact, labelStyle, hideLabel, soft, shownNode, small, placeholder, faint, fieldStyle }: { title: string; options: Option[]; value: string; onChange: (next: string) => void; inline?: boolean; custom?: CustomEntry; searchable?: boolean; compact?: boolean; labelStyle?: object; hideLabel?: boolean; soft?: boolean; shownNode?: (option: Option) => ReactNode; small?: boolean; placeholder?: string; fieldStyle?: StyleProp<ViewStyle>; faint?: string }) {
  const [open, setOpen] = useState(false), [editing, setEditing] = useState(false), [text, setText] = useState(''), [query, setQuery] = useState('');
  const current = options.find(option => option.value === value);
  const needle = query.trim().toLowerCase();
  const shown = needle ? options.filter((option, index) => index === 0 || option.label.toLowerCase().includes(needle) || (storedTranslation(option.label) ?? '').toLowerCase().includes(needle)) : options;
  const close = () => { setOpen(false); setEditing(false); setText(''); setQuery(''); };
  const choose = (next: string) => { close(); if (next !== value) onChange(next); };
  const amount = Number(text) || 0;
  const applyCustom = () => { if (amount > 0) choose(String(amount)); };
  return <View style={[st.wrap, compact && { flexGrow: 0, flexBasis: 'auto' }, inline && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '24%', minWidth: 0, overflow: 'hidden' }]}>
    {!hideLabel && <Text numberOfLines={1} style={[s.filterLabel, { fontSize: inline ? 11 : 12, marginBottom: 3 }, labelStyle]}>{title}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={t('{title}: {v1}. Change', { title, v1: current?.label ?? value })} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={[st.field, small && st.smallField, fieldStyle, soft && st.softField, soft && open && st.softFieldOpen]}>
      {current && shownNode ? shownNode(current) : <Text numberOfLines={1} style={[st.value, soft && st.softValue, !current && !value && { color: colors.muted, fontWeight: '400' }, !!faint && { color: faint, fontWeight: '400' }]}>{current?.label ?? (value || placeholder)}</Text>}
      <Ionicons name="chevron-down" size={small ? 15 : 18} color={soft ? colors.green : colors.muted} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <Pressable accessibilityLabel={t('Close list')} style={st.backdrop} onPress={close}>
        <Pressable accessible={false} style={[st.sheet, soft && st.softSheet]}>
          <View style={st.sheetHead}>
            <Text numberOfLines={1} style={[st.sheetTitle, { flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Close list')} onPress={close} hitSlop={10} style={st.closeBtn}><Ionicons name="close" size={22} color={colors.ink} /></Pressable>
          </View>
          {searchable && <View style={st.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.muted} />
            <TextInput accessibilityLabel={t('Search {title}', { title })} placeholder={t('Search')} placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" style={st.searchInput} />
            {query ? <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => setQuery('')} hitSlop={8}><Ionicons name="close" size={18} color={colors.muted} /></Pressable> : null}
          </View>}
          <ScrollView keyboardShouldPersistTaps="handled">
            {shown.map(option => {
              const selected = option.value === value;
              return <Pressable key={option.value} accessibilityRole="menuitem" accessibilityState={{ selected }} onPress={() => choose(option.value)} style={[st.option, selected && st.optionOn, soft && st.softOption, soft && selected && st.softOptionOn]}>
                <Text style={[st.optionText, selected && st.optionTextOn]}>{option.label}</Text>
                {selected && (soft ? <View style={st.softCheck}><Ionicons name="checkmark" size={15} color="white" /></View> : <Ionicons name="checkmark" size={20} color={colors.green} />)}
              </Pressable>;
            })}
            {needle && shown.length <= 1 ? <Text style={st.customPreview}>{t('No matches for “{query}”', { query: query.trim() })}</Text> : null}
            {custom && (editing
              ? <View style={st.customBox}>
                  <TextInput autoFocus accessibilityLabel={t('Custom {title}', { title })} keyboardType="number-pad" placeholder={custom.placeholder && t(custom.placeholder)} placeholderTextColor={colors.muted} value={text} onChangeText={next => setText(next.replace(/\D/g, ''))} onSubmitEditing={applyCustom} returnKeyType="done" style={st.customInput} />
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: !amount }} disabled={!amount} onPress={applyCustom} style={[st.customApply, !amount && { opacity: 0.5 }]}><Text style={st.customApplyText}>{t('Apply')}</Text></Pressable>
                </View>
              : <Pressable accessibilityRole="menuitem" onPress={() => setEditing(true)} style={st.option}>
                  <Text style={st.optionText}>{t('Custom')}</Text>
                  <Ionicons name="create-outline" size={20} color={colors.muted} />
                </Pressable>)}
            {custom?.preview && editing && amount > 0 ? <Text style={st.customPreview}>{t('Up to {amount}', { amount: custom.preview(amount) })}</Text> : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  </View>;
}

const st = themed(() => StyleSheet.create({
  wrap: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 38, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  smallField: { minHeight: 34, gap: 6, paddingHorizontal: 8, borderRadius: 10 },
  value: { flex: 1, fontSize: 14, color: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(7,23,71,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 420, maxHeight: '70%', backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 8, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { color: colors.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.5, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, paddingHorizontal: 18 },
  optionOn: { backgroundColor: colors.soft },
  optionText: { flex: 1, fontSize: 16, color: colors.ink },
  optionTextOn: { color: colors.green, fontWeight: '700' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginBottom: 8, paddingHorizontal: 12, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 6 },
  customBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 8 },
  customInput: { flex: 1, minHeight: 44, paddingHorizontal: 12, fontSize: 16, color: colors.ink, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  customApply: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  customApplyText: { color: 'white', fontSize: 15, fontWeight: '700' },
  customPreview: { color: colors.muted, fontSize: 13, paddingHorizontal: 18, paddingBottom: 8 },
  softField: { minHeight: 44, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft },
  softFieldOpen: { borderColor: colors.green },
  softValue: { fontWeight: '600', color: colors.ink },
  softSheet: { borderRadius: 24, paddingVertical: 10, paddingHorizontal: 4, boxShadow: '0 18px 40px -14px rgba(101,52,220,0.45)' },
  softOption: { marginHorizontal: 6, borderRadius: 14, paddingHorizontal: 14 },
  softOptionOn: { backgroundColor: 'transparent', backgroundImage: gradients.soft },
  softCheck: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary },
}));
