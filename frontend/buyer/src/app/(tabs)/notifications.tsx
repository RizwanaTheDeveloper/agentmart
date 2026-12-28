import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Intro, Screen } from '../../components';
import { useNotifications } from '../../notifications';
import { useBuyer } from '../../state';
import { colors, gradients, isDarkTheme, themed } from '../../theme';
import { dateLocale, t } from '../../i18n';

type Notice = ReturnType<typeof useNotifications>['notices'][number];
// Each kind of notice has its own icon and colour, like Seller Studio's notifications: new listings blue, offers orange,
// an accepted enquiry green, a declined one pink, and seller replies purple.
function look(n: Notice): { icon: keyof typeof Ionicons.glyphMap; tone: string; tint: string } {
  const dark = isDarkTheme();
  if (n.kind === 'promotions') return { icon: 'megaphone-outline', tone: '#E8913B', tint: dark ? '#3A2A1C' : '#FFF1E0' };
  if (n.kind === 'savedSearches') return { icon: 'bookmark-outline', tone: '#7A3DD8', tint: dark ? '#2A2040' : '#EFE7FB' };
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
  if (before === null && ready) setBefore(lastSeen);
  useEffect(() => { if (ready && signedIn) { void store.refreshEnquiries(); const timer = setTimeout(markSeen, 1500); return () => clearTimeout(timer); } }, [ready, signedIn, notices.length]); // eslint-disable-line react-hooks/exhaustive-deps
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
    <Intro noEyebrow title={t('Notifications')} subtitle="" />
    {!signedIn ? empty(t('Sign in to see notifications.'), t('New matching properties and seller updates appear here.'))
      : !notices.length ? empty(t('Nothing new yet.'), t('New matching properties and seller updates will appear here.'))
        : <View style={n.card}>{notices.map((x, k) => {
          const fresh = Date.parse(x.at) > (before ?? lastSeen), property = store.listings.find(p => p.id === x.propertyId), l = look(x);
          return <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${fresh ? t('NEW') + '. ' : ''}${t(x.title)}. ${property?.title || 'Property'}`} onPress={() => x.app ? setAppNotice(x) : x.enquiryId === undefined && ['listings', 'promotions', 'savedSearches', 'priceDrops', 'visits'].includes(x.kind) ? router.push({ pathname: '/property/[id]', params: { id: x.propertyId } }) : router.push({ pathname: '/enquiries', params: { id: x.enquiryId || '' } })} style={({ pressed }) => [n.row, k > 0 && n.divider, fresh && n.fresh, pressed && n.pressed]}>
            <View style={[n.bubble, { backgroundColor: l.tint }]}><Ionicons name={l.icon} size={20} color={l.tone} /></View>
            <View style={n.body}>
              <View style={n.titleRow}><Text numberOfLines={1} style={n.title}>{t(x.title)}</Text>{fresh && <View accessibilityLabel={t('NEW')} style={n.dot} />}</View>
              <Text numberOfLines={1} style={n.property}>{x.app ? t('iSmart Realty') : property?.title || (x.enquiryId === undefined ? x.title : t('Property enquiry'))}</Text>
              {!!x.body && <Text numberOfLines={2} style={n.text}>{t(x.body)}</Text>}
              <Text style={n.time}>{new Date(x.at).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>;
        })}</View>}
    <Modal visible={appNotice !== null} transparent animationType="fade" onRequestClose={() => setAppNotice(null)}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setAppNotice(null)} style={n.popupBackdrop}>
        <Pressable accessibilityViewIsModal style={n.popupCard} onPress={() => undefined}>
          <View style={n.popupIcon}><Ionicons name="sparkles-outline" size={24} color={colors.green} /></View>
          <Text style={n.popupTitle}>{appNotice ? t(appNotice.title) : ''}</Text>
          <Text style={n.popupBody}>{appNotice ? t(appNotice.body) : ''}</Text>
          <Pressable accessibilityRole="button" onPress={() => setAppNotice(null)} style={({ pressed }) => [n.popupButton, pressed && n.pressed]}><Text style={n.exploreText}>{t('Close')}</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  </Screen>;
}

// The same soft look as Seller Studio's notifications sheet (seller/app/cute-pages.css).
const n = themed(() => StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden', boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  fresh: { backgroundColor: colors.soft, backgroundImage: gradients.soft },
  pressed: { opacity: 0.85 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 40, paddingVertical: 4 },
  backText: { color: colors.green, fontWeight: '700', fontSize: 15 },
  bubble: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green, backgroundImage: gradients.primary },
  property: { fontSize: 13, fontWeight: '600', color: colors.green },
  text: { fontSize: 13, lineHeight: 18, color: colors.muted },
  time: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  empty: { alignItems: 'center', gap: 8, padding: 28, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 6, backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -14px rgba(101,52,220,0.7)' },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', maxWidth: 320 },
  explore: { marginTop: 10, paddingHorizontal: 22, minHeight: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' },
  exploreText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(15,23,42,0.5)' },
  popupCard: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, padding: 24, borderRadius: 24, backgroundColor: colors.surface },
  popupIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  popupTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  popupBody: { fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  popupButton: { alignSelf: 'stretch', minHeight: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, marginTop: 6 },
}));
