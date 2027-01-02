import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { buyerApi, type BuyerVisit } from './api';
import { AppText as Text } from './AppText';
import { dateLocale, t } from './i18n';
import { useBuyer } from './state';
import { colors, gradients, themed } from './theme';
import { visitsChanged } from './visits';

const words = ['Very bad', 'Bad', 'Okay', 'Good', 'Excellent'];

// After a site visit, a sheet rises asking the buyer to rate the seller, like after a ride. It is offered once per visit:
// "Not now" puts it away for good, and the stars stay on the property page.
export default function RatingPopup() {
  const store = useBuyer();
  const token = store.session?.token, userId = store.session?.user.id || '';
  const [visit, setVisit] = useState<BuyerVisit | null>(null);
  const [stars, setStars] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const asked = 'rating-asked:' + userId;

  const check = useCallback(async () => {
    if (!token) return setVisit(null);
    try {
      const [{ visits }, skipped] = await Promise.all([buyerApi<{ visits: BuyerVisit[] }>('visits', { token }), AsyncStorage.getItem(asked)]);
      const skip = new Set<string>(skipped ? JSON.parse(skipped) : []);
      setVisit(visits.find(v => v.canRate && !v.myRating && !skip.has(v.id)) || null);
    } catch { /* Asked again at the next check. */ }
  }, [token, asked]);
  // Checked when the app opens, when it comes back to the front, and every minute while it stays open.
  useEffect(() => {
    const first = setTimeout(() => void check(), 1500);
    const timer = setInterval(() => { if (AppState.currentState === 'active') void check(); }, 60000);
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') void check(); });
    return () => { clearTimeout(first); clearInterval(timer); subscription.remove(); };
  }, [check]);

  if (!visit || !token) return null;
  const property = store.listings.find(p => p.id === visit.propertyId), seller = property?.seller || t('Seller');
  const close = () => { setVisit(null); setStars(0); setError(''); };
  async function later() {
    const id = visit!.id;
    close();
    try {
      const old = JSON.parse(await AsyncStorage.getItem(asked) || '[]') as string[];
      await AsyncStorage.setItem(asked, JSON.stringify([...old, id].slice(-100)));
    } catch { /* It is only asked again. */ }
  }
  async function submit() {
    setBusy(true); setError('');
    try {
      await buyerApi(`visits/${visit!.id}/rate`, { method: 'POST', token, body: { stars } });
      close(); visitsChanged();
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }

  return <Modal visible transparent animationType="slide" onRequestClose={() => void later()}>
    <View style={st.shade}>
      <SafeAreaView edges={['bottom']} style={st.sheet}>
        <View style={st.handle} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => void later()} hitSlop={10} style={st.close}><Ionicons name="close" size={22} color={colors.ink} /></Pressable>
        <View style={st.avatar}><Text style={st.initial}>{seller.trim().charAt(0).toUpperCase()}</Text></View>
        <Text accessibilityRole="header" style={st.title}>{t('How was your site visit?')}</Text>
        <Text style={st.name}>{seller}</Text>
        <Text numberOfLines={2} style={st.detail}>{[property?.title, new Date(visit.scheduled).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}</Text>
        <View style={st.stars}>{[1, 2, 3, 4, 5].map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('{count} out of 5 stars', { count: n })} accessibilityState={{ selected: stars === n }} onPress={() => setStars(n)} style={({ pressed }) => [st.star, pressed && st.pressed]}><Ionicons name={n <= stars ? 'star' : 'star-outline'} size={40} color="#F2A516" /></Pressable>)}</View>
        <Text style={st.word}>{stars ? t(words[stars - 1]!) : t('Tap a star to rate the seller')}</Text>
        {!!error && <Text accessibilityRole="alert" style={st.error}>{t(error)}</Text>}
        <Pressable accessibilityRole="button" disabled={!stars || busy} onPress={() => void submit()} style={({ pressed }) => [st.primary, (!stars || busy) && { opacity: 0.5 }, pressed && st.pressed]}><Text style={st.primaryText}>{t('Submit rating')}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => void later()} hitSlop={8} style={st.later}><Text style={st.laterText}>{t('Not now')}</Text></Pressable>
      </SafeAreaView>
    </View>
  </Modal>;
}

const st = themed(() => StyleSheet.create({
  shade: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(7,18,61,0.5)' },
  sheet: { width: '100%', maxWidth: 520, alignItems: 'center', backgroundColor: colors.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 14, gap: 6 },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 10 },
  avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
  title: { color: colors.ink, fontSize: 20, fontWeight: '800', marginTop: 8, textAlign: 'center' },
  name: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  stars: { flexDirection: 'row', gap: 6, marginTop: 12 },
  star: { padding: 4 },
  word: { color: colors.green, fontSize: 14, fontWeight: '700', marginBottom: 10 },
  error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  primary: { alignSelf: 'stretch', minHeight: 52, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  later: { paddingVertical: 10, paddingHorizontal: 20 },
  laterText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  close: { position: 'absolute', top: 14, right: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
}));
