import { gradients } from './palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Chip } from './components';
import Dropdown from './Dropdown';
import { MANDALS } from '../../shared/mandals';
import { OTHER_DISTRICTS } from '../../shared/districts';
import { INDIAN_STATES } from './planner/places';
import { colors, themed } from './theme';
import { t } from './i18n';
import {
  type PropertyFilters, emptyFilters, activeFilterCount, bhkOptions, bookingOptions, builderGradeOptions, categoryOptions, localityCategoryOptions,
  possessionOptions, priceSegmentOptions, ratingOptions, timelineOptions, typeOptions,
} from '../../shared/property-filters';

// Bottom bar of the filters sheet. It sits above the phone's navigation bar (the sheet is a separate window, so it reads its own inset).
function FooterBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[st.footer, { paddingBottom: 16 + insets.bottom }]}>{children}</View>;
}

// Whole filters sheet. The sheet is its own window drawn edge to edge, so it keeps clear of the status bar itself.
function SheetFrame({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[st.screen, { paddingTop: insets.top }]}>{children}</View>;
}

type Lists = { locations: { state: string; district: string; village?: string }[]; microMarkets: string[] };
const pick = (list: string[], none = 'Any') => [{ label: t(none), value: '' }, ...list.map(value => ({ label: t(value), value }))];

