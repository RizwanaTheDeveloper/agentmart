import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { courtCnr, courtMatchLines, courtMatchTitle, courtSearchKinds, type CourtSearch, type CourtSearchKind } from '../../shared/court-case';
import { AppText as Text } from './AppText';
import CaseStatusButtons from './CaseStatusButtons';
import Dropdown from './Dropdown';
import { t } from './i18n';
import { isDarkTheme } from './palette';
import { useRecordsClient } from './records-client';
import { courtCaseEnabled } from './register';
import { colors, gradients, themed } from './theme';

// Court cases from one box (eCourtsIndia): one case by its CNR number, or the cases of a party, advocate, judge, act
// or general text. A match can be another person with the same name. Shown only when the server has a court-data key.
const kinds = [{ value: 'cnr', label: 'CNR number', example: 'APGN010001232024' }, ...courtSearchKinds] as const;
// buttonColor: the colour band of the page the card sits on, so its button matches the page.
export default function CourtSearchCard({ buttonColor }: { buttonColor?: ViewStyle }) {
  const auth = useRecordsClient();
  const [enabled, setEnabled] = useState(false), [by, setBy] = useState<CourtSearchKind | 'cnr'>('cnr'), [cnr, setCnr] = useState(''), [words, setWords] = useState(''), [state, setState] = useState('AP');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [found, setFound] = useState<CourtSearch | null>(null);
  useEffect(() => { void courtCaseEnabled().then(setEnabled); }, []);
  if (!enabled) return null;
  const example = kinds.find(x => x.value === by)!.example;
  const clear = () => { setFound(null); setError(''); setCnr(''); };
  const run = async () => {
    if (busy) return;
    Keyboard.dismiss();
    if (by === 'cnr') {
      // The case below loads by itself.
      const number = courtCnr(words);
      clear();
      if (number) setCnr(number); else setError(t('Enter the 16-character CNR number, such as APGN010001232024.'));
      return;
    }
    if (words.trim().length < 3) { setError(t('Enter 3 to 80 letters to search for.')); return; }
    setBusy(true); clear();
    try { setFound(await auth.courtSearch(by, words.trim(), state)); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{t('Find cases')}</Text>
    <Dropdown compact soft hideLabel title={t('Search by')} options={kinds.map(x => ({ label: t(x.label), value: x.value as string }))} value={by} onChange={v => { setBy(v as CourtSearchKind | 'cnr'); setWords(''); clear(); }} />
    {by !== 'cnr' && <Dropdown compact soft hideLabel title={t('State')} options={[{ label: t('Andhra Pradesh'), value: 'AP' }, { label: t('All states'), value: '' }]} value={state} onChange={v => { setState(v); clear(); }} />}
    <TextInput accessibilityLabel={t(example)} value={words} onChangeText={v => { setWords(v); clear(); }} onSubmitEditing={() => void run()} placeholder={t(example)} placeholderTextColor={auth.seller ? (isDarkTheme() ? '#7F748F' : '#ABA6BA') : colors.muted}
      autoCorrect={false} autoCapitalize={by === 'cnr' ? 'characters' : 'sentences'} returnKeyType="search" style={s.input} />
    {!auth.signedIn ? <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } })} style={[s.button, buttonColor]}><Text style={s.buttonText}>{t('Sign in as a buyer to look up records')}</Text></Pressable>
    : <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run()} style={[s.button, buttonColor, busy && { opacity: 0.6 }]}><Ionicons name="search-outline" size={18} color="white" /><Text style={s.buttonText}>{busy ? t('Checking records…') : t('Search')}</Text></Pressable>}
    {!!cnr && <CaseStatusButtons key={cnr} cases={[{ cnr }]} />}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {found && <>
      <Text style={s.muted}>{found.cases.length ? t('Showing {shown} of {count}.', { shown: found.cases.length, count: found.total }) : t('No case was found.')}</Text>
      {!!found.cases.length && by !== 'act' && <Text style={s.muted}>{t('A match can be another person with the same name. Check the case before relying on it.')}</Text>}
      {found.cases.map(c => <View key={c.cnr} style={s.match}>
        {!!courtMatchTitle(c) && <Text style={s.matchTitle}>{courtMatchTitle(c)}</Text>}
        <Text style={s.matchTitle}>{[c.type, c.status].filter(Boolean).join(' · ')}</Text>
        {courtMatchLines(c).map(([label, value]) => <Text key={label} style={s.muted}>{t(label)}: {value}</Text>)}
        <CaseStatusButtons onTap cases={[c]} />
      </View>)}
    </>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 12, backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 18 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  button: { flexDirection: 'row', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  error: { fontSize: 14, color: colors.danger },
  match: { gap: 6, borderRadius: 18, backgroundColor: colors.soft, padding: 14 },
  matchTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
}));
