import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Primary, PropertyGrid, Screen } from '../../components';
import { useBuyer } from '../../state';
import { colors, gradients, themed } from '../../theme';
import { t } from '../../i18n';

// Saved properties under a soft pastel header: a heart bubble, the title and how many are saved.
export default function Saved() {
  const store = useBuyer();
  const properties = store.listings.filter(p => store.saved.includes(p.id));
  return <Screen>
    <View style={st.hero}>
      {/* Little floating hearts */}
      <Ionicons name="heart" size={18} color="rgba(214,58,189,0.22)" style={[st.float, { right: 18, top: 12 }]} />
      <Ionicons name="heart" size={12} color="rgba(101,52,220,0.22)" style={[st.float, { right: 46, top: 34 }]} />
      <Ionicons name="sparkles" size={14} color="rgba(101,52,220,0.25)" style={[st.float, { right: 24, bottom: 14 }]} />
      <View style={st.bubble}><Ionicons name="heart" size={24} color="#fff" /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text accessibilityRole="header" style={st.title}>{t('Your favourites, all together.')}</Text>
        <Text style={st.sub}>{t('A little closer to finding the right place.')}</Text>
        {store.ready && properties.length > 0 && <View style={st.count}><Ionicons name="bookmark" size={12} color="#fff" /><Text style={st.countText}>{t('{count} saved', { count: properties.length })}</Text></View>}
      </View>
    </View>
    {!store.ready ? store.connectionError && !store.loading ? <View style={{ gap: 12, alignItems: 'center', paddingVertical: 24 }}><Text accessibilityRole="alert" style={[st.sub, { textAlign: 'center' }]}>{t('Your saved properties could not be loaded. Check your connection and try again.')}</Text><Primary label={t('Try again')} onPress={() => { void store.refresh(); }} /></View> : <ActivityIndicator color={colors.green} /> : properties.length ? <PropertyGrid properties={properties} /> : <Empty title={t('Your shortlist starts here.')} message={t('Tap the heart on a property to keep it here.')} />}
  </Screen>;
}

const st = themed(() => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, paddingRight: 56, borderRadius: 26, overflow: 'hidden', backgroundColor: colors.soft, backgroundImage: gradients.soft, borderWidth: 1, borderColor: colors.line, boxShadow: '0 14px 34px -20px rgba(101,52,220,0.5)' },
  float: { position: 'absolute' },
  bubble: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 10px 20px -8px rgba(214,58,189,0.7)' },
  title: { fontSize: 21, fontWeight: '900', color: colors.ink, letterSpacing: -0.4, lineHeight: 26 },
  sub: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  count: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary },
  countText: { color: '#fff', fontSize: 12, fontWeight: '800' },
}));
