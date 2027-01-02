// Seller Studio's Overview page in React Native. It follows seller/app/studio.tsx (page === 'Overview') and PropertyCard
// in seller/app/ui.tsx. Tapping something presses the matching control on the web page, so it behaves as before.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { canWrite } from '../../../../shared/seller-lib/access';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import PageHeading from '../components/PageHeading';
import PropertyGrid, { extra } from '../components/PropertyGrid';
import { scrollMemory } from '../lib/kept';
import { font, palettes } from '../lib/theme';

type Theme = 'light' | 'dark';
type Props = {
  data: WorkspaceData; origin: string; theme: Theme; language: string; currency: string; rates: Rates | null;
  newViews: string[]; press: (selector: string, index?: number) => void;
};

const mixColors = [['#6534DC', '#9B5CF6'], ['#D63ABD', '#F07BD6'], ['#3B8FE8', '#7DB8F5'], ['#E8913B', '#F5BE7D']];
const mixLabels = [['Plot', 'Plots'], ['Apartment', 'Apartments'], ['House', 'Houses'], ['Commercial', 'Commercials']];

export default function OverviewScreen({ data, origin, theme, language, currency, rates, newViews, press }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  const [now] = useState(() => Date.now());
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const scroll = scrollMemory(`${data.user.userId}:overview`);

  const records: any[] = data.records || [];
  const properties = records.filter(r => r.kind === 'property'), enquiries = records.filter(r => r.kind === 'enquiry');
  const drafts = properties.filter(p => !p.published);
  const due = enquiries.filter(e => e.nextAt && Date.parse(e.nextAt) < now && !['Completed', 'Not proceeding'].includes(e.stage));
  const write = canWrite(data.user.role || '');
  const money = (value: number) => currency === 'INR'
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0)
    : formatMoney(value || 0, currency, rates);
  const card = [s.panel, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }];
  const heading = (title: string, right?: React.ReactNode) => <View style={s.sectionHeading}><View style={s.sectionTitle}><View style={[s.mark, { backgroundImage: c.fill, backgroundColor: c.violet }]} /><Text style={[s.h2, { color: c.ink }]}>{t(title)}</Text></View>{right}</View>;
  const viewAll = (selector: string) => <Pressable accessibilityRole="button" onPress={() => press(selector)} style={s.textButton}><Text style={[s.textButtonText, { color: x.link }]}>{t('View all')}</Text></Pressable>;
  const badge = (label: string, [text, back, line]: string[]) => <Text style={[s.badge, { color: text, backgroundColor: back, borderColor: line }]}>{label}</Text>;

  const stats = [[properties.length, 'Total properties', 'office-building-outline'], [properties.filter(p => p.published).length, 'Published listings', 'web'], [enquiries.filter(e => e.status === 'Pending').length, 'New enquiries', 'forum-outline']] as const;

  return <ScrollView contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100}
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.pageContent}>
    <PageHeading title={t('Overview')} theme={theme} action={write ? { label: t('Add property'), icon: 'plus', onPress: () => press('.overview-page .page-heading .btn') } : undefined} />

    <View style={s.metrics}>{stats.map(([value, label, icon], i) => <Pressable key={label} accessibilityRole="button" onPress={() => press('.overview-page .metric', i)} style={[s.metric, { backgroundColor: c.card, backgroundImage: `linear-gradient(160deg, ${c.tints[i]})`, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.corner, { backgroundColor: c.tones[i] }]} />
      <View style={[s.metricIcon, { backgroundColor: x.iconBack }]}><MaterialCommunityIcons name={icon} size={18} color={c.tones[i]} /></View>
      <Text style={[s.metricValue, { color: c.tones[i] }]}>{value}</Text>
      <Text style={[s.metricLabel, { color: c.ink }]}>{t(label)}</Text>
    </Pressable>)}</View>

    <View style={s.recent}>{heading('Your latest properties')}</View>
    <PropertyGrid properties={properties} enquiries={enquiries} newViews={newViews} theme={theme} t={t} money={money} origin={origin} onOpen={(_, i) => press('.overview-page .property-grid .card-title', i)} />
    {!properties.length && <View style={s.empty}>
      <View style={[s.emptyIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Ionicons name="business-outline" size={28} color="#FFFFFF" /></View>
      <Text style={[s.emptyTitle, { color: c.ink }]}>{t('Your first listing belongs here')}</Text>
      <Text style={[s.emptyText, { color: c.muted }]}>{t('Add a plot, apartment, house, commercial space or farm land.')}</Text>
      {write && <Pressable accessibilityRole="button" onPress={() => press('.overview-page .empty .btn')} style={[s.emptyButton, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Feather name="plus" size={17} color="#FFFFFF" /><Text style={s.emptyButtonText}>{t('Add your first property')}</Text></Pressable>}
    </View>}

    {due.length > 0 && <Pressable accessibilityRole="button" onPress={() => press('.overview-page .due-banner')} style={[s.due, { backgroundColor: x.due[1], borderColor: x.due[2] }]}>
      <Ionicons name="shield-checkmark-outline" size={19} color={x.due[0]} /><Text style={[s.dueText, { color: x.due[0] }]}>{t('Buyer follow-ups due')}</Text><Text style={[s.dueCount, { color: x.due[0] }]}>{due.length} ?</Text>
    </Pressable>}

    {drafts.length > 0 && <View style={[card, s.padded]}>
      {heading('Drafts needing review', viewAll('.overview-page .drafts-review .text-btn'))}
      {drafts.slice(0, 3).map((p, i) => <Pressable key={p.id} accessibilityRole="button" onPress={() => press('.overview-page .drafts-review .followup-row', i)} style={[s.row, { borderColor: x.row }]}>
        <View style={s.rowText}><Text style={[s.rowTitle, { color: c.ink }]}>{p.title}</Text><Text style={[s.rowSmall, { color: x.small }]}>{t(p.type)} · {p.village || p.city}</Text></View>{badge(t('Draft'), x.gray)}
      </Pressable>)}
    </View>}

    <View style={card}>
      {heading('Your inventory mix', <View style={[s.chartIcon, { backgroundColor: x.tag }]}><MaterialCommunityIcons name="chart-line" size={20} color={c.violet} /></View>)}
      <View style={s.mix}>{mixLabels.map(([type, label], i) => {
        const [start, to] = mixColors[i];
        const from = i === 0 && theme === 'dark' ? c.violet : start;
        const count = properties.filter(p => p.type === type).length;
        return <View key={type}>
          <View style={s.mixRow}><View style={s.mixLabel}><View style={[s.dot, { backgroundColor: from }]} /><Text style={[s.mixText, { color: c.ink }]}>{t(label)}</Text></View><Text style={[s.mixCount, { color: from, backgroundColor: from + '24' }]}>{count}</Text></View>
          <View style={[s.track, { backgroundColor: theme === 'dark' ? x.chip : from + '24' }]}><View style={[s.bar, { width: `${properties.length ? count / properties.length * 100 : 0}%`, backgroundColor: from, backgroundImage: `linear-gradient(90deg, ${from}, ${to})` }]} /></View>
        </View>;
      })}</View>
    </View>

    <View style={card}>
      {heading('Keep the conversation going', viewAll('.overview-page .followups .text-btn'))}
      {enquiries.slice(0, 3).map((e, i) => {
        const late = e.nextAt && Date.parse(e.nextAt) < now;
        return <Pressable key={e.id} accessibilityRole="button" onPress={() => press('.overview-page .followups .followup-row', i)} style={[s.row, s.followRow, { borderColor: x.row }]}>
          <View style={[s.avatar, { backgroundImage: x.avatar }]}><Text style={[s.avatarText, { color: x.avatarText }]}>{String(e.name).slice(0, 1)}</Text></View>
          <View style={s.rowText}><Text style={[s.rowTitle, { color: c.ink }]}>{e.name}</Text><Text style={[s.rowSmall, { color: x.small }]}>{properties.find(p => p.id === e.propertyId)?.village || t('Property enquiry')} · {t(e.stage)}</Text></View>
          {badge(late ? t('Follow up due') : t(e.status), late ? x.due : x.gray)}
        </Pressable>;
      })}
      {!enquiries.length && <View style={s.empty}><Text style={[s.emptyTitle, { color: c.ink }]}>{t('Make your first connection')}</Text><Text style={[s.emptyText, { color: c.muted }]}>{t('Buyer enquiries and follow-ups will appear here.')}</Text></View>}
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  metrics: { flexDirection: 'row', gap: 9, marginBottom: 22 },
  metric: { flex: 1, paddingTop: 12, paddingBottom: 13, paddingHorizontal: 11, gap: 6, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  corner: { position: 'absolute', right: -22, top: -22, width: 74, height: 74, borderRadius: 37, opacity: 0.08 },
  metricIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px -8px rgba(101,52,220,0.7)' },
  metricValue: { fontFamily: font, fontSize: 24, fontWeight: '800', lineHeight: 26 },
  metricLabel: { fontFamily: font, fontSize: 11.52, fontWeight: '700', lineHeight: 15 },
  recent: { marginTop: 4, marginBottom: 12, paddingHorizontal: 10 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  mark: { width: 6, height: 18, borderRadius: 6 },
  h2: { fontFamily: font, fontSize: 16.8, fontWeight: '800', lineHeight: 25, letterSpacing: -0.25, flexShrink: 1 },
  textButton: { minHeight: 44, justifyContent: 'center' },
  textButtonText: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  badge: { fontFamily: font, fontSize: 11, fontWeight: '600', paddingVertical: 3, paddingHorizontal: 8, borderWidth: 1, borderRadius: 999, overflow: 'hidden' },
  due: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1, borderRadius: 12, marginBottom: 6 },
  dueText: { fontFamily: font, fontSize: 13, fontWeight: '600', flex: 1 },
  dueCount: { fontFamily: font, fontSize: 14, fontWeight: '900' },
  panel: { borderWidth: 1, borderRadius: 26, padding: 14, marginBottom: 6 },
  padded: { paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderRadius: 16, marginTop: 8 },
  followRow: { paddingHorizontal: 0 },
  rowText: { flex: 1 },
  rowTitle: { fontFamily: font, fontSize: 13, fontWeight: '600', lineHeight: 20 },
  rowSmall: { fontFamily: font, fontSize: 12, lineHeight: 18, marginTop: 5 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: font, fontSize: 13, fontWeight: '800' },
  chartIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  mix: { paddingTop: 16, paddingHorizontal: 10, paddingBottom: 9, gap: 14 },
  mixRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6 },
  mixLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  mixText: { fontFamily: font, fontSize: 12.8, fontWeight: '600' },
  mixCount: { fontFamily: font, fontSize: 12.8, fontWeight: '700', minWidth: 28, textAlign: 'center', paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, overflow: 'hidden' },
  track: { height: 10, borderRadius: 999, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 999 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: font, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyText: { fontFamily: font, fontSize: 13, lineHeight: 20.8, textAlign: 'center' },
  emptyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999 },
  emptyButtonText: { fontFamily: font, color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
