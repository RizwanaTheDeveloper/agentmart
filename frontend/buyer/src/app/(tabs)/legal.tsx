import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { legalDisclaimer, legalSections, type LegalAnswer, type LegalSection } from '../../../../shared/legal-report';
import { lookupKinds, lookupSection, type LookupAnswer, type LookupKind, type LookupSection } from '../../../../shared/record-lookup';
import { indianStates } from '../../../../shared/states';
import { AppText as Text } from '../../AppText';
import { Intro, Screen } from '../../components';
import LegalChecklists from '../../LegalChecklists';
import Dropdown from '../../Dropdown';
import { t } from '../../i18n';
import { registerEnabled, registerLegal, registerLookup } from '../../register';
import { useBuyerAuth, type BuyerAuth } from '../../state';
import { colors, themed } from '../../theme';

const looks: Record<LegalSection['tone'], { icon: 'alert-circle' | 'checkmark-circle' | 'information-circle'; color: string }> = {
  warn: { icon: 'alert-circle', color: '#B4530A' }, clear: { icon: 'checkmark-circle', color: '#15803D' }, info: { icon: 'information-circle', color: '#5B5BD6' },
};

const loadError = (e: unknown) => e instanceof Error ? e.message : t('Could not load this record. Try again later.');
const stateOptions = () => indianStates.map(name => ({ label: t(name), value: name }));

// Legal: checks a plot against government lists and records (India Property Register), and links to the official searches.
export default function Legal() {
  const auth = useBuyerAuth();
  const [enabled, setEnabled] = useState(false);
  const [state, setState] = useState('Andhra Pradesh'), [village, setVillage] = useState(''), [survey, setSurvey] = useState(''), [rera, setRera] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [answer, setAnswer] = useState<LegalAnswer | null>(null);
  useEffect(() => { void registerEnabled().then(setEnabled); }, []);
  const check = async (lgd?: number) => {
    if (busy) return;
    if (village.trim().length < 3) { setError(t('Enter the revenue village name in English.')); return; }
    setBusy(true); setError(''); setAnswer(null);
    try { setAnswer(await registerLegal({ state, village: village.trim(), survey: survey.trim(), rera: rera.trim(), lgd }, await auth.getToken())); }
    catch (e) { setError(loadError(e)); }
    finally { setBusy(false); }
  };
  const report = answer?.report, choices = answer?.choices;
  const input = (label: string, value: string, change: (v: string) => void, placeholder: string) => <View style={st.field}>
    <Text style={st.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={change} onSubmitEditing={() => void check()} placeholder={placeholder} placeholderTextColor={colors.muted} autoCorrect={false} returnKeyType="search" style={st.input} />
  </View>;
  return <Screen>
    <Intro noEyebrow title={t('Legal')} subtitle={enabled ? t('Check a plot for restricted land, land acquisition and court cases before you pay.') : t('Checklists to follow before you rent or buy.')} />
    {enabled && <View style={st.card}>
      <Text accessibilityRole="header" style={st.title}>{t('Check a plot')}</Text>
      <Dropdown compact title={t('State')} searchable options={stateOptions()} value={state} onChange={setState} />
      {input(t('Revenue village'), village, setVillage, 'Rayapudi')}
      {input(t('Survey number'), survey, setSurvey, '123/2A')}
      {input(t('RERA number (optional)'), rera, setRera, 'P06210177400')}
      {auth.signedIn
        ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void check()} style={[st.button, busy && { opacity: 0.6 }]}><Ionicons name="shield-checkmark-outline" size={18} color="white" /><Text style={st.buttonText}>{busy ? t('Checking records…') : t('Check this plot')}</Text></Pressable>
        : <SignIn />}
      {busy && <ActivityIndicator color={colors.green} />}
      {!!error && <Text accessibilityRole="alert" style={st.error}>{error}</Text>}
    </View>}
    {choices && <View style={st.card}>
      <Text style={st.title}>{choices.length ? t('Choose the village') : t('Village not found')}</Text>
      {!choices.length && <Text style={st.muted}>{t('Check the spelling, or try the official revenue village name from the documents.')}</Text>}
      {choices.map(c => <Pressable key={c.lgd} accessibilityRole="button" onPress={() => void check(c.lgd)} style={st.choice}><Text style={st.choiceText}>{[c.name, c.mandal, c.district].filter(Boolean).join(', ')}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Pressable>)}
    </View>}
    {report && <View style={st.card}>
      <Text accessibilityRole="header" style={st.title}>{[report.survey && `${t('Survey no.')} ${report.survey}`, report.village].filter(Boolean).join(', ')}</Text>
      <Text style={st.muted}>{[report.mandal, report.district, t(report.state)].filter(Boolean).join(', ')}</Text>
      {legalSections(report).map(x => <Section key={x.key} section={x} />)}
      {!!report.url && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(report.url!)} style={st.row}><Text style={st.link}>{t('View on India Property Register')}</Text><Ionicons name="open-outline" size={14} color={colors.green} /></Pressable>}
      <Text style={st.small}>{t(legalDisclaimer)}</Text>
      <Text style={st.small}>{report.source}{report.fetchedAt ? ` · ${report.fetchedAt.slice(0, 10)}` : ''}</Text>
    </View>}
    {enabled && <MoreChecks auth={auth} />}
    <LegalChecklists />
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/tools?view=legal')} style={[st.card, st.row]}>
      <Ionicons name="library-outline" size={22} color={colors.green} /><Text style={[st.choiceText, { fontWeight: '700' }]}>{t('Official record searches and legal notes')}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  </Screen>;
}

