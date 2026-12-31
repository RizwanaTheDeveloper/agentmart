import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { groupByDay, noticeTime } from '../../../../shared/notice-days';
import { Screen } from '../../components';
import { useNotifications } from '../../notifications';
import { useBuyer } from '../../state';
import { colors, gradients, isDarkTheme, themed } from '../../theme';
import { dateLocale, t } from '../../i18n';

type Notice = ReturnType<typeof useNotifications>['notices'][number];
// Each kind of notice has its own icon and colour, like Seller Studio's notifications: new listings blue, offers orange,
// an accepted enquiry green, a declined one pink, and seller replies purple.
function look(n: Notice): { icon: keyof typeof Ionicons.glyphMap; tone: string; tint: string } {
  const dark = isDarkTheme();
  if (n.app) return { icon: 'sparkles', tone: dark ? '#F07BD6' : '#C92FB4', tint: dark ? '#411F37' : '#FDE6F6' };
  if (n.kind === 'promotions') return { icon: 'megaphone-outline', tone: '#E8913B', tint: dark ? '#3A2A1C' : '#FFF1E0' };
  if (n.kind === 'savedSearches') return { icon: 'bookmark-outline', tone: dark ? '#B894F6' : '#7A3DD8', tint: dark ? '#2A2040' : '#EFE7FB' };
  if (n.kind === 'priceDrops') return { icon: 'trending-down-outline', tone: '#1E9E6A', tint: dark ? '#1B3229' : '#E3F6EE' };
  if (n.kind === 'visits') return { icon: 'alarm-outline', tone: '#E8913B', tint: dark ? '#3A2A1C' : '#FFF1E0' };
  if (n.kind === 'listings') return { icon: 'home-outline', tone: '#3B8FE8', tint: dark ? '#1C2C40' : '#E6F1FD' };
  if (n.title.includes('declined')) return { icon: 'close-circle-outline', tone: '#D63A6B', tint: dark ? '#3F2030' : '#FDE8EE' };
  if (n.title.includes('accepted')) return { icon: 'checkmark-circle-outline', tone: '#1E9E6A', tint: dark ? '#1B3229' : '#E3F6EE' };
  return { icon: 'chatbubble-ellipses-outline', tone: colors.green, tint: colors.soft };
}

