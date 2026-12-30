import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import type { Shape } from './plot-geometry';
import PlotMap from './PlotMap';
import { Readout } from './RecordServices';
import { colors, themed } from './theme';

// The full report of one plot from India Property Register: the quick check, the plot, its map and every kind of record held.
type Named = { lgd?: number; name?: string };
type Check = { tone?: string; label?: string; value?: string; note?: string };
type Rate = { land_use?: string; zone?: string; locality?: string; rate_inr?: number; per?: string; year?: string };
export type PlotRecord = {
  ipr_id?: string; plot_no?: string; area_sqm?: number; land_class?: string; tenure?: string; pincode?: string; ulpin?: string; first_seen?: string; last_read?: string; note?: string;
  other?: { dmv_code?: string }; village?: Named; tehsil?: Named; district?: Named; state?: Named; centre?: { lat: number; lon: number };
  quick_check?: { summary?: string; red_flags?: number; checks?: Check[] }; government_rates?: Rate[]; restricted_land?: { kind?: string; reference?: string }[];
  [key: string]: unknown;
};

const number = (n: number) => n.toLocaleString('en-IN');
const restriction = (kind = '') => kind === 'prohibited_22a' ? 'Prohibited from registration (s.22A)' : kind.replace(/_/g, ' ');
// The other kinds of record, each shown when the register holds some.
const sections: [string, string, string?][] = [
  ['Charges and encumbrances', 'charges', 'None listed in this service.'], ['Court cases', 'court_cases', 'None listed in this service.'], ['Revenue court cases', 'revenue_court_cases'],
  ['Deeds', 'deeds'], ['Land record changes', 'mutations'], ['Land records', 'land_records'], ['Planning', 'planning'], ['Plans and maps', 'plans'], ['Documents', 'documents'],
  ['Notices', 'notices'], ['Building permissions', 'building_permissions'], ['RERA projects', 'rera_projects'], ['Buildings', 'buildings'], ['Property tax', 'property_tax'], ['Land acquisition in the village', 'acquisition_in_village'],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={s.section}><Text accessibilityRole="header" style={s.heading}>{t(title)}</Text>{children}</View>;
}
function Rows({ items }: { items: [string, unknown][] }) {
  return <>{items.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => <View key={k} style={s.line}><Text style={s.key}>{t(k)}</Text><Text style={s.value}>{String(v)}</Text></View>)}</>;
}

export default function PlotReport({ data }: { data: PlotRecord }) {
  const [around, setAround] = useState<Shape[]>([]), [allRates, setAllRates] = useState(false), [allAllotted, setAllAllotted] = useState(false);
  const area = data.area_sqm ? `${number(data.area_sqm)} sq m (${(data.area_sqm / 4046.86).toFixed(2)} acres)` : '';
  const restricted = [...new Set((data.restricted_land || []).map(x => restriction(x.kind)))];
  const rates = data.government_rates || [], allotted = (Array.isArray(data.authority_allotments) ? data.authority_allotments : []) as Record<string, unknown>[];
  const checks: Check[] = [...(data.quick_check?.checks || []), ...(around.length ? [{ tone: 'info', label: 'Neighbouring plots', value: `${around.length}` }] : [])];
  return <View style={s.report}>
    <Text accessibilityRole="header" style={s.title}>{t('Survey No.')} {data.plot_no}, {data.village?.name}</Text>
    <Text style={s.muted}>{[data.village?.name, data.tehsil?.name, data.district?.name, data.state?.name].filter(Boolean).join(', ')}{area ? ` · ${area}` : ''}{data.last_read ? ` · ${t('Read {date}', { date: data.last_read })}` : ''}</Text>
    {restricted.map(x => <Text key={x} style={s.flag}>{t('Restricted')}: {t(x)}</Text>)}

    {!!checks.length && <Section title="Quick check">
      {!!data.quick_check?.summary && <Text style={data.quick_check.red_flags ? s.flag : s.link}>● {data.quick_check.summary}</Text>}
      <View style={s.grid}>{checks.map(c => <View key={c.label} style={s.check}>
        <Ionicons name={c.tone === 'bad' ? 'close-circle' : c.tone === 'ok' ? 'checkmark-circle' : c.tone === 'warn' ? 'warning' : c.tone === 'wait' ? 'time' : 'information-circle'} size={20} color={c.tone === 'bad' ? colors.danger : colors.green} />
        <View style={{ flex: 1 }}><Text style={s.small}>{c.label}</Text><Text style={[s.checkValue, c.tone === 'bad' && { color: colors.danger }]}>{c.value}</Text>{!!c.note && <Text style={s.small}>{c.note}</Text>}</View>
      </View>)}</View>
    </Section>}

    <Section title="The plot">
      <Rows items={[['Survey No.', data.plot_no], ['Area on the map', area], ['Land class', data.land_class], ['Tenure', data.tenure], ['ULPIN', data.ulpin], ['Village code (state)', data.other?.dmv_code], ['Register ID', data.ipr_id], ['On the register since', data.first_seen], ['Last read from source', data.last_read],
        ['Village', data.village?.name && `${data.village.name}${data.village.lgd ? ` (LGD ${data.village.lgd})` : ''}`], ['Mandal', data.tehsil?.name], ['District', data.district?.name], ['State', data.state?.name], ['PIN code', data.pincode]]} />
    </Section>

    {!!(data.ipr_id && data.village?.lgd && data.centre && data.state?.name) && <Section title="Plot map">
      <PlotMap id={data.ipr_id!} state={data.state!.name!} village={data.village!.lgd!} centre={data.centre!} onNeighbours={setAround} />
      <Text style={s.small}>{t("From the state's village (cadastral) map. A survey sketch, not a measured boundary.")}</Text>
    </Section>}

    {!!around.length && <Section title="Neighbouring plots">
      <View style={s.chips}>{around.map(x => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push(`/survey/${x.id}` as Href)} style={s.chip}><Text style={s.link}>{x.plotNo}</Text></Pressable>)}</View>
    </Section>}

    {!!rates.length && <Section title="Government land rate">
      {(allRates ? rates : rates.slice(0, 6)).map((r, i) => <View key={i} style={s.line}><Text style={s.key}>{r.land_use}</Text><Text style={s.value}>₹{number(r.rate_inr || 0)}{r.per ? ` / ${r.per}` : ''}{r.year ? ` (${r.year})` : ''}</Text></View>)}
      {rates.length > 6 && <Pressable accessibilityRole="button" onPress={() => setAllRates(!allRates)}><Text style={s.link}>{allRates ? t('Show less') : t('Show all {count}', { count: rates.length })}</Text></Pressable>}
    </Section>}

    {sections.map(([title, key, none]) => {
      const list = Array.isArray(data[key]) ? data[key] as unknown[] : [];
      if (!list.length && !none) return null;
      return <Section key={key} title={title}>{list.length ? <Readout value={list} depth={1} /> : <Text style={s.muted}>{t(none!)}</Text>}</Section>;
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
  report: { gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  flag: { fontSize: 13, fontWeight: '700', color: colors.danger },
  section: { gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.surface },
  heading: { fontSize: 16, fontWeight: '800', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  check: { flexDirection: 'row', gap: 8, flexGrow: 1, flexBasis: 140 },
  checkValue: { fontSize: 14, fontWeight: '800', color: colors.ink },
  line: { flexDirection: 'row', gap: 10, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 7 },
  key: { width: '42%', fontSize: 13, color: colors.muted },
  value: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.soft },
  link: { color: colors.green, fontWeight: '700', fontSize: 13 },
}));
