import { StyleSheet, View } from 'react-native';
import { courtCaseLines, courtHasNames, courtNameNote, type CourtCase } from '../../shared/court-case';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { colors, themed } from './theme';

// Everything known about one court case, the same wherever a case opens in the buyer app.
export default function CourtCaseDetails({ found }: { found: CourtCase }) {
  return <>
    {courtCaseLines(found).map(([label, value]) => <View key={label} style={s.line}><Text style={s.key}>{t(label)}</Text><Text style={s.value}>{value}</Text></View>)}
    {courtHasNames(found) && <Text style={s.note}>{t(courtNameNote)}</Text>}
    {!!found.orderList?.length && <Text style={s.group}>{t('Orders')}</Text>}
    {found.orderList?.map((x, i) => <View key={'o' + i} style={s.line}><Text style={s.key}>{x.date || '—'}</Text><Text style={s.value}>{t(x.type)}</Text></View>)}
    {found.hearings.length > 0 && <Text style={s.group}>{t('Hearing history')}</Text>}
    {found.hearings.map((x, i) => <View key={'h' + i} style={s.line}><Text style={s.key}>{x.date}</Text><View style={s.hearing}><Text style={s.text}>{x.purpose || '—'}</Text>{!!x.note && <Text style={s.note}>{x.note}</Text>}</View></View>)}
  </>;
}

const s = themed(() => StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  key: { width: '40%', fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  group: { fontSize: 13, fontWeight: '800', color: colors.green, marginTop: 6 },
  hearing: { flex: 1, gap: 2 },
  text: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
}));
