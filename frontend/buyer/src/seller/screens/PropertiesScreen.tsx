// Seller Studio's Properties page in React Native (seller/app/studio.tsx, page === 'Properties').
// The web page underneath still does the searching, filtering and sorting: the controls here operate its controls,
// and the list shows the properties it lists, in its order.
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { canWrite } from '../../../../shared/seller-lib/access';
import { types } from '../../../../shared/seller-lib/model';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import FilterPanel from '../components/FilterPanel';
import PageHeading from '../components/PageHeading';
import PropertyGrid, { extra } from '../components/PropertyGrid';
import SellerAd, { firstAdAfter } from '../components/SellerAd';
import { scrollMemory } from '../lib/kept';
import type { PropertyActions } from '../lib/property-actions';
import type { PropertyList } from '../lib/slot';
import { font, palettes } from '../lib/theme';

type Props = {
  data: WorkspaceData; list: PropertyList; origin: string; theme: 'light' | 'dark'; language: string; currency: string; rates: Rates | null;
  actions: PropertyActions;
};
type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const statuses = ['All properties', 'Published', 'Private drafts', 'Available', 'Unavailable'];
const typeChoices: [string, Icon][] = ['All types', ...types].map(name => [name, ({ 'All types': 'view-grid-outline', Plot: 'land-plots', Apartment: 'office-building-outline', House: 'home-outline', Commercial: 'storefront-outline', 'Farm land': 'sprout-outline' } as Record<string, Icon>)[name] || 'home-outline']);
const sortChoices: [string, Icon][] = [['Recently updated', 'clock-outline'], ['Price: low to high', 'sort-ascending'], ['Price: high to low', 'sort-descending']];

