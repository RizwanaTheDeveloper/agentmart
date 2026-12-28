import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AppText as Text } from '../../AppText';
import BillingSummaryCard from '../../BillingSummaryCard';
import CoinIcon from '../../CoinIcon';
import { shortDate, useBilling, type Wallet } from '../../billing';
import { Intro, Screen } from '../../components';
import { colors, gradients, styles as s, themed } from '../../theme';
import { t } from '../../i18n';

const labels: Record<string, string> = { signup: 'Welcome coins', unlock: 'Property unlocked', admin_credit: 'Added by support', admin_debit: 'Removed by support' };

export default function WalletScreen() {
  const { data, error } = useBilling<Wallet>('billing/wallet');
  if (!data) return <Screen><Intro title={t('Wallet')} subtitle={error || t('Loading your wallet…')} /></Screen>;
  return <Screen>
    <Intro title={t('Wallet')} subtitle={t('One property costs {cost} coins after your free views.', { cost: data.unlockCost })} />
    <Animated.View entering={FadeInDown.duration(350)} style={st.balance}>
      <Text style={st.caption}>{t('Available coins')}</Text>
      <View style={st.total}><CoinIcon size={40} /><Text style={st.amount}>{data.coins}</Text></View>
      <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
        {([['Free coins', data.freeCoins], ['Earned', data.earned], ['Spent', data.spent]] as const).map(([label, value]) => <View key={label} style={st.tile}><View style={st.figure}><CoinIcon size={16} /><Text style={st.tileValue}>{value}</Text></View><Text style={st.caption}>{t(label)}</Text></View>)}
      </View>
    </Animated.View>
    <BillingSummaryCard access={data} />
    <View style={s.panel}>
      <Text style={s.heading}>{t('Coin history')}</Text>
      {data.transactions.map(x => <View key={x.id} style={st.row}>
        <Ionicons name={x.amount > 0 ? 'arrow-down-circle' : 'arrow-up-circle'} size={24} color={x.amount > 0 ? colors.emerald : colors.danger} />
        <View style={{ flex: 1, gap: 2 }}><Text style={st.name}>{t(labels[x.kind] || x.kind)}</Text><Text style={st.small}>{`${shortDate(x.created)} · ${new Date(x.created).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`}{x.kind.startsWith('admin') ? ` · ${x.note}` : ''}</Text></View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}><View style={st.figure}><Text style={[st.name, { color: x.amount > 0 ? colors.emerald : colors.danger }]}>{x.amount > 0 ? '+' : ''}{x.amount}</Text><CoinIcon size={15} /></View><Text style={st.small}>{t('Balance {count}', { count: x.balanceAfter })}</Text></View>
      </View>)}
    </View>
  </Screen>;
}

const st = themed(() => StyleSheet.create({
  balance: { alignItems: 'center', gap: 12, padding: 20, borderRadius: 28, backgroundColor: colors.green, backgroundImage: gradients.primary },
  caption: { fontSize: 12, color: '#FFFFFF', textAlign: 'center' },
  total: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  figure: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  amount: { fontSize: 48, fontWeight: '800', color: '#FFFFFF' },
  tile: { flex: 1, alignItems: 'center', gap: 2, padding: 10, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)' },
  tileValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  small: { fontSize: 12, color: colors.muted },
}));
