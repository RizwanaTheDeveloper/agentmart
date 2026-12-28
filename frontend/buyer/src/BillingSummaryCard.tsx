import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import CoinIcon from './CoinIcon';
import { shortDate, type Access } from './billing';
import { colors, gradients, themed } from './theme';
import { t } from './i18n';

// The buyer's balance, free views and plan at a glance. Used on Discover, Profile, Plans and Wallet.
export default function BillingSummaryCard({ access, links = true }: { access: Access; links?: boolean }) {
  const plan = access.subscription;
  const stats = [
    { icon: 'sparkles-outline', value: String(access.coins), label: t('Coins') },
    { icon: 'eye-outline', value: `${access.freeViewsLeft}/${access.freeViews}`, label: t('Free views left') },
    { icon: 'ribbon-outline', value: plan?.active ? t(plan.planName) : t(plan ? 'Expired' : 'Free'), label: plan ? t(plan.active ? 'Until {date}' : 'Ended {date}', { date: shortDate(plan.expires) }) : t('No plan') },
  ] as const;
  return <View style={s.card}>
    <View style={s.stats}>{stats.map(item => <View key={item.icon} style={s.stat}>{item.icon === 'sparkles-outline' ? <CoinIcon size={18} /> : <Ionicons name={item.icon} size={18} color={colors.green} />}<Text style={s.value} numberOfLines={1}>{item.value}</Text><Text style={s.label}>{item.label}</Text></View>)}</View>
    {links && <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/subscription')} style={s.primary}><Text style={s.primaryText}>{t(plan?.active ? 'Manage plan' : 'View plans')}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/wallet')} style={s.secondary}><Text style={s.secondaryText}>{t('Open wallet')}</Text></Pressable>
    </View>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 12, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, backgroundImage: gradients.soft, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, backgroundColor: colors.surface },
  value: { fontSize: 18, fontWeight: '800', color: colors.ink },
  label: { fontSize: 11, textAlign: 'center', color: colors.muted },
  primary: { flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  secondary: { flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  secondaryText: { color: colors.green, fontSize: 14, fontWeight: '700' },
}));
