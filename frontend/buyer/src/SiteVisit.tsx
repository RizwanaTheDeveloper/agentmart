import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, gradients, themed } from './theme';
import { dateLocale, t } from './i18n';
import { useVisits, visitSlots } from './visits';

const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Book, confirm, reschedule or cancel a visit to this property. The seller confirms a time the buyer proposes.
export default function SiteVisit({ propertyId }: { propertyId: string }) {
  const v = useVisits(propertyId);
  const [picking, setPicking] = useState(false), [dayKey, setDayKey] = useState(''), [time, setTime] = useState('');
  const slots = visitSlots(), day = slots.find(d => d.key === dayKey) || slots[0];
  const active = v.current && (v.current.status === 'Proposed' || v.current.status === 'Confirmed') ? v.current : null;
  const done = async (ok: Promise<boolean>) => { if (await ok) { setPicking(false); setTime(''); } };
  if (!v.signedIn) return null;

  const picker = <View style={st.picker}>
    <View style={st.wrap}>{slots.map(d => <Pressable key={d.key} accessibilityRole="button" accessibilityState={{ selected: day?.key === d.key }} onPress={() => { setDayKey(d.key); setTime(''); }} style={[st.chip, day?.key === d.key && st.chipOn]}><Text style={[st.chipText, day?.key === d.key && st.chipTextOn]}>{d.date.toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })}</Text></Pressable>)}</View>
    <View style={st.wrap}>{day?.times.map(d => { const key = d.toISOString(); return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: time === key }} onPress={() => setTime(key)} style={[st.chip, time === key && st.chipOn]}><Text style={[st.chipText, time === key && st.chipTextOn]}>{d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })}</Text></Pressable>; })}</View>
    <Pressable accessibilityRole="button" disabled={!time || v.busy} onPress={() => void done(active ? v.reschedule(time) : v.request(time))} style={[st.primary, (!time || v.busy) && { opacity: 0.5 }]}><Text style={st.primaryText}>{active ? t('Propose this time') : t('Request this visit')}</Text></Pressable>
  </View>;

  return <View style={st.card}>
    <View style={st.head}><Ionicons name="calendar-outline" size={20} color={colors.green} /><Text style={st.title}>{t('Site visit')}</Text></View>
    {active ? <>
      <Text style={st.when}>{when(active.scheduled)}</Text>
      <Text style={st.status}>{active.status === 'Confirmed' ? t('Confirmed. We will remind you a day before and 2 hours before.') : active.proposedBy === 'buyer' ? t('Waiting for the seller to confirm this time.') : t('The seller proposed this time. Please confirm it or suggest another.')}</Text>
      {!active.canChange ? <Text style={st.note}>{t('This visit starts soon. Please call the seller to change it.')}</Text> : <View style={st.wrap}>
        {active.status === 'Proposed' && active.proposedBy === 'seller' && <Pressable accessibilityRole="button" disabled={v.busy} onPress={() => void v.confirm()} style={st.primarySmall}><Text style={st.primaryText}>{t('Confirm')}</Text></Pressable>}
        {active.canReschedule && <Pressable accessibilityRole="button" onPress={() => setPicking(p => !p)} style={st.ghost}><Text style={st.ghostText}>{t('Change time')}</Text></Pressable>}
        <Pressable accessibilityRole="button" disabled={v.busy} onPress={() => void v.cancel()} style={st.ghost}><Text style={st.ghostText}>{t('Cancel visit')}</Text></Pressable>
      </View>}
      {picking && active.canReschedule && picker}
    </> : !v.enquiry ? <Text style={st.status}>{t('Send an enquiry to the seller first, then you can pick a time to visit.')}</Text> : <>
      {v.current?.status === 'Cancelled' && <Text style={st.note}>{t('Your earlier visit was cancelled.')}</Text>}
      <Text style={st.status}>{t('Pick a day and time. The seller will confirm it.')}</Text>
      {picker}
    </>}
    {!!v.error && <Text style={st.error}>{t(v.error)}</Text>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  when: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  status: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  note: { color: colors.muted, fontSize: 13 },
  picker: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderColor: colors.green },
  chipText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  primary: { minHeight: 46, borderRadius: 14, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  primarySmall: { minHeight: 40, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  ghost: { minHeight: 40, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: colors.green, fontWeight: '600', fontSize: 14 },
  error: { color: colors.danger, fontSize: 13 },
}));