// "Filters" button plus a full-screen sheet holding every search filter. Changes apply when "Show results" is pressed.
export default function BuyerFilters({ value, onChange, lists, sort, onSort }: { value: PropertyFilters; onChange: (next: PropertyFilters) => void; lists: Lists; sort: string; onSort: (next: string) => void }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(value), [draftSort, setDraftSort] = useState(sort);
  const set = <K extends keyof PropertyFilters>(key: K, next: PropertyFilters[K]) => setDraft(old => ({ ...old, [key]: next }));
  const toggle = (key: 'types' | 'bhk' | 'categories', item: string) => set(key, draft[key].includes(item) ? draft[key].filter(x => x !== item) : [...draft[key], item]);
  const active = activeFilterCount(value) + (sort !== 'Recommended' ? 1 : 0);
  // Every state, plus any extra spelling used by a listing. Districts: those of the chosen state (all districts when none is chosen), plus any used by a listing.
  const states = [...new Set([...INDIAN_STATES, ...lists.locations.map(item => item.state).filter(Boolean)])].sort();
  const districts = [...new Set([...(draft.state ? (MANDALS[draft.state] ? Object.keys(MANDALS[draft.state]) : OTHER_DISTRICTS[draft.state] || []) : [...Object.values(MANDALS).flatMap(state => Object.keys(state)), ...Object.values(OTHER_DISTRICTS).flat()]), ...lists.locations.filter(item => !draft.state || item.state === draft.state).map(item => item.district).filter(Boolean)])].sort();
  // Villages that have properties, narrowed to the chosen state and district.
  const villages = [...new Set(lists.locations.filter(item => (!draft.state || item.state === draft.state) && (!draft.district || item.district === draft.district)).map(item => (item.village || '').trim()).filter(Boolean).map(name => name.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())))].sort((a, b) => a.localeCompare(b));
  const input = (key: keyof PropertyFilters, placeholder: string, numeric?: boolean) => <TextInput accessibilityLabel={t(placeholder)} placeholder={t(placeholder)} placeholderTextColor={colors.muted} value={String(draft[key])} onChangeText={next => set(key, (numeric ? next.replace(/[^\d.]/g, '') : next) as never)} keyboardType={numeric ? 'numeric' : 'default'} style={st.input} />;

  const chips = (key: 'types' | 'bhk' | 'categories', list: string[]) => <View style={st.wrap}>{list.map(item => <Chip small key={item} label={t(item)} active={draft[key].includes(item)} onPress={() => toggle(key, item)} />)}</View>;
  const single = (key: keyof PropertyFilters, title: string, list: string[], compact = true, more: { none?: string; searchable?: boolean } = {}) => <Dropdown compact={compact} searchable={more.searchable} title={t(title)} options={pick(list, more.none)} value={String(draft[key])} onChange={next => key === 'district' ? setDraft(old => ({ ...old, district: next, locality: '' })) : set(key, next as never)} />;
  const section = (title: string, body: React.ReactNode) => <View style={st.section}><Text style={st.sectionTitle}>{t(title)}</Text>{body}</View>;
  return <>
    {/* Only the icon shows; the name stays for screen readers and as the tooltip on computers, and a badge counts the filters in use. */}
    <Pressable accessibilityRole="button" accessibilityLabel={active ? `${t('More filters')} (${active})` : t('More filters')} {...{ title: t('More filters') }} hitSlop={6} onPress={() => { setDraft(value); setDraftSort(sort); setOpen(true); }} style={st.button}>
      <Ionicons name="options-outline" size={20} color={colors.green} />
      {active > 0 && <View style={st.badge}><Text style={st.badgeText}>{active}</Text></View>}
    </Pressable>
    <Modal visible={open} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
      <SafeAreaProvider>
      <SheetFrame>
        <View style={st.header}><Text accessibilityRole="header" style={st.headerText}>{t('Filters')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setOpen(false)} style={{ padding: 8 }}><Ionicons name="close" size={26} color={colors.ink} /></Pressable></View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          {section('Sort by', <Dropdown compact hideLabel title={t('Sort by')} options={['Recommended', 'Price: low', 'Price: high'].map(v => ({ label: t(v), value: v }))} value={draftSort} onChange={setDraftSort} />)}
          {section('Location', <View style={{ gap: 6 }}><Dropdown compact searchable title={t('State')} options={pick(states, 'Select state')} value={draft.state || ''} onChange={state => setDraft(old => ({ ...old, state, district: '', locality: '' }))} />{single('district', 'District', districts, true, { none: 'Select district', searchable: true })}{single('locality', 'Village', villages, true, { none: villages.length ? 'Select village' : 'No villages with properties here', searchable: true })}</View>)}

          {section('Property type', chips('types', typeOptions))}
          {section('BHK configuration', chips('bhk', bhkOptions))}
          {section('Budget (₹)', <View style={st.pair}>{input('minPrice', 'Minimum price', true)}{input('maxPrice', 'Maximum price', true)}</View>)}
          {section('Possession', <>{single('possession', 'Possession status', possessionOptions)}{single('timeline', 'Possession timeline', timelineOptions)}</>)}
          {section('Builder / developer', <>{input('builder', 'Search builder name')}{single('builderGrade', 'Builder grade', builderGradeOptions)}</>)}
          {section('Property categories', chips('categories', categoryOptions))}
          {section('Locality', <>{single('localityCategory', 'Locality category', localityCategoryOptions)}{lists.microMarkets.length > 0 && single('microMarket', 'Micro market', lists.microMarkets)}{single('rating', 'Locality rating', ratingOptions)}{single('priceSegment', 'Price segment', priceSegmentOptions)}</>)}
          {section('Property size (sq ft)', <View style={st.pair}>{input('minArea', 'Minimum area', true)}{input('maxArea', 'Maximum area', true)}</View>)}
          {section('New booking / resale', single('booking', 'Listing type', bookingOptions))}
        </ScrollView>
        <FooterBar>
          <Pressable accessibilityRole="button" onPress={() => { setDraft({ ...emptyFilters, search: value.search }); setDraftSort('Recommended'); }} style={st.clear}><Text style={st.clearText}>{t('Clear all')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => { onChange(draft); onSort(draftSort); setOpen(false); }} style={st.apply}><Text style={st.applyText}>{t('Show results')}</Text></Pressable>
        </FooterBar>
      </SheetFrame>
      </SafeAreaProvider>
    </Modal>
  </>;
}

const st = themed(() => StyleSheet.create({
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  badgeText: { color: 'white', fontWeight: '700', fontSize: 11 },
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerText: { fontSize: 20, fontWeight: '700', color: colors.ink },
  section: { gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12, fontSize: 15, color: colors.ink, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  footer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  clear: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  apply: { flex: 2, minHeight: 48, borderRadius: 12, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  applyText: { color: 'white', fontWeight: '700', fontSize: 15 },
}));
