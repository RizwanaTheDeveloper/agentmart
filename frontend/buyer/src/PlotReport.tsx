import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import type { Shape } from './plot-geometry';
import PlotMap from './PlotMap';
import RecordCards from './RecordCards';
import { isDarkTheme } from './palette';
import { colors, gradients, themed } from './theme';

// The full report of one plot from India Property Register: the quick check, the plot, its map and every kind of record held.
type Named = { lgd?: number; name?: string };
type Check = { tone?: string; label?: string; value?: string; note?: string };
export type PlotRecord = {
  ipr_id?: string; plot_no?: string; area_sqm?: number; land_class?: string; tenure?: string; pincode?: string; ulpin?: string; first_seen?: string; last_read?: string; note?: string;
  other?: { dmv_code?: string }; village?: Named; tehsil?: Named; district?: Named; state?: Named; centre?: { lat: number; lon: number };
  quick_check?: { summary?: string; red_flags?: number; checks?: Check[] }; restricted_land?: { kind?: string; reference?: string }[];
  [key: string]: unknown;
};

const number = (n: number) => n.toLocaleString('en-IN');
// "2026-10-11" as "11 Oct 2026".
const day = (value?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || ''); return m ? `${Number(m[3])} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1]} ${m[1]}` : value || ''; };
const restriction = (kind = '') => kind === 'prohibited_22a' ? 'Prohibited from registration (s.22A)' : kind.replace(/_/g, ' ');
// The other kinds of record, each shown when the register holds some.
const sections: [string, string, string?][] = [
  ['Charges and encumbrances', 'charges', 'None listed in this service.'], ['Court cases', 'court_cases', 'None listed in this service.'], ['Revenue court cases', 'revenue_court_cases'],
  ['Deeds', 'deeds'], ['Land record changes', 'mutations'], ['Land records', 'land_records'], ['Planning', 'planning'], ['Plans and maps', 'plans'], ['Documents', 'documents'],
  ['Notices', 'notices'], ['Building permissions', 'building_permissions'], ['RERA projects', 'rera_projects'], ['Buildings', 'buildings'], ['Property tax', 'property_tax'], ['Land acquisition in the village', 'acquisition_in_village'],
];

type Icon = keyof typeof Ionicons.glyphMap;
type Tone = 'violet' | 'pink' | 'sky' | 'orange' | 'green' | 'red';
// Soft colour pairs for the icons and tiles, in light and dark.
const tone = (name: Tone) => {
  const dark = isDarkTheme();
  const [ink, tint] = {
    violet: dark ? ['#CDB5FA', '#37264B'] : ['#6534DC', '#F1EBFE'], pink: dark ? ['#F0A6E2', '#45263F'] : ['#C923C3', '#FDEAF6'],
    sky: dark ? ['#9CC8F5', '#22324A'] : ['#2F7DD6', '#E6F1FD'], orange: dark ? ['#F3BE85', '#43301F'] : ['#C4650F', '#FFF1E0'],
    green: dark ? ['#7CCDB2', '#1F3A32'] : ['#187D68', '#E3F6EE'], red: dark ? ['#FF9C9C', '#48232A'] : ['#C0283A', '#FDE9EC'],
  }[name] as [string, string];
  return { ink, tint };
};
const sectionLooks: Record<string, [Icon, Tone]> = {
  'The plot': ['document-text', 'sky'], 'Plot map': ['map', 'green'], 'Neighbouring plots': ['grid', 'pink'],
  'Court cases': ['briefcase', 'orange'], 'Charges and encumbrances': ['wallet', 'orange'], 'Allotted plots on this survey number': ['home', 'pink'],
};
// What a quick-check tile shows for each of the provider's verdicts.
const checkLooks: Record<string, [Icon, Tone]> = { ok: ['checkmark', 'green'], bad: ['close', 'red'], warn: ['alert', 'orange'], wait: ['time', 'orange'] };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [icon, name] = sectionLooks[title] || ['folder-open', 'violet'], look = tone(name);
  return <View style={s.section}>
    <View style={[s.head, { backgroundColor: look.tint }]}><View style={s.badge}><Ionicons name={icon} size={18} color={look.ink} /></View><Text accessibilityRole="header" style={s.heading}>{t(title)}</Text></View>
    {children}
  </View>;
}
function Rows({ items }: { items: [string, unknown][] }) {
  return <View style={s.table}>{items.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v], i) => <View key={k} style={[s.tableRow, i > 0 && s.tableLine]}>
    <Text style={s.tableKey}>{t(k)}</Text><Text style={s.tableValue}>{String(v)}</Text>
  </View>)}</View>;
}

