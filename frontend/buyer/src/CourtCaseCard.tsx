import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { courtCaseLines, courtCaseNote, courtCnr, type CourtCase } from '../../shared/court-case';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { courtCaseEnabled, courtCaseLookup } from './register';
import { useBuyerAuth } from './state';
import { colors, gradients, themed } from './theme';

// A court case by its CNR number on the Legal page. Shown only when the server has a court-data key.
export default function CourtCaseCard() {
  const auth = useBuyerAuth();
  const [enabled, setEnabled] = useState(false), [cnr, setCnr] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [found, setFound] = useState<CourtCase | null>(null);
  useEffect(() => { void courtCaseEnabled().then(setEnabled); }, []);
  if (!enabled) return null;
  const run = async () => {
    if (busy) return;
    const number = courtCnr(cnr);
    if (!number) { setError(t('Enter the 16-character CNR number, such as APGN010001232024.')); return; }
    setBusy(true); setError(''); setFound(null);
    try { setFound(await courtCaseLookup(number, await auth.getToken())); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{t('Court case status')}</Text>
    <Text style={s.muted}>{t('Enter the CNR number printed on the case papers to see its status and hearing dates.')}</Text>
    <TextInput accessibilityLabel={t('CNR number')} value={cnr} onChangeText={v => { setCnr(v); setFound(null); setError(''); }} onSubmitEditing={() => void run()} placeholder={t('APGN010001232024')} placeholderTextColor={colors.muted}
      autoCapitalize="characters" autoCorrect={false} returnKeyType="search" style={s.input} />
    {auth.signedIn
      ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run()} style={[s.button, busy && { opacity: 0.6 }]}><Ionicons name="search-outline" size={18} color="white" /><Text style={s.buttonText}>{busy ? t('Checking records…') : t('Look up')}</Text></Pressable>
      : <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } })} style={s.button}><Text style={s.buttonText}>{t('Sign in as a buyer to look up records')}</Text></Pressable>}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {found && <View style={s.result}>
      {courtCaseLines(found).map(([label, value]) => <View key={label} style={s.line}><Text style={s.key}>{t(label)}</Text><Text style={s.value}>{value}</Text></View>)}
      {found.hearings.length > 0 && <Text style={s.group}>{t('Hearing history')}</Text>}
      {found.hearings.map((x, i) => <View key={i} style={s.line}><Text style={s.key}>{x.date}</Text><Text style={s.value}>{x.purpose || '—'}</Text></View>)}
      <Text style={s.small}>{t(courtCaseNote)}</Text>
      <Text style={s.small}>{found.source}{found.fetchedAt ? ` · ${found.fetchedAt.slice(0, 10)}` : ''}</Text>
    </View>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 12, backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 18 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  button: { flexDirection: 'row', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  error: { fontSize: 14, color: colors.danger },
  result: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  key: { width: '40%', fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  group: { fontSize: 13, fontWeight: '800', color: colors.green, marginTop: 6 },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
}));
