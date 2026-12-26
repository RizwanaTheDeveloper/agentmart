import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Intro, Screen } from '../../components';
import CourtCaseCard from '../../CourtCaseCard';
import { t } from '../../i18n';
import RecordServices from '../../RecordServices';
import { colors, themed } from '../../theme';

// The Legal tab: free property record services as tiles, and the official record searches and legal notes.
export default function Legal() {
  return <Screen>
    <Intro noEyebrow title={t('Legal')} subtitle={t('Check land records, taxes, court cases and approvals before you pay.')} />
    <RecordServices />
    <CourtCaseCard />
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/tools?view=legal')} style={[st.card, st.row]}>
      <Ionicons name="library-outline" size={22} color={colors.green} /><Text style={st.linkText}>{t('Official record searches and legal notes')}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  </Screen>;
}

const st = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
}));
