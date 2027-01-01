import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../../AppText';
import ToolsView from '../../buyer-tools/ToolsView';
import { masterPlanDocument } from '../../master-plan/document';
import { masterPlanDictionary } from '../../master-plan/translate';
import { band, bands } from '../../record-tones';
import { colors, gradients, themed } from '../../theme';
import { t } from '../../i18n';

export default function MasterPlan() {
  const [channel] = useState(() => `master-plan-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [html] = useState(() => masterPlanDocument(channel, undefined, masterPlanDictionary()));
  const [error, setError] = useState('');
  const onError = useCallback((message: string) => setError(message), []);
  return <SafeAreaView edges={['left', 'right']} style={s.screen}>
    <View style={[s.head, band('violet')]}>
      <View style={s.bubble} /><View style={s.bubbleSmall} />
      <View style={s.icon}><Ionicons name="layers-outline" size={22} color={bands.violet[1]} /></View>
      <Text accessibilityRole="header" style={s.title}>{t('CRDA master plan')}</Text>
    </View>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <ToolsView html={html} channel={channel} destination="crda" onError={onError} />
  </SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, minHeight: 0, backgroundColor: colors.background, backgroundImage: gradients.page },
  // The same colour band as the record pages (RecordServices.tsx).
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 12, padding: 12, borderRadius: 24, overflow: 'hidden', boxShadow: '0 18px 34px -18px rgba(40,20,90,0.6)' },
  bubble: { position: 'absolute', right: -34, top: -54, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.13)' },
  bubbleSmall: { position: 'absolute', right: 70, bottom: -38, width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.09)' },
  icon: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  title: { flex: 1, fontSize: 19, lineHeight: 25, fontWeight: '800', color: '#FFFFFF' },
  error: { marginHorizontal: 18, marginTop: 10, color: colors.danger, fontSize: 13 },
}));
