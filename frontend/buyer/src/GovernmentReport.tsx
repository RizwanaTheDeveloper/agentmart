// The full government report of one listing, on the property page: every record India Property Register has for its plot, village
// and district (land record, RERA, restricted lists, land rates, court cases, land transfers, the village map, RERA projects and
// auctions nearby), in one tap. The server builds it without people's names; each part is drawn like "All government records".
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { viewBlocks } from '../../shared/register-view';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { Blocks } from './RecordTools';
import { registerReport, registerToolRun, type RegisterReport } from './register';
import { colors, themed } from './theme';

export default function GovernmentReport({ propertyId, token }: { propertyId: string; token?: string }) {
  const [report, setReport] = useState<RegisterReport | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  // A plot id in a table opens that plot's record under the report.
  const [plots, setPlots] = useState<{ id: string; data?: unknown; error?: string }[]>([]);
  async function open() {
    if (!token || busy) return;
    setBusy(true); setError('');
    try { setReport(await registerReport(propertyId, token)); }
    catch (e) { setError(e instanceof Error ? e.message : t('The report could not be loaded. Try again later.')); }
    finally { setBusy(false); }
  }
  async function openPlot(id: string) {
    if (!token || plots.some(p => p.id === id)) return;
    setPlots(list => [...list, { id }]);
    try { const answer = await registerToolRun('plot', { ipr_id: id }, token); setPlots(list => list.map(p => p.id === id ? { id, data: answer.data } : p)); }
    catch (e) { setPlots(list => list.map(p => p.id === id ? { id, error: e instanceof Error ? e.message : '' } : p)); }
  }
  return <View style={st.section}>
    <Text style={st.label}>{t('Full government report')}</Text>
    {!report && <>
      <Text style={st.muted}>{t('Every government record for this plot, its village and district in one place: land record, RERA, restricted lists, land rates, court cases, land transfers, the village map, RERA projects and auctions nearby.')}</Text>
      {token
        ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void open()} style={[st.button, busy && { opacity: 0.6 }]}>
            {busy ? <ActivityIndicator color="white" /> : <Ionicons name="document-text-outline" size={18} color="white" />}
            <Text style={st.buttonText}>{t(busy ? 'Collecting the records…' : 'Get the full report')}</Text>
          </Pressable>
        : <Text style={st.muted}>{t('Sign in to get the full government report.')}</Text>}
      {!!error && <Text accessibilityRole="alert" style={st.warn}>{error}</Text>}
    </>}
    {report && <View style={{ gap: 14 }}>
      <Text style={st.fact}><Text style={st.factKey}>{t('Place')}: </Text>{report.place || t('Not matched')}</Text>
      {!report.matched && <Text style={st.warn}>{t("This listing's village could not be matched in the land records, so only district records are shown.")}</Text>}
      {report.parts.map(part => <View key={part.id} style={st.part}>
        <Text accessibilityRole="header" style={st.partTitle}>{t(part.title)}</Text>
        {part.error ? <Text style={st.muted}>{t(part.error)}</Text> : <Blocks blocks={viewBlocks(part.data, t(part.title))} onPlot={id => void openPlot(id)} />}
      </View>)}
      {plots.map(p => <View key={p.id} style={st.part}>
        <Text accessibilityRole="header" style={st.partTitle}>{t('Plot record')} · {p.id}</Text>
        {p.error ? <Text style={st.muted}>{p.error}</Text> : p.data === undefined ? <ActivityIndicator color={colors.green} /> : <Blocks blocks={viewBlocks(p.data, t('Plot record'))} onPlot={id => void openPlot(id)} />}
      </View>)}
      <Text style={st.small}>{t('Source: India Property Register (an independent service, not a government website). Names of people are not shown. These records are not proof of title or certified copies: check the original documents and the EC before you pay.')}</Text>
    </View>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  section: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  label: { fontSize: 13, fontWeight: '700', color: colors.muted },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  warn: { fontSize: 14, lineHeight: 20, color: '#7a4a00' },
  fact: { fontSize: 14, lineHeight: 20, color: colors.ink },
  factKey: { fontSize: 14, fontWeight: '700', color: colors.ink },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  part: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
  partTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  button: { flexDirection: 'row', gap: 8, minHeight: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15 },
}));
