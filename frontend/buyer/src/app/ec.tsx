import { gradients } from '../palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { colors, themed } from '../theme';
import { t } from '../i18n';

// The Encumbrance Certificate (EC) is searched on the state registration department's own website, free of charge.
// The app explains what to have ready and opens the official site; it no longer uses a paid EC service.
const sites = [
  { state: 'Andhra Pradesh', name: 'IGRS Andhra Pradesh', url: 'https://registration.ec.ap.gov.in/ecSearch' },
  { state: 'Telangana', name: 'Registration and Stamps Department, Telangana', url: 'https://registration.telangana.gov.in/' },
];
const steps = [
  'Find the document number, the year of registration and the Sub-Registrar office (SRO) on the sale deed, or the survey number and village of the property.',
  'Open your state\'s official site below and choose Encumbrance Search (EC).',
  'Enter the details, choose a period (ideally the last 30 years) and complete the captcha.',
  'Read the list of registered transactions: sales, gifts and mortgages. Download or print it for your records.',
];

export default function EncumbranceCertificate() {
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}><ScrollView contentContainerStyle={s.content}>
    <View style={s.card}>
      <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={s.back}><Text style={s.link}>{t('‹ Back')}</Text></Pressable>
      <Text accessibilityRole="header" style={s.title}>{t('Encumbrance Certificate (EC)')}</Text>
      <Text style={s.text}>{t('An EC lists the registered transactions on a property, such as sales, gifts and mortgages. It shows whether there are registered loans or claims on it. You can search it yourself, free, on the state registration website.')}</Text>
      <Text style={s.label}>{t('How to get it')}</Text>
      {steps.map((step, i) => <View key={i} style={s.step}><Text style={s.number}>{i + 1}</Text><Text style={s.stepText}>{t(step)}</Text></View>)}
      <Text style={s.label}>{t('Official websites')}</Text>
      {sites.map(site => <Pressable key={site.url} accessibilityRole="link" accessibilityLabel={`${t(site.state)}: ${site.name}`} onPress={() => void Linking.openURL(site.url)} style={s.site}>
        <View style={{ flex: 1 }}><Text style={s.siteState}>{t(site.state)}</Text><Text style={s.siteName}>{site.name}</Text></View>
        <Ionicons name="open-outline" size={20} color="white" />
      </Pressable>)}
      <Text style={s.hint}>{t('The EC shows registered transactions only. Unregistered agreements and court cases are not included, so also check the title documents and ask the seller for the original papers.')}</Text>
    </View>
  </ScrollView></SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page }, content: { padding: 18, alignItems: 'center' },
  card: { width: '100%', maxWidth: 560, padding: 22, gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20, backgroundColor: colors.surface },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }, link: { color: colors.green, fontSize: 16, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 },
  text: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: 6 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  number: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.soft, color: colors.green, textAlign: 'center', lineHeight: 26, fontWeight: '800', overflow: 'hidden' },
  stepText: { flex: 1, color: colors.ink, fontSize: 15, lineHeight: 22 },
  site: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.green, backgroundImage: gradients.primary },
  siteState: { color: 'white', fontSize: 16, fontWeight: '800' }, siteName: { color: 'white', fontSize: 13, opacity: 0.9 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
}));
