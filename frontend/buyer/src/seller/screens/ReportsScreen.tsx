// Seller Studio's Reports page in React Native, the same stack as the Buyer screens.
// It follows seller/app/studio.tsx (page === 'Reports') and the styles that page gets in the browser.
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import { stages } from '../../../../../backend/src/lib/constants';
import type { Item, WorkspaceData } from '../../../../shared/seller-lib/model';
import { font, palettes } from '../lib/theme';

type Props = { data: WorkspaceData; theme: 'light' | 'dark'; language: string; currency: string; rates: Rates | null };

// The four bar colours the page repeats.
const bars = [['#6534DC', '#9B5CF6'], ['#D63ABD', '#F07BD6'], ['#3B8FE8', '#7DB8F5'], ['#E8913B', '#F5BE7D']];

export default function ReportsScreen({ data, theme, language, currency, rates }: Props) {
  const c = palettes[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;

  const records = data.records || [];
  const properties = records.filter(x => x.kind === 'property'), enquiries = records.filter(x => x.kind === 'enquiry');
  const audit = records.filter(x => x.kind === 'audit');
  const money = (value: number) => currency === 'INR'
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0)
    : formatMoney(value || 0, currency, rates);
  // The two value totals, written with K, L and Cr.
  const short = (n: number) => currency !== 'INR' ? money(n) : n>=1e7?`₹${+(n/1e7).toFixed(2)} Cr`:n>=1e5?`₹${+(n/1e5).toFixed(2)} L`:n>=1e3?`₹${+(n/1e3).toFixed(2)} K`:`₹${Math.round(n)}`;
  const total = (purpose: string) => properties.filter(p => p.purpose === purpose).reduce((sum, p) => sum + p.price, 0);
  const locale = language === 'en' ? 'en-IN' : `${language}-IN`;
  const date = (iso?: string) => iso ? new Date(iso).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : t('Not scheduled');
  const stats = [[short(total('Sale')), 'Sale asking value'], [short(total('Rent')), 'Monthly rental asking value'], [String(enquiries.filter(e => e.stage === 'Completed').length), 'Completed enquiries']];
  const [exportError, setExportError] = useState('');

  async function exportCsv(kind: 'property' | 'enquiry') {
    const fields = kind === 'property' ? ['title', 'type', 'purpose', 'price', 'area', 'unit', 'city', 'village', 'status', 'published'] : ['name', 'propertyId', 'status', 'stage', 'nextAt', 'source'];
    const cell = (v: unknown) => '"' + String(v ?? '').replace(/^[=+@-]/, "'").replace(/"/g, '""') + '"';
    const csv = [fields.join(','), ...records.filter(x => x.kind === kind).map((x: Item) => fields.map(k => cell((x as any)[k])).join(','))].join('\r\n');
    try {
      setExportError('');
      if (Platform.OS !== 'web' && await Sharing.isAvailableAsync()) {
        const file = new File(Paths.cache, `seller-${kind}.csv`);
        file.create({ overwrite: true });
        file.write('\ufeff' + csv);
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv' });
      } else await Share.share({ message: csv });
    } catch { setExportError(t('Could not export the file.')); }
  }

  const card = [s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }];
  const heading = (title: string) => <View style={s.sectionTitle}><View style={[s.mark, { backgroundImage: c.fill }]} /><Text style={[s.h2, { color: c.ink }]}>{t(title)}</Text></View>;

  return <ScrollView style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <View style={s.pageHeading}>
      <GradientTitle text={t('Reports')} from={c.violet} to={c.pink} />
      <Pressable accessibilityRole="button" onPress={() => void exportCsv('property')} style={[s.button, { backgroundImage: c.fill, backgroundColor: c.violet }]}>
        <Feather name="download" size={17} color="#FFFFFF" /><Text style={s.buttonText}>{t('Export properties')}</Text>
      </Pressable>
    </View>
    {!!exportError && <Text style={[s.empty, { color: c.pink }]}>{exportError}</Text>}
    <View style={s.stats}>{stats.map(([value, label], i) => <View key={label} style={[s.stat, { backgroundImage: `linear-gradient(160deg, ${c.tints[i]})`, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.corner, { backgroundColor: c.tones[i] }]} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={[s.statValue, { color: c.tones[i] }]}>{value}</Text><Text style={[s.statLabel, { color: c.ink }]}>{t(label)}</Text>
    </View>)}</View>
    <View style={card}>
      <View style={s.sectionHeading}>{heading('Enquiry pipeline')}<Pressable accessibilityRole="button" onPress={() => void exportCsv('enquiry')} style={s.textButton}><Text style={[s.textButtonText, { color: c.link }]}>{t('Export CSV')}</Text></Pressable></View>
      <View style={s.mixBars}>{stages.map((stage, i) => {
        const [from, to] = i > 0 && i < 4 ? bars[i] : [c.violet, bars[0][1]];
        const count = enquiries.filter(e => e.stage === stage).length;
        const share = enquiries.length ? count / enquiries.length : 0;
        return <View key={stage}>
          <View style={s.row}><View style={s.rowLabel}><View style={[s.dot, { backgroundColor: from }]} /><Text style={[s.rowText, { color: c.ink }]}>{t(stage)}</Text></View><Text style={[s.count, { color: from, backgroundColor: from + '24' }]}>{count}</Text></View>
          <View style={[s.track, { backgroundColor: c.track }]}><View style={[s.bar, { width: `${share * 100}%`, backgroundColor: from, backgroundImage: `linear-gradient(90deg, ${from}, ${to})` }]} /></View>
        </View>;
      })}</View>
    </View>
    <View style={card}>
      <View style={s.sectionHeading}>{heading('Recent workspace activity')}</View>
      <View style={s.activity}>{audit.slice(0, 12).map((a: any) => <View key={a.id} style={s.activityRow}>
        <View style={[s.activityDot, { backgroundImage: c.fill, backgroundColor: c.violet }]} />
        <View style={s.activityText}><Text style={[s.activityTitle, { color: c.ink }]}>{String(a.action).replaceAll('.', ' ')}</Text><Text style={[s.activityMeta, { color: c.muted }]}>{a.actor} · {date(a.created)}</Text></View>
      </View>)}{!audit.length && <Text style={[s.empty, { color: c.muted }]}>{t('Your saved changes and access events will appear here.')}</Text>}</View>
    </View>
  </ScrollView>;
}

// The page title is filled with a violet-to-pink gradient.
function GradientTitle({ text, from, to }: { text: string; from: string; to: string }) {
  const [width, setWidth] = useState(0);
  return <View>
    <Text numberOfLines={1} onLayout={e => setWidth(e.nativeEvent.layout.width)} style={[s.h1, s.measure]}>{text}</Text>
    {width > 0 && <Svg style={StyleSheet.absoluteFill} width={width} height={31}>
      <Defs><LinearGradient id="title" x1="0" y1="0" x2="1" y2="0"><Stop offset="0.1" stopColor={from} /><Stop offset="0.95" stopColor={to} /></LinearGradient></Defs>
      <SvgText x="0" y="25" fill="url(#title)" fontSize="28" fontWeight="800" letterSpacing="-0.56" fontFamily={font}>{text}</SvgText>
    </Svg>}
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  pageHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 10, marginBottom: 18, minHeight: 40 },
  h1: { fontFamily: font, fontSize: 28, fontWeight: '800', lineHeight: 31, letterSpacing: -0.56 },
  measure: { opacity: 0 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 13 },
  buttonText: { fontFamily: font, color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  stat: { flex: 1, minHeight: 120, justifyContent: 'flex-start', paddingVertical: 24, paddingHorizontal: 14, borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  corner: { position: 'absolute', right: -22, top: -22, width: 74, height: 74, borderRadius: 37, opacity: 0.08 },
  statValue: { fontFamily: font, fontSize: 23.2, fontWeight: '800', lineHeight: 28 },
  statLabel: { fontFamily: font, fontSize: 12.16, fontWeight: '700', lineHeight: 15.2, marginTop: 9 },
  card: { borderWidth: 1, borderRadius: 26, marginBottom: 6, overflow: 'hidden' },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 14 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  mark: { width: 6, height: 18, borderRadius: 6 },
  h2: { fontFamily: font, fontSize: 16.8, fontWeight: '800', lineHeight: 25, letterSpacing: -0.25, flexShrink: 1 },
  textButton: { minHeight: 44, justifyContent: 'center' },
  textButtonText: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  mixBars: { paddingTop: 3, paddingHorizontal: 24, paddingBottom: 23, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6 },
  rowLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowText: { fontFamily: font, fontSize: 12.8, fontWeight: '600', flexShrink: 1 },
  count: { fontFamily: font, fontSize: 12.8, fontWeight: '700', lineHeight: 17, paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, overflow: 'hidden', minWidth: 28, textAlign: 'center' },
  track: { height: 10, borderRadius: 999, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 999 },
  activity: { paddingHorizontal: 25, paddingBottom: 24 },
  activityRow: { flexDirection: 'row', gap: 12, marginVertical: 7 },
  activityDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  activityText: { flex: 1 },
  activityTitle: { fontFamily: font, fontSize: 14, fontWeight: '500', textTransform: 'capitalize' },
  activityMeta: { fontFamily: font, fontSize: 12, marginTop: 4 },
  empty: { fontFamily: font, fontSize: 14, lineHeight: 23 },
});