// What sellers have written back about your enquiries. Opening this screen marks everything as read.
export default function Notifications() {
  const store = useBuyer(), { notices, lastSeen, markSeen, ready, signedIn } = useNotifications();
  // Keep the "new" highlight for this visit even after the list is marked as read.
  const [before, setBefore] = useState<number | null>(null);
  // The iSmart Realty welcome message opens here, in a popup, instead of leaving the screen.
  const [appNotice, setAppNotice] = useState<Notice | null>(null);
  // Moves on every minute, so "Today" stays right while the screen is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  if (before === null && ready) setBefore(lastSeen);
  useEffect(() => { if (ready && signedIn) { void store.refreshEnquiries(); const timer = setTimeout(markSeen, 1500); return () => clearTimeout(timer); } }, [ready, signedIn, notices.length, store.joined]); // eslint-disable-line react-hooks/exhaustive-deps
  const isFresh = (x: Notice) => Date.parse(x.at) > (before ?? lastSeen);
  const freshCount = notices.filter(isFresh).length;
  const open = (x: Notice) => x.app ? setAppNotice(x)
    : x.enquiryId === undefined && ['listings', 'promotions', 'savedSearches', 'priceDrops', 'visits'].includes(x.kind) ? router.push({ pathname: '/property/[id]', params: { id: x.propertyId } })
      : router.push({ pathname: '/enquiries', params: { id: x.enquiryId || '' } });
  const empty = (title: string, message: string) => <View style={n.empty}>
    <View style={n.emptyIcon}><Ionicons name="notifications-outline" size={30} color="#FFFFFF" /></View>
    <Text style={n.emptyTitle}>{title}</Text><Text style={n.emptyText}>{message}</Text>
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/discover')} style={({ pressed }) => [n.explore, pressed && n.pressed]}><Text style={n.exploreText}>{t('Explore properties')}</Text></Pressable>
  </View>;
  return <Screen>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={n.back}>
      <Ionicons name="arrow-back" size={24} color={colors.green} />
      <Text style={n.backText}>{t('Back')}</Text>
    </Pressable>
    {!!store.connectionError && <Text accessibilityRole="alert" style={n.text}>{store.connectionError}</Text>}
    <View style={n.hero}>
      <View style={n.heroGlow} /><View style={n.heroGlowSmall} />
      <View style={n.heroBell}><Ionicons name="notifications" size={26} color="#FFFFFF" /></View>
      <View style={n.heroBody}>
        <Text accessibilityRole="header" style={n.heroTitle}>{t('Notifications')}</Text>
        {signedIn && ready && <Text style={n.heroText}>{freshCount ? `${freshCount} ${t('New')}` : t('You are all caught up')}</Text>}
      </View>
    </View>
    {!signedIn ? empty(t('Sign in to see notifications.'), t('New matching properties and seller updates appear here.'))
      : !notices.length ? empty(t('Nothing new yet.'), t('New matching properties and seller updates will appear here.'))
        : groupByDay(notices, now).map(group => <View key={group.day} style={n.group}>
          <Text accessibilityRole="header" style={n.day}>{t(group.day)}</Text>
          {group.items.map(x => {
            const fresh = isFresh(x), property = store.listings.find(p => p.id === x.propertyId), l = look(x), time = noticeTime(x.at, now, dateLocale());
            const about = x.app ? t('iSmart Realty') : property?.title || (x.enquiryId === undefined ? '' : t('Property enquiry'));
            return <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={[fresh && t('NEW'), t(x.title), about, time].filter(Boolean).join('. ')} onPress={() => open(x)} style={({ pressed }) => [n.card, fresh && n.fresh, pressed && n.pressed]}>
              <View style={[n.bubble, { backgroundColor: l.tint }]}><Ionicons name={l.icon} size={22} color={l.tone} /></View>
              <View style={n.body}>
                <View style={n.titleRow}><Text numberOfLines={2} style={n.title}>{t(x.title)}</Text>{fresh && <View style={n.pill}><Text style={n.pillText}>{t('NEW')}</Text></View>}</View>
                {!!about && <Text numberOfLines={1} style={n.property}>{about}</Text>}
                {!!x.body && <Text numberOfLines={2} style={n.text}>{t(x.body)}</Text>}
                {!!time && <View style={n.timeRow}><Ionicons name="time-outline" size={13} color={colors.muted} /><Text style={n.time}>{time}</Text></View>}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>;
          })}
        </View>)}
    <Modal visible={appNotice !== null} transparent animationType="fade" onRequestClose={() => setAppNotice(null)}>
      <Pressable accessibilityLabel={t('Close')} onPress={() => setAppNotice(null)} style={n.popupBackdrop}>
        <View accessibilityViewIsModal style={n.popupCard}>
          <View style={n.popupIcon}><Ionicons name="sparkles" size={26} color="#FFFFFF" /></View>
          <Text accessibilityRole="header" style={n.popupTitle}>{appNotice ? t(appNotice.title) : ''}</Text>
          <Text style={n.popupBody}>{appNotice ? t(appNotice.body) : ''}</Text>
          <Pressable accessibilityRole="button" onPress={() => setAppNotice(null)} style={({ pressed }) => [n.popupButton, pressed && n.pressed]}><Text style={n.exploreText}>{t('Close')}</Text></Pressable>
        </View>
      </Pressable>
    </Modal>
  </Screen>;
}

// The same soft look as Seller Studio's notifications sheet (seller/app/cute-pages.css).
const n = themed(() => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, borderRadius: 26, overflow: 'hidden', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 16px 30px -18px rgba(101,52,220,0.75)' },
  heroGlow: { position: 'absolute', right: -34, top: -46, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.13)' },
  heroGlowSmall: { position: 'absolute', right: 74, bottom: -34, width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.1)' },
  heroBell: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  heroBody: { flex: 1, minWidth: 0, gap: 3 },
  heroTitle: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: '#FFFFFF' },
  heroText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#FFFFFF' },
  group: { gap: 10 },
  day: { fontSize: 14, fontWeight: '700', color: colors.muted, paddingHorizontal: 4 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, boxShadow: '0 12px 26px -20px rgba(101,52,220,0.5)' },
  fresh: { borderColor: isDarkTheme() ? '#5D437F' : '#DCC8FA', backgroundColor: colors.soft, backgroundImage: gradients.soft },
  pressed: { opacity: 0.85 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 40, paddingVertical: 4 },
  backText: { color: colors.green, fontWeight: '700', fontSize: 15 },
  bubble: { width: 48, height: 48, borderRadius: 17, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary },
  pillText: { fontSize: 10.5, lineHeight: 15, fontWeight: '800', color: '#FFFFFF' },
  property: { fontSize: 13, fontWeight: '600', color: colors.green },
  text: { fontSize: 13, lineHeight: 18, color: colors.muted },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  time: { fontSize: 12, color: colors.muted },
  empty: { alignItems: 'center', gap: 8, padding: 28, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 6, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -14px rgba(101,52,220,0.7)' },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', maxWidth: 320 },
  explore: { marginTop: 10, paddingHorizontal: 22, minHeight: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' },
  exploreText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(15,23,42,0.5)' },
  popupCard: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, padding: 24, borderRadius: 24, backgroundColor: colors.surface },
  popupIcon: { width: 60, height: 60, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary },
  popupTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  popupBody: { fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  popupButton: { alignSelf: 'stretch', minHeight: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, marginTop: 6 },
}));
