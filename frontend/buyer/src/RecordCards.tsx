import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { colors, themed } from './theme';

// Deeds, court cases, planning and the other lists of a plot report, one card a record. The first field present names the
// card; the register's internal codes are left out.
type Entry = Record<string, unknown>;
const titles = ['deed_type', 'name', 'court', 'title', 'type', 'kind', 'case_no'];
const dates = ['reg_date', 'registered_on', 'next_hearing', 'hearing_on', 'filed_on', 'mutation_date', 'date', 'on_date', 'published_on'];
const statuses = ['status', 'plan_status'];
const internal = /^(kind|label|source|read_on|as_of|match|match_basis|detail|sro_code|office_slug|doc_year|plan_year|id|ipr_id|url|api|slug|page|lat|lon)$|_(id|code|slug|url|api)$/i;
const money = /consideration|value|amount|price|dues?|tax|emd/i;
const names: Record<string, string> = { doc_no: 'Document no.', sro_name: 'Sub-Registrar office', consideration: 'Sale amount', market_value: 'Market value', case_no: 'Case no.', cnr: 'CNR', reference: 'Reference', plan: 'Plan', authority: 'Authority' };

const words = (v: string) => { const x = v.replace(/_/g, ' ').trim(); return x.charAt(0).toUpperCase() + x.slice(1); };
const plain = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : '';

function Card({ entry }: { entry: Entry }) {
  const titleKey = titles.find(k => plain(entry[k])), dateKey = dates.find(k => plain(entry[k]));
  const status = statuses.map(k => plain(entry[k])).find(Boolean);
  const rows = Object.entries(entry).filter(([k, v]) => k !== titleKey && k !== dateKey && !statuses.includes(k) && !internal.test(k) && plain(v) && !/^https?:/.test(plain(v)));
  const shown = (key: string, value: unknown) => {
    if (key === 'doc_no' && plain(entry.doc_year)) return `${plain(value)} / ${plain(entry.doc_year)}`;
    const amount = Number(value);
    return money.test(key) && Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : plain(value);
  };
  return <View style={s.card}>
    <Text style={s.title}>{titleKey ? words(plain(entry[titleKey])) : t('Record')}</Text>
    {!!(dateKey || status) && <View style={s.tags}>
      {!!dateKey && <View style={s.tag}><Ionicons name="calendar-outline" size={12} color={colors.green} /><Text style={s.tagText}>{plain(entry[dateKey])}</Text></View>}
      {!!status && <View style={s.tag}><Text style={s.tagText}>{words(status)}</Text></View>}
    </View>}
    {rows.map(([key, value]) => <View key={key} style={s.row}><Text style={s.key}>{t(names[key] || words(key))}</Text><Text style={[s.value, money.test(key) && s.money]}>{shown(key, value)}</Text></View>)}
  </View>;
}

export default function RecordCards({ list }: { list: unknown[] }) {
  const [all, setAll] = useState(false);
  const entries = list.filter((x): x is Entry => !!x && typeof x === 'object' && !Array.isArray(x));
  return <>
    {(all ? entries : entries.slice(0, 3)).map((entry, i) => <Card key={i} entry={entry} />)}
    {entries.length > 3 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} style={s.more}>
      <Text style={s.tagText}>{all ? t('Show less') : t('Show all {count}', { count: entries.length })}</Text><Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={14} color={colors.green} />
    </Pressable>}
  </>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 6, borderRadius: 24, backgroundColor: colors.soft, padding: 16 },
  title: { fontSize: 15, fontWeight: '800', color: colors.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.surface },
  tagText: { fontSize: 12, fontWeight: '700', color: colors.green },
  row: { flexDirection: 'row', gap: 10, paddingTop: 3 },
  key: { width: '40%', fontSize: 12, lineHeight: 18, color: colors.muted },
  value: { flex: 1, textAlign: 'right', fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  money: { fontWeight: '800', color: colors.green },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.soft },
}));