const tools = {
  light: { panel: 'linear-gradient(135deg, rgba(255,255,255,0.94), rgba(246,238,253,0.94))', field: '#FFFFFF', text: '#2E2945', hint: '#A99BC4', pill: '#F8F2FE', pillLine: '#EFE4FA', pillText: '#4B2A9E', toggle: '#F3EAFD', on: '#FFFFFF', onIcon: '#6534DC', offIcon: '#8B79AA', count: 'rgba(101,52,220,0.08)', countText: '#5124BC', menu: '#FFFFFF', picked: '#F1E8FC',
    title: '#6534DC', listPrice: '#2E2945', loc: '#616E7D', small: '#7E8996', divider: '#E6ECEE' },
  dark: { panel: 'linear-gradient(135deg, #251D2D, #2C2036)', field: '#1E1726', text: '#EEE6F7', hint: '#8F7FA8', pill: '#2A2133', pillLine: '#46364F', pillText: '#E2D2F7', toggle: '#1E1726', on: '#3A2B48', onIcon: '#FFFFFF', offIcon: '#9C8BB5', count: 'rgba(215,193,242,0.10)', countText: '#D7C1F2', menu: '#251D2D', picked: '#3A2B48',
    title: '#7453C6', listPrice: '#C0BBD7', loc: '#939EAB', small: '#7F8A97', divider: '#384450' },
};
export default function PropertiesScreen({ data, list, origin, theme, language, currency, rates, actions }: Props) {
  const c = palettes[theme], x = extra[theme], p = tools[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const scroll = scrollMemory(`${data.user.userId}:properties`);
  const [typed, setTyped] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ which: number; left: number; top: number } | null>(null);
  const pills = useRef<(ViewInstance | null)[]>([]);
  const statusStrip = useRef<ScrollViewInstance>(null);
  const statusAt = useRef<number[]>([]);
  const showStatus = () => statusStrip.current?.scrollTo({ x: Math.max(0, (statusAt.current[list.status] || 0) - 16), animated: false });
  useEffect(showStatus, [list.status]);

  const records: any[] = data.records || [];
  const all = records.filter(r => r.kind === 'property'), enquiries = records.filter(r => r.kind === 'enquiry');
  const shown = list.ids.map(id => all.find(r => r.id === id)).filter(Boolean) as any[];
  const counts = [all.length, all.filter(r => r.published).length, all.filter(r => !r.published).length, all.filter(r => r.status === 'Available').length, all.filter(r => r.status !== 'Available').length];
  const write = canWrite(data.user.role || '');
  const money = (value: number) => currency === 'INR'
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0)
    : formatMoney(value || 0, currency, rates);

  const choices = [typeChoices, sortChoices];
  const current = [list.type, list.sort].map((label, i) => Math.max(0, choices[i].findIndex(([name]) => t(name) === label)));
  const openMenu = (which: number) => pills.current[which]?.measureInWindow((left, top, _, height) => setMenu({ which, left, top: top + height + 8 }));

  return <ScrollView contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100} keyboardShouldPersistTaps="handled"
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.pageContent}>
    <PageHeading title={t('Properties')} theme={theme} action={write ? { label: t('Add property'), icon: 'plus', onPress: actions.add } : undefined} />

    <ScrollView ref={statusStrip} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.statuses} contentContainerStyle={s.statusRow}>
      {statuses.map((name, i) => {
        const on = i === list.status;
        return <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => actions.status(i)}
          onLayout={e => { statusAt.current[i] = e.nativeEvent.layout.x; if (on) showStatus(); }}
          style={[s.status, on ? { backgroundImage: c.fill, backgroundColor: c.violet, borderColor: 'transparent' } : { backgroundColor: c.card, borderColor: c.line }]}>
          <Text style={[s.statusText, { color: on ? '#FFFFFF' : theme === 'dark' ? '#D7C1F2' : '#6534DC' }]}>{t(name)}</Text>
          <Text style={[s.statusCount, on ? { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.25)' } : { color: x.tagText, backgroundColor: x.tag }]}>{counts[i]}</Text>
        </Pressable>;
      })}
    </ScrollView>

    <View style={[s.toolbar, { backgroundImage: p.panel, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.search, { backgroundColor: p.field }]}>
        <View style={[s.searchIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Feather name="search" size={17} color="#FFFFFF" /></View>
        <TextInput value={typed ?? list.search} placeholder={t('Search location, title or plot code')} placeholderTextColor={p.hint} accessibilityLabel="Search inventory" returnKeyType="search"
          onFocus={() => setTyped(list.search)} onBlur={() => setTyped(null)} onChangeText={value => { setTyped(value); actions.search(value); }} style={[s.input, { color: p.text }]} />
        {!!(typed ?? list.search) && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => { setTyped(typed === null ? null : ''); actions.search(''); }} style={[s.clear, { backgroundColor: p.picked }]}><Feather name="x" size={15} color={p.pillText} /></Pressable>}
      </View>
      <View style={s.toolRow}>
        {[t('Property type'), t('Sort properties')].map((label, i) => <Pressable key={label} ref={view => { pills.current[i] = view; }} accessibilityRole="button" accessibilityLabel={`${label}: ${t(choices[i][current[i]][0])}`} onPress={() => openMenu(i)} style={[s.pill, { backgroundColor: p.pill, borderColor: p.pillLine }]}>
          <Text numberOfLines={1} style={[s.pillText, { color: p.pillText }]}>{t(choices[i][current[i]][0])}</Text><Feather name="chevron-down" size={15} color={p.pillText} />
        </Pressable>)}
        <Pressable accessibilityRole="button" accessibilityLabel={list.filters ? `More filters (${list.filters})` : 'More filters'} onPress={actions.filters} style={[s.filter, { backgroundImage: c.fill, backgroundColor: c.violet }]}>
          <MaterialCommunityIcons name="tune-variant" size={20} color="#FFFFFF" />
          {!!list.filters && <Text style={s.filterCount}>{list.filters}</Text>}
        </Pressable>
        <View style={[s.toggle, { backgroundColor: p.toggle }]}>{(['view-grid-outline', 'format-list-bulleted'] as const).map((icon, i) => {
          const on = list.layout === (i ? 'list' : 'grid');
          return <Pressable key={icon} accessibilityRole="button" accessibilityLabel={i ? 'List view' : 'Grid view'} accessibilityState={{ selected: on }} onPress={() => actions.layout(i)} style={[s.toggleButton, on && { backgroundColor: p.on }]}><MaterialCommunityIcons name={icon} size={19} color={on ? p.onIcon : p.offIcon} /></Pressable>;
        })}</View>
      </View>
    </View>

    {list.panel && <FilterPanel panel={list.panel} properties={all} theme={theme} t={t} actions={actions} />}

    <View style={[s.count, { backgroundColor: p.count }]}><View style={[s.countDot, { backgroundImage: c.fill, backgroundColor: c.violet }]} /><Text style={[s.countText, { color: p.countText }]}><Text style={{ color: c.pink, fontWeight: '800' }}>{shown.length}</Text> {shown.length === 1 ? 'property' : 'properties'}</Text></View>

    {list.layout === 'grid'
      ? <>
        {shown.length > 0 && <PropertyGrid properties={shown} enquiries={enquiries} newViews={list.newViews} theme={theme} t={t} money={money} origin={origin} onOpen={property => actions.open(property.id, false)} />}
        {shown.length < firstAdAfter && <SellerAd origin={origin} theme={theme} t={t} />}
      </>
      : shown.length > 0 && <View style={[s.table, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>{shown.map((r, i) => <View key={r.id} style={[s.row, i > 0 && { borderTopWidth: 1, borderColor: p.divider }]}>
        <View style={s.line}>
          <View style={s.cell}><Pressable accessibilityRole="button" onPress={() => actions.open(r.id, true)} style={s.rowButton}><Text style={[s.rowTitle, { color: p.title }]}>{r.title}</Text></Pressable><Text style={[s.rowSmall, { color: p.small }]}>{r.type} · {r.area} {r.unit}</Text></View>
          <Text style={[s.rowPrice, { color: p.listPrice }]}>{money(r.price)}</Text>
        </View>
        <View style={s.line}>
          <Text style={[s.rowPlace, s.cell, { color: p.loc }]}>{r.village}, {r.city}</Text>
          <Text style={[s.rowBadge, { color: x.gray[0], backgroundColor: x.gray[1], borderColor: x.gray[2] }]}>{r.status}</Text>
        </View>
        <Text style={[s.rowSmall, { color: p.small }]}>{r.published ? 'Published' : 'Private draft'}</Text>
      </View>)}</View>}

    {!shown.length && <View style={s.empty}>
      <View style={[s.emptyIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Ionicons name="business-outline" size={28} color="#FFFFFF" /></View>
      <Text style={[s.emptyTitle, { color: c.ink }]}>{t('No properties here yet')}</Text>
      <Text style={[s.emptyText, { color: c.muted }]}>{t('Try different filters or add a property to your inventory.')}</Text>
      {write && <Pressable accessibilityRole="button" onPress={actions.add} style={[s.emptyButton, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Feather name="plus" size={17} color="#FFFFFF" /><Text style={s.emptyButtonText}>{t('Add property')}</Text></Pressable>}
    </View>}

    <Modal visible={!!menu} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setMenu(null)}>
      <Pressable accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} />
      {menu && <View style={[s.menu, { left: menu.left, top: menu.top, backgroundColor: p.menu, borderColor: c.line, boxShadow: c.shadow }]}>
        {choices[menu.which].map(([name, icon], i) => {
          const on = i === current[menu.which];
          return <Pressable key={name} accessibilityRole="menuitem" accessibilityState={{ selected: on }} onPress={() => { (menu.which ? actions.pickSort : actions.pickType)(i); setMenu(null); }} style={[s.option, on && { backgroundColor: p.picked }]}>
            <View style={[s.optionIcon, on ? { backgroundImage: c.fill, backgroundColor: c.violet } : { backgroundColor: p.picked }]}><MaterialCommunityIcons name={icon} size={17} color={on ? '#FFFFFF' : p.pillText} /></View>
            <Text style={[s.optionText, { color: on ? p.pillText : p.text, fontWeight: on ? '700' : '500' }]}>{t(name)}</Text>
            {on && <Feather name="check" size={16} color={p.pillText} />}
          </Pressable>;
        })}
      </View>}
    </Modal>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  statuses: { marginHorizontal: -16, marginBottom: 8 },
  statusRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999 },
  statusText: { fontFamily: font, fontSize: 14.4, fontWeight: '600' },
  statusCount: { fontFamily: font, fontSize: 12, fontWeight: '700', minWidth: 22, textAlign: 'center', paddingVertical: 1, paddingHorizontal: 7, borderRadius: 10, overflow: 'hidden' },
  toolbar: { padding: 12, gap: 10, borderWidth: 1, borderRadius: 22, marginBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 7, borderRadius: 999 },
  searchIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, height: 46, paddingVertical: 0, paddingHorizontal: 8, fontFamily: font, fontSize: 14.72 },
  clear: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pill: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingLeft: 15, paddingRight: 12, borderWidth: 1, borderRadius: 999 },
  pillText: { flex: 1, fontFamily: font, fontSize: 12.8, fontWeight: '600' },
  filter: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  filterCount: { position: 'absolute', top: -4, right: -4, minWidth: 18, textAlign: 'center', fontFamily: font, fontSize: 10, fontWeight: '700', color: '#FFFFFF', backgroundColor: '#FF5FA2', borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 999, overflow: 'hidden' },
  toggle: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 999 },
  toggleButton: { width: 40, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  count: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, marginHorizontal: 4, marginBottom: 12, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 999 },
  countDot: { width: 7, height: 7, borderRadius: 4 },
  countText: { fontFamily: font, fontSize: 12.48, fontWeight: '600' },
  table: { borderWidth: 1, borderRadius: 26, overflow: 'hidden' },
  row: { paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cell: { flex: 1 },
  rowButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  rowTitle: { fontFamily: font, fontSize: 16.8, fontWeight: '600', lineHeight: 22 },
  rowSmall: { fontFamily: font, fontSize: 15.2, lineHeight: 23 },
  rowPrice: { fontFamily: font, fontSize: 16.8, fontWeight: '700' },
  rowPlace: { fontFamily: font, fontSize: 16, lineHeight: 22 },
  rowBadge: { fontFamily: font, fontSize: 14.4, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 8, borderWidth: 1, borderRadius: 999, overflow: 'hidden' },
  menu: { position: 'absolute', width: 210, padding: 7, gap: 3, borderWidth: 1, borderRadius: 20 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingLeft: 7, paddingRight: 12, borderRadius: 14 },
  optionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, fontFamily: font, fontSize: 14.4 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: font, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyText: { fontFamily: font, fontSize: 13, lineHeight: 20.8, textAlign: 'center' },
  emptyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999 },
  emptyButtonText: { fontFamily: font, color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
