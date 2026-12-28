import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AppText as Text } from './AppText';
import { buyerApi } from './api';
import CoinIcon from './CoinIcon';
import { billingChanged, shortDate, type Order, type Plan, type Summary } from './billing';
import RazorpayCheckout from './RazorpayCheckout';
import { useResponsive } from './responsive';
import { useBuyerAuth } from './state';
import { colors, gradients, themed } from './theme';
import { t } from './i18n';

const duration = (months: number) => months === 1 ? t('1 month') : t('{count} months', { count: months });

// The plan cards and the whole payment: order on the server, Razorpay checkout, then verification on the server.
export default function PlanCards({ summary, onChange }: { summary: Summary; onChange: () => void }) {
  const { getToken } = useBuyerAuth(), { width } = useResponsive();
  const [order, setOrder] = useState<Order | null>(null), [busy, setBusy] = useState(''), [message, setMessage] = useState(''), [failed, setFailed] = useState(false);
  const current = summary.subscription?.active ? summary.subscription : null;
  const say = (text: string, bad = false) => { setMessage(text); setFailed(bad); };

  async function subscribe(plan: Plan) {
    if (busy) return;
    setBusy(plan.id); say('');
    try { setOrder(await buyerApi<Order>('billing/orders', { method: 'POST', token: await getToken(), body: { planId: plan.id } })); }
    catch (e) { say((e as Error).message, true); setBusy(''); }
  }
  async function confirm(paid: Order, paymentId: string, signature: string) {
    setOrder(null); say(t('Confirming your payment…'));
    try {
      const result = await buyerApi<{ status: string }>('billing/verify', { method: 'POST', token: await getToken(), body: { orderId: paid.orderId, paymentId, signature } });
      say(result.status === 'paid' ? t('Payment successful. Your plan is active.') : t('Your payment is being confirmed. Your plan starts as soon as it is, usually within a few minutes.'));
    } catch {
      say(t('We could not confirm the payment yet. If money was taken, your plan will start automatically; do not pay again. Check Payment history shortly.'), true);
    } finally { setBusy(''); onChange(); billingChanged(); }
  }
  async function fail(paid: Order, reason: string) {
    setOrder(null); setBusy(''); say(reason, true);
    await buyerApi('billing/failed', { method: 'POST', token: await getToken(), body: { orderId: paid.orderId, reason } }).catch(() => undefined);
    onChange();
  }

  return <View style={{ gap: 12 }}>
    {!!message && <Text accessibilityRole="alert" style={[s.message, failed && { color: colors.danger }]}>{message}</Text>}
    {!summary.paymentsAvailable && <Text style={s.note}>{t('Online payments are not available yet. Please try again later.')}</Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {summary.plans.map((plan, index) => <Animated.View key={plan.id} entering={FadeInDown.delay(index * 90).duration(350)} style={[s.card, width < 760 ? { width: '100%' } : { flex: 1, minWidth: 230 }, plan.recommended && s.best]}>
        {plan.recommended && <View style={s.badge}><Ionicons name="sparkles" size={12} color="#FFFFFF" /><Text style={s.badgeText}>{t('Recommended')}</Text></View>}
        <Text style={s.name}>{t(plan.name)}</Text>
        {/* Plan prices are shown in coins (1 coin = ₹1). Razorpay charges the same amount in rupees. */}
        <View accessibilityLabel={t('{count} coins', { count: plan.pricePaise / 100 })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><CoinIcon size={28} /><Text style={s.price}>{(plan.pricePaise / 100).toLocaleString('en-IN')}</Text><Text style={s.note}>{duration(plan.months)}</Text></View>
        <View style={{ gap: 7, flexGrow: 1 }}>{plan.benefits.map(benefit => <View key={benefit} style={{ flexDirection: 'row', gap: 8 }}><Ionicons name="checkmark-circle" size={17} color={colors.emerald} /><Text style={s.benefit}>{t(benefit)}</Text></View>)}</View>
        {current?.planId === plan.id && <Text style={s.active}>{t('Active until {date}', { date: shortDate(current.expires) })}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('Subscribe Now')} ${plan.name}`} accessibilityState={{ disabled: !!busy || !summary.paymentsAvailable }} disabled={!!busy || !summary.paymentsAvailable} onPress={() => void subscribe(plan)} style={({ pressed }) => [s.button, (!!busy || !summary.paymentsAvailable) && { opacity: 0.55 }, pressed && { transform: [{ scale: 0.98 }] }]}>
          <Text style={s.buttonText}>{busy === plan.id ? t('Please wait...') : current ? t(current.planId === plan.id ? 'Renew' : 'Switch to this plan') : t('Subscribe Now')}</Text>
        </Pressable>
      </Animated.View>)}
    </View>
    {!!current && <Text style={s.note}>{t('A renewal or new plan starts when your current one ends, so you keep all the time you paid for.')}</Text>}
    <Text style={s.note}>{t('1 coin = ₹1. You pay the amount in rupees. Plans do not renew automatically.')}</Text>
    {order && <RazorpayCheckout order={order} onPaid={r => void confirm(order, r.paymentId, r.signature)} onFailed={reason => void fail(order, reason)} onClose={() => { setOrder(null); setBusy(''); }} />}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 26, borderWidth: 1, borderColor: colors.line, padding: 18, gap: 12, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  best: { borderWidth: 2, borderColor: colors.green },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.green, backgroundImage: gradients.primary },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  price: { fontSize: 32, fontWeight: '800', letterSpacing: -1, color: colors.green },
  benefit: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted },
  message: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: colors.emerald },
  active: { fontSize: 13, fontWeight: '700', color: colors.emerald },
  button: { minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
}));
