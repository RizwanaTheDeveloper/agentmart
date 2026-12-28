import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { AppText as Text } from './AppText';
import BillingSummaryCard from './BillingSummaryCard';
import CoinIcon from './CoinIcon';
import PlanCards from './PlanCards';
import { useBilling, type Access, type Summary } from './billing';
import { colors, themed } from './theme';
import { t } from './i18n';

// Shown instead of a property's details when the free views are used up and there is no plan.
export default function Paywall({ access, unlocking, error, onUnlock, onSubscribed }: { access: Access; unlocking: boolean; error: string; onUnlock: () => void; onSubscribed: () => void }) {
  const { data, error: loadError, reload } = useBilling<Summary>('billing/summary');
  const enough = access.coins >= access.unlockCost;
  return <View style={{ gap: 16 }}>
    <Animated.View entering={ZoomIn.duration(300)} style={s.hero}>
      <View style={s.lock}><Ionicons name="lock-closed" size={28} color={colors.green} /></View>
      <Text accessibilityRole="header" style={s.title}>{t('Unlock this property')}</Text>
      <Text style={s.text}>{t('You have used your {count} free property views. Choose a plan, or use coins for this property.', { count: access.freeViews })}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !enough || unlocking }} disabled={!enough || unlocking} onPress={onUnlock} style={[s.coin, (!enough || unlocking) && { opacity: 0.55 }]}>
        <CoinIcon size={20} />
        <Text style={s.coinText}>{unlocking ? t('Please wait...') : t('Unlock for {cost} coins', { cost: access.unlockCost })}</Text>
      </Pressable>
      {!enough && <Text style={s.text}>{t('You have {count} coins, which is not enough.', { count: access.coins })}</Text>}
      {!!error && <Text accessibilityRole="alert" style={[s.text, { color: colors.danger }]}>{error}</Text>}
    </Animated.View>
    <BillingSummaryCard access={access} />
    {data ? <PlanCards summary={data} onChange={() => { reload(); onSubscribed(); }} /> : <Text style={s.text}>{loadError || t('Loading plans…')}</Text>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  hero: { alignItems: 'center', gap: 10, padding: 22, borderRadius: 28, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  lock: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  text: { fontSize: 14, lineHeight: 21, color: colors.muted, textAlign: 'center' },
  coin: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 22, borderRadius: 999, borderWidth: 2, borderColor: colors.green },
  coinText: { color: colors.green, fontSize: 15, fontWeight: '700' },
}));
