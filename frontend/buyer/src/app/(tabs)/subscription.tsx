import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import BillingSummaryCard from '../../BillingSummaryCard';
import { rupees, shortDate, useBilling, type Payment, type Summary } from '../../billing';
import { Intro, Screen } from '../../components';
import PlanCards from '../../PlanCards';
import { colors, styles as s, themed } from '../../theme';
import { t } from '../../i18n';

export default function Subscription() {
  const summary = useBilling<Summary>('billing/summary'), payments = useBilling<{ payments: Payment[] }>('billing/payments');
  const [, setChanged] = useState(0);
  return <Screen>
    <Intro title={t('Plans')} subtitle={t('Open every property and contact sellers for as long as your plan is active.')} />
    {/* Plans first: payment history answers sooner, and would otherwise show above them and then jump down. */}
    {summary.data ? <>
      <BillingSummaryCard access={summary.data} links={false} />
      <PlanCards summary={summary.data} onChange={() => { summary.reload(); payments.reload(); setChanged(n => n + 1); }} />
      <View style={s.panel}>
        <Text style={s.heading}>{t('Payment history')}</Text>
        {payments.data?.payments.length ? payments.data.payments.map(p => <View key={p.id} style={st.row}>
          <View style={{ flex: 1, gap: 2 }}><Text style={st.name}>{t(p.planName)}</Text><Text style={st.small}>{shortDate(p.created)}{p.paymentId ? ` · ${p.paymentId}` : ''}</Text></View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}><Text style={st.name}>{rupees(p.amountPaise)}</Text><Text style={[st.small, p.status === 'paid' && { color: colors.emerald }, p.status === 'failed' && { color: colors.danger }]}>{t(p.status === 'paid' ? 'Paid' : p.status === 'failed' ? 'Failed' : p.status === 'refunded' ? 'Refunded' : 'Not completed')}</Text></View>
        </View>) : <Text style={s.subtitle}>{payments.error || t('No payments yet.')}</Text>}
      </View>
    </> : summary.error ? <Text style={s.subtitle}>{summary.error}</Text> : <ActivityIndicator accessibilityLabel={t('Loading plans…')} color={colors.green} />}
  </Screen>;
}

const st = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  small: { fontSize: 12, color: colors.muted },
}));
