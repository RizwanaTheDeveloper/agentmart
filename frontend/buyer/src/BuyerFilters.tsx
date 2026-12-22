import { gradients } from './palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { CountBadge, RoundButton } from './DiscoverBar';
import Dropdown from './Dropdown';
import { MANDALS } from '../../shared/mandals';
import { OTHER_DISTRICTS } from '../../shared/districts';
import { INDIAN_STATES } from './planner/places';
import { colors, themed } from './theme';
import { t } from './i18n';
import {
  type PropertyFilters, advanceFilterOptions, emptyFilters, activeFilterCount, bhkOptions, bookingOptions, builderGradeOptions, categoryOptions, localityCategoryOptions,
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

  const chips = (key: 'types' | 'bhk' | 'categories', list: string[]) => <View style={st.wrap}>{list.map(item => { const on = draft[key].includes(item); return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(key, item)} style={({ pressed }) => [st.chip, on && st.chipOn, pressed && { transform: [{ scale: 0.95 }] }]}>{on && <Ionicons name="checkmark" size={14} color="white" />}<Text style={[st.chipText, on && st.chipTextOn]}>{t(item)}</Text></Pressable>; })}</View>;
  const single = (key: keyof PropertyFilters, title: string, list: string[], compact = true, more: { none?: string; searchable?: boolean } = {}) => <Dropdown soft labelStyle={st.fieldLabel} compact={compact} searchable={more.searchable} title={t(title)} options={pick(list, more.none)} value={String(draft[key])} onChange={next => key === 'district' ? setDraft(old => ({ ...old, district: next, locality: '' })) : set(key, next as never)} />;
  const section = (icon: React.ComponentProps<typeof Ionicons>['name'], title: string, body: React.ReactNode) => <View style={st.section}><View style={st.sectionHead}><View style={st.sectionIcon}><Ionicons name={icon} size={16} color={colors.green} /></View><Text accessibilityRole="header" style={st.sectionTitle}>{t(title)}</Text></View>{body}</View>;
  const draftCount = activeFilterCount(draft) + (draftSort !== 'Recommended' ? 1 : 0);
  return <>
    {/* Only the icon shows; the name stays for screen readers and as the tooltip on computers, and a badge counts the filters in use. */}
    <RoundButton icon="options-outline" label={active ? `${t('More filters')} (${active})` : t('More filters')} onPress={() => { setDraft(value); setDraftSort(sort); setOpen(true); }}>
      <CountBadge count={active} />
    </RoundButton>
    <Modal visible={open} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
      <SafeAreaProvider>
      <SheetFrame>
        <View style={st.header}>
          <View style={st.headerIcon}><Ionicons name="options-outline" size={20} color="white" /></View>
          <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={st.headerText}>{t('Filters')}</Text><Text numberOfLines={1} style={st.headerSub}>{draftCount ? t(draftCount === 1 ? '{count} filter selected' : '{count} filters selected', { count: draftCount }) : t('Find exactly what you need')}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setOpen(false)} hitSlop={6} style={({ pressed }) => [st.close, pressed && { opacity: 0.7 }]}><Ionicons name="close" size={20} color={colors.green} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
          {section('swap-vertical-outline', 'Sort by', <Dropdown soft compact hideLabel title={t('Sort by')} options={['Recommended', 'Price: low', 'Price: high'].map(v => ({ label: t(v), value: v }))} value={draftSort} onChange={setDraftSort} />)}
          {section('business-outline', 'Property type', chips('types', typeOptions))}
          {section('location-outline', 'Location', <View style={{ gap: 6 }}><Dropdown soft labelStyle={st.fieldLabel} compact searchable title={t('State')} options={pick(states, 'Select state')} value={draft.state || ''} onChange={state => setDraft(old => ({ ...old, state, district: '', locality: '' }))} />{single('district', 'District', districts, true, { none: 'Select district', searchable: true })}{single('locality', 'Village', villages, true, { none: villages.length ? 'Select village' : 'No villages with properties here', searchable: true })}</View>)}

          {section('key-outline', 'Rentals: advance and move-in cost', <View style={{ gap: 6 }}>{single('maxAdvance', 'Advance up to (months of rent)', advanceFilterOptions, true, { none: 'Any' })}{input('maxMoveIn', 'Maximum move-in cost (rent + advance + commission)', true)}</View>)}
          {section('bed-outline', 'BHK configuration', chips('bhk', bhkOptions))}
          {section('cash-outline', 'Budget (₹)', <View style={st.pair}>{input('minPrice', 'Minimum price', true)}{input('maxPrice', 'Maximum price', true)}</View>)}
          {section('calendar-outline', 'Possession', <>{single('possession', 'Possession status', possessionOptions)}{single('timeline', 'Possession timeline', timelineOptions)}</>)}
          {section('construct-outline', 'Builder / developer', <>{input('builder', 'Search builder name')}{single('builderGrade', 'Builder grade', builderGradeOptions)}</>)}
          {section('sparkles-outline', 'Property categories', chips('categories', categoryOptions))}
          {section('map-outline', 'Locality', <>{single('localityCategory', 'Locality category', localityCategoryOptions)}{lists.microMarkets.length > 0 && single('microMarket', 'Micro market', lists.microMarkets)}{single('rating', 'Locality rating', ratingOptions)}{single('priceSegment', 'Price segment', priceSegmentOptions)}</>)}
          {section('resize-outline', 'Property size (sq ft)', <View style={st.pair}>{input('minArea', 'Minimum area', true)}{input('maxArea', 'Maximum area', true)}</View>)}
          {section('pricetag-outline', 'New booking / resale', single('booking', 'Listing type', bookingOptions))}
        </ScrollView>
        <FooterBar>
          <Pressable accessibilityRole="button" onPress={() => { setDraft({ ...emptyFilters, search: value.search }); setDraftSort('Recommended'); }} style={({ pressed }) => [st.clear, pressed && { transform: [{ scale: 0.97 }] }]}><Ionicons name="refresh-outline" size={17} color={colors.green} /><Text style={st.clearText}>{t('Clear all')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => { onChange(draft); onSort(draftSort); setOpen(false); }} style={({ pressed }) => [st.apply, pressed && { transform: [{ scale: 0.97 }] }]}><Text style={st.applyText}>{t('Show results')}</Text></Pressable>
        </FooterBar>
      </SheetFrame>
      </SafeAreaProvider>
    </Modal>
  </>;
}

const st = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, boxShadow: '0 10px 24px -16px rgba(101,52,220,0.45)' },
  headerIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 6px 14px -6px rgba(201,35,195,0.6)' },
  headerText: { fontSize: 20, fontWeight: '800', color: colors.ink },
  headerSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  section: { gap: 10, padding: 13, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 3px 12px -8px rgba(101,52,220,0.3)' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  fieldLabel: { fontWeight: '600', marginLeft: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft },
  chipOn: { borderColor: 'transparent', backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 5px 12px -6px rgba(201,35,195,0.6)' },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.green },
  chipTextOn: { color: 'white' },
  pair: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 15, fontSize: 15, color: colors.ink, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft },
  footer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0 -10px 24px -16px rgba(101,52,220,0.4)' },
  clear: { flex: 1, flexDirection: 'row', gap: 7, minHeight: 50, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: colors.green, fontWeight: '700', fontSize: 15 },
  apply: { flex: 2, minHeight: 50, borderRadius: 999, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 22px -10px rgba(201,35,195,0.75)' },
  applyText: { color: 'white', fontWeight: '800', fontSize: 15 },
}));
