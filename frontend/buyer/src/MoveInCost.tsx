import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import type { BuyerListing } from './data/listings';
import { money } from './components';
import { t } from './i18n';
import { colors, themed } from './theme';
import { rentalMoveIn } from './rental';
import { hasValue, propertyDetailLabels } from '../../shared/property-fields';

// Nothing shows when the listing is not a rental or the seller has not said the advance and commission.

export default function MoveInCost({ property: p }: { property: BuyerListing }) {
  const c = rentalMoveIn(p);
  if (!c) return null;
  const i = p.insights || {};
  const line = (label: string, value: string, strong?: boolean) => <View style={s.row}><Text style={[s.label, strong && s.strong]}>{label}</Text><Text style={[s.value, strong && s.strong]}>{value}</Text></View>;
  const terms = ['leaseMonths', 'lockInMonths', 'noticeDays', 'rentIncreasePct', 'maintenanceIncluded', 'preferredTenants'].filter(k => hasValue(i[k]));
  const unit = (k: string) => k === 'leaseMonths' || k === 'lockInMonths' ? ` ${t('months')}` : k === 'noticeDays' ? ` ${t('days')}` : k === 'rentIncreasePct' ? '% ' + t('a year') : '';
  return <View style={s.card}>
    <View style={s.head}><Ionicons name="wallet-outline" size={18} color={colors.green} /><Text style={s.title}>{t('Cost to move in')}</Text></View>
    {line(t('First month rent'), money(c.rent))}
    {line(`${t('Advance / deposit')} (${c.advanceMonths} ${t(c.advanceMonths === 1 ? 'month' : 'months')})`, money(c.advance))}
    {line(`${t('Agent commission')} (${t(c.commissionNote)})`, c.commission ? money(c.commission) : t('Nil'))}
    <View style={s.divider} />
    {line(t('Total to move in'), money(c.total), true)}
    {terms.length > 0 && <View style={s.terms}>{terms.map(k => <Text key={k} style={s.term}>{t(propertyDetailLabels[k])}: {String(i[k])}{unit(k)}</Text>)}</View>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { borderWidth: 1, borderColor: 'rgba(237,227,241,0.9)', backgroundColor: colors.surface, borderRadius: 22, padding: 18, gap: 10, boxShadow: '0 10px 28px rgba(101,52,220,0.09)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 }, title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 }, label: { flex: 1, fontSize: 13, color: colors.muted, lineHeight: 20 }, value: { fontSize: 13, color: colors.ink, fontWeight: '600' },
  strong: { fontSize: 15, color: colors.green, fontWeight: '800' }, divider: { height: 1, backgroundColor: colors.soft },
  terms: { gap: 4, paddingTop: 4 }, term: { fontSize: 12, color: colors.muted, lineHeight: 18 },
}));