function SignIn() {
  return <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } })} style={st.button}><Text style={st.buttonText}>{t('Sign in as a buyer to check a plot')}</Text></Pressable>;
}

function Section({ section: x }: { section: LegalSection | LookupSection }) {
  return <View style={st.section}>
    <View style={st.row}><Ionicons name={looks[x.tone].icon} size={20} color={looks[x.tone].color} /><Text style={st.sectionTitle}>{t(x.title)}</Text></View>
    <Text style={[st.text, x.tone === 'warn' && st.warn]}>{t(x.summary.text, x.summary.values)}</Text>
    {x.items.map((item, i) => <Text key={i} style={st.item}>• {item}</Text>)}
    {'lines' in x && x.lines.map((line, i) => <Text key={`l${i}`} style={st.item}>• {t(line.text, line.values)}</Text>)}
  </View>;
}

// One record by its number: a RERA agent, a building plan, a property-tax record, or the housing societies of a city.
function MoreChecks({ auth }: { auth: BuyerAuth }) {
  const [kind, setKind] = useState<LookupKind>('agent'), [state, setState] = useState('Andhra Pradesh'), [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [answer, setAnswer] = useState<LookupAnswer | null>(null);
  const chosen = lookupKinds.find(x => x.kind === kind)!;
  const clear = () => { setAnswer(null); setError(''); };
  const check = async () => {
    if (busy) return;
    clear();
    if (number.trim().length < 3) { setError(t('Fill in: {field}', { field: t(chosen.field) })); return; }
    setBusy(true);
    try { setAnswer(await registerLookup({ kind, state, number: number.trim() }, await auth.getToken())); }
    catch (e) { setError(loadError(e)); }
    finally { setBusy(false); }
  };
  return <View style={st.card}>
    <Text accessibilityRole="header" style={st.title}>{t('More checks')}</Text>
    <View style={st.chips}>{lookupKinds.map(x => <Pressable key={x.kind} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: x.kind === kind }} onPress={() => { setKind(x.kind); setNumber(''); clear(); }} style={[st.chip, x.kind === kind && st.chipOn]}><Text style={[st.chipText, x.kind === kind && st.chipTextOn]}>{t(x.label)}</Text></Pressable>)}</View>
    <Dropdown compact title={t('State')} searchable options={stateOptions()} value={state} onChange={next => { setState(next); clear(); }} />
    <View style={st.field}>
      <Text style={st.label}>{t(chosen.field)}</Text>
      <TextInput accessibilityLabel={t(chosen.field)} value={number} onChangeText={setNumber} onSubmitEditing={() => void check()} placeholder={chosen.example} placeholderTextColor={colors.muted} autoCorrect={false} returnKeyType="search" style={st.input} />
    </View>
    {auth.signedIn ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void check()} style={[st.button, busy && { opacity: 0.6 }]}><Ionicons name="search-outline" size={18} color="white" /><Text style={st.buttonText}>{busy ? t('Checking records…') : t('Check this record')}</Text></Pressable> : <SignIn />}
    {!!error && <Text accessibilityRole="alert" style={st.error}>{error}</Text>}
    {answer && <><Section section={lookupSection(answer)} /><Text style={st.small}>{answer.source}{answer.fetchedAt ? ` · ${answer.fetchedAt.slice(0, 10)}` : ''}</Text></>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  card: { gap: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  field: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  button: { flexDirection: 'row', gap: 8, minHeight: 48, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15 },
  error: { fontSize: 14, color: '#B42318' },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderTopWidth: 1, borderColor: colors.line },
  choiceText: { flex: 1, fontSize: 15, color: colors.ink },
  section: { gap: 4, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  text: { fontSize: 14, lineHeight: 20, color: colors.ink },
  warn: { fontWeight: '700' },
  item: { fontSize: 13, lineHeight: 19, color: colors.muted },
  link: { color: colors.green, fontWeight: '700', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 14, color: colors.ink },
  chipTextOn: { color: 'white', fontWeight: '700' },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
}));
