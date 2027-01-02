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
  const [stars, setStars] = useState(0);
  const slots = visitSlots(), day = slots.find(d => d.key === dayKey) || slots[0];
  // A visit whose time has passed asks for a rating instead of a change of time.
  const over = v.current?.canRate ? v.current : null;
  const active = v.current && !over && (v.current.status === 'Proposed' || v.current.status === 'Confirmed') ? v.current : null;
  const shownStars = stars || over?.myRating || 0;
  const done = async (ok: Promise<boolean>) => { if (await ok) { setPicking(false); setTime(''); } };
  if (!v.signedIn) return null;

  const picker = <View style={st.picker}>
    {/* Each day as a small calendar leaf: weekday, date and month. */}
    <View style={st.wrap}>{slots.map(d => { const on = day?.key === d.key, part = (options: Intl.DateTimeFormatOptions) => d.date.toLocaleDateString(dateLocale(), options); return <Pressable key={d.key} accessibilityRole="button" accessibilityLabel={part({ weekday: 'long', day: 'numeric', month: 'long' })} accessibilityState={{ selected: on }} onPress={() => { setDayKey(d.key); setTime(''); }} style={({ pressed }) => [st.day, on && st.dayOn, pressed && st.pressed]}>
      <Text style={[st.dayName, on && st.chipTextOn]}>{part({ weekday: 'short' })}</Text>
      <Text style={[st.dayNumber, on && st.chipTextOn]}>{part({ day: 'numeric' })}</Text>
      <Text style={[st.dayName, on && st.chipTextOn]}>{part({ month: 'short' })}</Text>
    </Pressable>; })}</View>
    <View style={st.wrap}>{day?.times.map(d => { const key = d.toISOString(), on = time === key; return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setTime(key)} style={({ pressed }) => [st.time, on && st.timeOn, pressed && st.pressed]}>
      <Ionicons name={d.getHours() < 15 ? 'sunny' : 'partly-sunny'} size={16} color={on ? '#FFFFFF' : '#E39A2D'} />
      <Text style={[st.chipText, on && st.chipTextOn]}>{d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })}</Text>
    </Pressable>; })}</View>
    <Pressable accessibilityRole="button" disabled={!time || v.busy} onPress={() => void done(active ? v.reschedule(time) : v.request(time))} style={({ pressed }) => [st.primary, (!time || v.busy) && st.waiting, pressed && st.pressed]}><Ionicons name="paper-plane" size={17} color={!time || v.busy ? colors.green : '#FFFFFF'} /><Text style={[st.primaryText, (!time || v.busy) && { color: colors.green }]}>{active ? t('Propose this time') : t('Request this visit')}</Text></Pressable>
  </View>;

  return <View style={st.card}>
    <View style={st.head}><View style={st.badge}><Ionicons name="calendar" size={18} color="#FFFFFF" /></View><Text style={st.title}>{t('Site visit')}</Text></View>
    {over ? <>
      <View style={st.banner}>
        <View style={{ flex: 1, gap: 6, alignItems: 'center' }}>
          <Text style={st.ask}>{over.myRating ? t('Your rating of this seller') : t('How was your visit? Rate the seller')}</Text>
          <View style={st.stars}>{[1, 2, 3, 4, 5].map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('{count} out of 5 stars', { count: n })} accessibilityState={{ selected: shownStars === n }} hitSlop={4} onPress={() => setStars(n)} style={({ pressed }) => pressed && st.pressed}><Ionicons name={n <= shownStars ? 'star' : 'star-outline'} size={34} color="#F2A516" /></Pressable>)}</View>
        </View>
      </View>
      {!!stars && stars !== over.myRating && <Pressable accessibilityRole="button" disabled={v.busy} onPress={() => void v.rate(stars).then(ok => { if (ok) setStars(0); })} style={({ pressed }) => [st.primary, v.busy && { opacity: 0.6 }, pressed && st.pressed]}><Text style={st.primaryText}>{t('Submit rating')}</Text></Pressable>}
      {!!v.enquiry && <Pressable accessibilityRole="button" accessibilityState={{ expanded: picking }} onPress={() => setPicking(p => !p)} style={st.ghost}><Text style={st.ghostText}>{t('Book another visit')}</Text></Pressable>}
      {picking && !!v.enquiry && picker}
    </> : active ? <>
      <View style={st.banner}><Ionicons name={active.status === 'Confirmed' ? 'checkmark-circle' : 'time'} size={22} color={colors.green} /><Text style={st.when}>{when(active.scheduled)}</Text></View>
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
  card: { borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14, gap: 12, boxShadow: '0 6px 18px rgba(101,52,220,0.08)' },
  badge: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.soft, backgroundImage: gradients.soft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  when: { flex: 1, color: colors.ink, fontSize: 17, fontWeight: '800' },
  status: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  note: { color: colors.muted, fontSize: 13 },
  picker: { gap: 12 },
  ask: { color: colors.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  stars: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { width: '22.6%', maxWidth: 84, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft, alignItems: 'center' },
  dayOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: colors.green, boxShadow: '0 6px 14px rgba(101,52,220,0.3)' },
  dayName: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  dayNumber: { color: colors.green, fontSize: 20, fontWeight: '800', lineHeight: 26 },
  time: { flexGrow: 1, flexBasis: 120, minHeight: 44, flexDirection: 'row', gap: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  timeOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: colors.green, boxShadow: '0 6px 14px rgba(101,52,220,0.3)' },
  chipText: { color: colors.green, fontSize: 14, fontWeight: '700' },
  chipTextOn: { color: '#fff' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  primary: { minHeight: 48, borderRadius: 999, flexDirection: 'row', gap: 8, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  // Before a time is chosen: a quiet button rather than a faded one.
  waiting: { backgroundColor: colors.soft, backgroundImage: gradients.soft },
  primarySmall: { minHeight: 40, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  ghost: { minHeight: 40, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: colors.green, fontWeight: '600', fontSize: 14 },
  error: { color: colors.danger, fontSize: 13 },
}));