export default function PlotReport({ data }: { data: PlotRecord }) {
  const [width, setWidth] = useState(0);
  // Two checks across on a wide screen, one on a phone.
  const columns = width >= 560 ? 2 : 1, read = day(data.last_read);
  const [around, setAround] = useState<Shape[]>([]), [allAllotted, setAllAllotted] = useState(false);
  const area = data.area_sqm ? `${number(data.area_sqm)} sq m (${(data.area_sqm / 4046.86).toFixed(2)} acres)` : '';
  const restricted = [...new Set((data.restricted_land || []).map(x => restriction(x.kind)))];
  const allotted = (Array.isArray(data.authority_allotments) ? data.authority_allotments : []) as Record<string, unknown>[];
  const checks: Check[] = [...(data.quick_check?.checks || []).filter(c => c.label !== 'Value at government rate'), ...(around.length ? [{ tone: 'info', label: 'Neighbouring plots', value: `${around.length}` }] : [])];
  return <View style={s.report}>
    <View style={s.hero}>
      <View style={s.bubbleBig} /><View style={s.bubbleSmall} />
      <View style={s.pill}><Ionicons name="location" size={12} color="#FFFFFF" /><Text style={s.pillText}>{t('Survey No.')}</Text></View>
      <Text accessibilityRole="header" style={s.title}>{data.plot_no}, {data.village?.name}</Text>
      <Text style={s.lead}>{[data.tehsil?.name, data.district?.name, data.state?.name].filter(Boolean).join(' • ')}</Text>
      {!!data.area_sqm && <View style={s.stats}>
        <View style={s.stat}><Text style={s.statValue}>{number(data.area_sqm)}</Text><Text style={s.statLabel}>sq m</Text></View>
        <View style={s.stat}><Text style={s.statValue}>{(data.area_sqm / 4046.86).toFixed(2)}</Text><Text style={s.statLabel}>{t('acres')}</Text></View>
      </View>}
      <View style={s.chips}>
        <View style={s.heroChip}><Ionicons name="checkmark-circle" size={13} color="#FFFFFF" /><Text style={s.heroChipText}>{t('From government source')}</Text></View>
        {!!read && <View style={s.heroChip}><Ionicons name="calendar" size={13} color="#FFFFFF" /><Text style={s.heroChipText}>{t('Read {date}', { date: read })}</Text></View>}
      </View>
      <Text style={s.heroNote}>{t('This is the revenue record, not proof of title.')}</Text>
    </View>
    {restricted.map(x => <View key={x} style={[s.alert, { backgroundColor: tone('red').tint }]}><Ionicons name="alert-circle" size={22} color={tone('red').ink} /><Text style={[s.verdictText, { color: tone('red').ink }]}>{t('Restricted')}: {t(x)}</Text></View>)}

    {!!checks.length && <View style={s.quick} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {/* The verdict: green when nothing is flagged, red otherwise, with a count of each kind of result. */}
      {(() => {
        const flagged = !!data.quick_check?.red_flags, look = tone(flagged ? 'red' : 'green');
        const count = (kind: string) => checks.filter(c => c.tone === kind).length;
        const tallies: [number, string, Tone][] = [[count('ok'), 'clear', 'green'], [count('bad') + count('warn'), 'to check', 'red'], [count('wait'), 'pending', 'orange']];
        return <View style={[s.quickTop, { backgroundColor: look.tint }]}>
          <View style={[s.shieldRing, { borderColor: look.ink }]}><Ionicons name={flagged ? 'warning' : 'shield-checkmark'} size={30} color={look.ink} /></View>
          <Text accessibilityRole="header" style={s.quickTitle}>{t('Quick check')}</Text>
          {!!data.quick_check?.summary && <Text style={[s.verdictBig, { color: look.ink }]}>{data.quick_check.summary}</Text>}
          <View style={s.tallies}>{tallies.filter(([n]) => n > 0).map(([n, label, name]) => <View key={label} style={s.tally}>
            <View style={[s.dot, { backgroundColor: tone(name).ink }]} /><Text style={s.tallyText}>{n} {t(label)}</Text>
          </View>)}</View>
        </View>;
      })()}
      <View style={s.grid}>{checks.map(c => {
        const [icon, name] = checkLooks[c.tone || ''] || ['information', 'sky'], look = tone(name);
        return <View key={c.label} style={[s.cell, { flexBasis: columns > 1 ? '46%' : '100%' }]}>
          <View style={[s.stripe, { backgroundColor: look.ink }]} />
          <View style={[s.round, { backgroundColor: look.tint }]}><Ionicons name={icon} size={20} color={look.ink} /></View>
          <View style={{ flex: 1, gap: 2 }}><Text style={s.cellLabel}>{c.label}</Text><Text style={[s.cellValue, c.tone === 'bad' && { color: look.ink }]}>{c.value}</Text>{!!c.note && <Text style={s.small}>{c.note}</Text>}</View>
        </View>;
      })}</View>
    </View>}

    <Section title="The plot">
      <Rows items={[['Survey No.', data.plot_no], ['Area on the map', area], ['Land class', data.land_class], ['Tenure', data.tenure], ['ULPIN', data.ulpin], ['Village code (state)', data.other?.dmv_code], ['Register ID', data.ipr_id], ['On the register since', data.first_seen], ['Last read from source', data.last_read],
        ['Village', data.village?.name && `${data.village.name}${data.village.lgd ? ` (LGD ${data.village.lgd})` : ''}`], ['Mandal', data.tehsil?.name], ['District', data.district?.name], ['State', data.state?.name], ['PIN code', data.pincode]]} />
    </Section>

    {!!(data.ipr_id && data.village?.lgd && data.centre && data.state?.name) && <Section title="Plot map">
      <PlotMap id={data.ipr_id!} state={data.state!.name!} village={data.village!.lgd!} centre={data.centre!} onNeighbours={setAround} />
      <Text style={s.small}>{t("From the state's village (cadastral) map. A survey sketch, not a measured boundary.")}</Text>
    </Section>}

    {!!around.length && <Section title="Neighbouring plots">
      <View style={s.chips}>{around.map(x => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push(`/survey/${x.id}` as Href)} style={s.chip}><Ionicons name="location" size={13} color={colors.green} /><Text style={s.link}>{t('Plot')} {x.plotNo}</Text></Pressable>)}</View>
    </Section>}

    {sections.map(([title, key, none]) => {
      const list = Array.isArray(data[key]) ? data[key] as unknown[] : [];
      if (!list.length && !none) return null;
      return <Section key={key} title={title}>{list.length ? <RecordCards list={list} /> : <Text style={s.muted}>{t(none!)}</Text>}</Section>;
    })}

    {!!allotted.length && <Section title="Allotted plots on this survey number">
      {(allAllotted ? allotted : allotted.slice(0, 5)).map((a, i) => <View key={i} style={s.line}><Text style={s.key}>{[a.sector, a.plot_no && `${t('Plot')} ${a.plot_no}`].filter(Boolean).join(' · ')}</Text><Text style={s.value}>{[a.use, a.size].filter(Boolean).join(' · ')}</Text></View>)}
      {allotted.length > 5 && <Pressable accessibilityRole="button" onPress={() => setAllAllotted(!allAllotted)}><Text style={s.link}>{allAllotted ? t('Show less') : t('Show all {count}', { count: allotted.length })}</Text></Pressable>}
    </Section>}

    {!!data.note && <Text style={s.small}>{data.note}</Text>}
    <Text style={s.small}>India Property Register (indiapropertyregister.com)</Text>
  </View>;
}

