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
import { colors, isDarkTheme, themed } from './theme';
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
// The names stay in English here: Dropdown translates the ones it shows, so hundreds of district names are not translated while the list is closed.
const pick = (list: string[], none = 'Any') => [{ label: t(none), value: '' }, ...list.map(value => ({ label: value, value }))];

// "Filters" button plus a full-screen sheet holding every search filter. Changes apply when "Show results" is pressed.
export default function BuyerFilters({ value, onChange, lists, sort, onSort }: { value: PropertyFilters; onChange: (next: PropertyFilters) => void; lists: Lists; sort: string; onSort: (next: string) => void }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(value), [draftSort, setDraftSort] = useState(sort);
  const set = <K extends keyof PropertyFilters>(key: K, next: PropertyFilters[K]) => setDraft(old => ({ ...old, [key]: next }));
  const toggle = (key: 'types' | 'bhk' | 'categories', item: string) => set(key, draft[key].includes(item) ? draft[key].filter(x => x !== item) : [...draft[key], item]);
  const active = activeFilterCount(value) + (sort !== 'Recommended' ? 1 : 0);
  // Every state, plus any extra spelling used by a listing. Districts: those of the chosen state (all districts when none is chosen), plus any used by a listing.
  const states = [...new Set([...INDIAN_STATES, ...lists.locations.map(item => item.state).filter(Boolean)])].sort();
  const districts = [...new Set([...(draft.state ? (MANDALS[draft.state] ? Object.keys(MANDALS[draft.state]) : OTHER_DISTRICTS[draft.state] || []) : [...Object.values(MANDALS).flatMap(state => Object.keys(state)), ...Object.values(OTHER_DISTRICTS).flat()]), ...lists.locations.filter(item => !draft.state || item.state === draft.state).map(item => item.district).filter(Boolean)])].sort();
  // State and District read as hints until one is chosen.
  const light = isDarkTheme() ? '#7F748F' : '#ABA6BA';
  // Villages of the published properties, within the chosen state and district.
  const villages = [...new Set(lists.locations.filter(item => (!draft.state || item.state === draft.state) && (!draft.district || item.district === draft.district)).map(item => item.village || '').filter(Boolean))].sort();
  const input = (key: keyof PropertyFilters, placeholder: string, numeric?: boolean) => <TextInput accessibilityLabel={t(placeholder)} placeholder={t(placeholder)} placeholderTextColor={colors.muted} value={String(draft[key])} onChangeText={next => set(key, (numeric ? next.replace(/[^\d.]/g, '') : next) as never)} keyboardType={numeric ? 'numeric' : 'default'} style={st.input} />;

  // Each property type has its own icon and colour (the icon turns white on a selected pill).
  const typeLook: Record<string, { icon: React.ComponentProps<typeof Ionicons>['name']; color: string }> = {
    'Apartment / Flat': { icon: 'business', color: '#3B8FE8' }, 'Independent House / Villa': { icon: 'home', color: '#E8913B' }, 'Plot / Land': { icon: 'map', color: '#1E9E6A' },
    'Builder Floor': { icon: 'layers', color: isDarkTheme() ? '#B894F6' : '#7A3DD8' }, 'Studio Apartment': { icon: 'bed', color: isDarkTheme() ? '#F09AD9' : '#D6389B' }, 'Serviced Apartments': { icon: 'key', color: '#14A5B8' }, Commercial: { icon: 'storefront', color: '#D65A3A' },
  };
  const chips = (key: 'types' | 'bhk' | 'categories', list: string[]) => <View style={st.wrap}>{list.map(item => { const on = draft[key].includes(item); const look = key === 'types' ? typeLook[item] : undefined; return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(key, item)} style={({ pressed }) => [st.chip, on && st.chipOn, pressed && { transform: [{ scale: 0.95 }] }]}>{look ? <Ionicons name={look.icon} size={16} color={on ? 'white' : look.color} /> : on ? <Ionicons name="checkmark" size={14} color="white" /> : null}<Text style={[st.chipText, on && st.chipTextOn]}>{t(item)}</Text></Pressable>; })}</View>;
  const single = (key: keyof PropertyFilters, title: string, list: string[], compact = true, more: { none?: string; searchable?: boolean } = {}) => <Dropdown soft labelStyle={st.fieldLabel} compact={compact} searchable={more.searchable} title={t(title)} options={pick(list, more.none)} value={String(draft[key])} faint={key === 'district' && !draft[key] ? light : undefined} onChange={next => key === 'district' ? setDraft(old => ({ ...old, district: next, locality: '' })) : set(key, next as never)} />;
  // Every section gets its own pastel colour, so the long sheet is easy to scan.
  const tones = [['#EFE7FB', '#7A3DD8'], ['#FFE6F2', '#D6389B'], ['#FFEDDB', '#E8913B'], ['#DDF5EA', '#1E9E6A'], ['#E1F0FD', '#3B8FE8']];
  let toneIndex = 0;
  const section = (icon: React.ComponentProps<typeof Ionicons>['name'], title: string, body: React.ReactNode) => { const [tint, tone] = tones[toneIndex++ % tones.length]; return <View style={st.section}><View style={st.sectionHead}><View style={[st.sectionIcon, { backgroundColor: isDarkTheme() ? colors.soft : tint }]}><Ionicons name={icon} size={18} color={isDarkTheme() ? colors.green : tone} /></View><Text accessibilityRole="header" style={st.sectionTitle}>{t(title)}</Text></View>{body}</View>; };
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
        <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 26 }} keyboardShouldPersistTaps="handled">
          {section('business-outline', 'Property type', chips('types', typeOptions))}
          {section('swap-vertical-outline', 'Sort by', <Dropdown soft compact hideLabel title={t('Sort by')} options={['Recommended', 'Price: low', 'Price: high'].map(v => ({ label: t(v), value: v }))} value={draftSort} onChange={setDraftSort} />)}
          {section('location-outline', 'Location', <View style={{ gap: 6 }}><Dropdown soft labelStyle={st.fieldLabel} compact searchable title={t('State')} options={pick(states, 'State')} value={draft.state || ''} faint={draft.state ? undefined : light} onChange={state => setDraft(old => ({ ...old, state, district: '', locality: '' }))} />{single('district', 'District', districts, true, { none: 'District', searchable: true })}<Dropdown soft labelStyle={st.fieldLabel} compact searchable title={t('Village')} options={pick(villages, 'Village')} value={draft.locality || ''} faint={draft.locality ? undefined : light} onChange={locality => set('locality', locality as never)} /></View>)}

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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, boxShadow: '0 12px 26px -16px rgba(101,52,220,0.5)' },
  headerIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 16px -8px rgba(201,35,195,0.75)' },
  headerText: { fontSize: 20, fontWeight: '800', color: colors.ink },
  headerSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  section: { gap: 12, padding: 16, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 12px 28px -16px rgba(101,52,220,0.45)' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionIcon: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
  fieldLabel: { fontWeight: '600', marginLeft: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft },
  chipOn: { borderColor: 'transparent', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 16px -8px rgba(201,35,195,0.7)' },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.green },
  chipTextOn: { color: 'white' },
  pair: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 16, fontSize: 15, color: colors.ink, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft },
  footer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, boxShadow: '0 -12px 26px -16px rgba(101,52,220,0.45)' },
  clear: { flex: 1, flexDirection: 'row', gap: 7, minHeight: 52, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: colors.green, fontWeight: '700', fontSize: 15 },
  apply: { flex: 2, minHeight: 52, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 24px -10px rgba(201,35,195,0.8)' },
  applyText: { color: 'white', fontWeight: '800', fontSize: 15 },
}));
