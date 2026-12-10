import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Intro, Screen } from '../../components';
import { useNotifications } from '../../notifications';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import { t } from '../../i18n';

// What sellers have written back about your enquiries. Opening this screen marks everything as read.
export default function Notifications() {
  const store = useBuyer(), { notices, lastSeen, markSeen, ready, signedIn } = useNotifications();
  // Keep the "new" highlight for this visit even after the list is marked as read.
  const before = useRef<number | null>(null);
  if (before.current === null && ready) before.current = lastSeen;
  useEffect(() => { if (ready && signedIn) { void store.refreshEnquiries(); const timer = setTimeout(markSeen, 1500); return () => clearTimeout(timer); } }, [ready, signedIn, notices.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Screen>
    <Intro title={t('News from sellers.')} subtitle={t('Replies, accepted enquiries and follow-ups from the sellers you wrote to.')} />
    {!signedIn ? <Empty title={t('Sign in to see seller replies.')} message={t('Your notifications appear here once you have sent an enquiry.')} />
      : !notices.length ? <Empty title={t('Nothing new yet.')} message={t('When a seller replies to your enquiry, you will see it here.')} />
        : notices.map(n => {
          const fresh = Date.parse(n.at) > (before.current ?? lastSeen), property = store.listings.find(p => p.id === n.propertyId);
          return <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.title}. ${property?.title || 'Property'}`} onPress={() => router.push({ pathname: '/chats', params: { id: n.enquiryId } })} style={[s.panel, fresh && { borderColor: colors.green, borderWidth: 2 }]}>
            <View style={s.between}><Text style={s.eyebrow}>{fresh ? `${t('NEW')} · ` : ''}{t(n.title).toUpperCase()}</Text><Ionicons name={n.title.includes('declined') ? 'close-circle-outline' : n.title.includes('accepted') ? 'checkmark-circle-outline' : 'chatbubble-ellipses-outline'} size={22} color={colors.green} /></View>
            <Text style={s.heading}>{property?.title || t('Property enquiry')}</Text>
            <Text style={s.subtitle}>{t(n.body)}</Text>
            <Text style={s.location}>{new Date(n.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
          </Pressable>;
        })}
  </Screen>;
}