const s = themed(() => StyleSheet.create({
  report: { gap: 16 },
  hero: { gap: 10, overflow: 'hidden', borderRadius: 32, padding: 22, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 18px 36px -16px rgba(101,52,220,0.75)' },
  bubbleBig: { position: 'absolute', width: 170, height: 170, borderRadius: 85, top: -60, right: -40, backgroundColor: 'rgba(255,255,255,0.14)' },
  bubbleSmall: { position: 'absolute', width: 90, height: 90, borderRadius: 45, bottom: -30, right: 60, backgroundColor: 'rgba(255,255,255,0.1)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.22)' },
  pillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF', textTransform: 'uppercase' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 20, padding: 12, backgroundColor: 'rgba(255,255,255,0.18)' },
  statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  statLabel: { fontSize: 11, color: 'rgba(255,255,255,0.85)' },
  heroChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.22)' },
  heroChipText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  heroNote: { fontSize: 11, color: 'rgba(255,255,255,0.8)' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, padding: 14 },
  table: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', alignItems: 'stretch' },
  tableLine: { borderTopWidth: 1, borderColor: colors.line },
  tableKey: { width: '44%', paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: colors.muted, backgroundColor: colors.soft, borderRightWidth: 1, borderColor: colors.line },
  tableValue: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, fontWeight: '700', color: colors.ink },
  title: { fontSize: 30, fontWeight: '800', color: '#FFFFFF' },
  lead: { fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.92)' },
  quick: { borderRadius: 28, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden', boxShadow: '0 16px 34px -18px rgba(101,52,220,0.55)' },
  quickTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase', color: colors.muted },
  dot: { width: 9, height: 9, borderRadius: 5 },
  verdictText: { flex: 1, fontSize: 14, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 },
  cell: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingVertical: 12, paddingRight: 12, paddingLeft: 16, overflow: 'hidden', boxShadow: '0 8px 18px -14px rgba(101,52,220,0.6)' },
  quickTop: { alignItems: 'center', gap: 6, paddingVertical: 20, paddingHorizontal: 16 },
  shieldRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  verdictBig: { fontSize: 18, lineHeight: 24, fontWeight: '800', textAlign: 'center' },
  tallies: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  tally: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: colors.surface },
  tallyText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  cellLabel: { fontSize: 12, color: colors.muted },
  cellValue: { fontSize: 15, fontWeight: '800', color: colors.ink },
  section: { gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 28, padding: 14, backgroundColor: colors.surface, boxShadow: '0 14px 30px -20px rgba(101,52,220,0.5)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, padding: 6 },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  heading: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  line: { flexDirection: 'row', gap: 10, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 8 },
  key: { width: '42%', fontSize: 13, color: colors.muted },
  value: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.ink, textAlign: 'right' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.soft },
  link: { color: colors.green, fontWeight: '700', fontSize: 13 },
}));
