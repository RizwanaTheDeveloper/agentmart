import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Intro, Screen } from '../../components';
import { useNotifications } from '../../notifications';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import { dateLocale, t } from '../../i18n';

// What sellers have written back about your enquiries. Opening this screen marks everything as read.
export default function Notifications() {
  const store = useBuyer(), { notices, lastSeen, markSeen, ready, signedIn } = useNotifications();
  // Keep the "new" highlight for this visit even after the list is marked as read.
  const [before, setBefore] = useState<number | null>(null);
  if (before === null && ready) setBefore(lastSeen);
  useEffect(() => { if (ready && signedIn) { void store.refreshEnquiries(); const timer = setTimeout(markSeen, 1500); return () => clearTimeout(timer); } }, [ready, signedIn, notices.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Screen>
    <Intro noEyebrow title={t('Notifications')} subtitle="" />
    {!signedIn ? <Empty title={t('Sign in to see notifications.')} message={t('New matching properties and seller updates appear here.')} />
      : !notices.length ? <Empty title={t('Nothing new yet.')} message={t('New matching properties and seller updates will appear here.')} />
        : notices.map(n => {
          const fresh = Date.parse(n.at) > (before ?? lastSeen), property = store.listings.find(p => p.id === n.propertyId);
          return <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.title}. ${property?.title || 'Property'}`} onPress={() => n.kind === 'listings' || n.kind === 'promotions' ? router.push({ pathname: '/property/[id]', params: { id: n.propertyId } }) : router.push({ pathname: '/chats', params: { id: n.enquiryId || '' } })} style={[s.panel, fresh && { borderColor: colors.green, borderWidth: 2 }]}>
            <View style={s.between}><Text style={s.eyebrow}>{fresh ? `${t('NEW')} · ` : ''}{t(n.title).toUpperCase()}</Text><Ionicons name={n.kind === 'promotions' ? 'megaphone-outline' : n.kind === 'listings' ? 'home-outline' : n.title.includes('declined') ? 'close-circle-outline' : n.title.includes('accepted') ? 'checkmark-circle-outline' : 'chatbubble-ellipses-outline'} size={22} color={colors.green} /></View>
            <Text style={s.heading}>{property?.title || (n.kind === 'listings' || n.kind === 'promotions' ? n.title : t('Property enquiry'))}</Text>
            <Text style={s.subtitle}>{t(n.body)}</Text>
            <Text style={s.location}>{new Date(n.at).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' })}</Text>
          </Pressable>;
        })}
  </Screen>;
}
