import { gradients } from '../palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { colors, themed } from '../theme';
import { authClient } from '../auth/client';
import { useAuth } from '../auth/AuthProvider';
import { t } from '../i18n';

type Sro = { sro_name: string; sro_code: string; full_name: string };
type Result = { id: string; status: string; progress: number; found: boolean | null; recordCount: number; records: Record<string, unknown>[]; documents: { filename: string; bytes: number }[]; error: string | null };

const finished = (status: string) => ['succeeded', 'failed', 'cancelled'].includes(status);
const heading = (key: string) => key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
const label = (o: Sro) => `${o.sro_name}(${o.sro_code})`;
// Until the service is switched on, the server answers t('Route not found') or 'not available yet'.
const friendly = (e: unknown) => { const m = (e as Error).message || ''; return /route not found|not available yet|not been set up/i.test(m) ? t('Encumbrance Certificates are not available yet. This will be switched on soon.') : m; };
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// Lets a signed-in buyer request the Encumbrance Certificate of a registered deed (Andhra Pradesh): office, document number and year.
export default function EncumbranceCertificate() {
  const auth = useAuth();
  const [query, setQuery] = useState(''), [searchResult, setSearchResult] = useState<{ query: string; session: typeof auth.session; options: Sro[] } | null>(null), [sro, setSro] = useState<Sro | null>(null);
  const [docNo, setDocNo] = useState(''), [year, setYear] = useState(''), [applicant, setApplicant] = useState('');
  const [typeOpen, setTypeOpen] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [result, setResult] = useState<Result | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const options = !sro && auth.session && query.trim().length >= 2 && searchResult?.query === query && searchResult.session === auth.session ? searchResult.options : [];

  useEffect(() => {
    if (sro || query.trim().length < 2 || !auth.session) return;
    let active = true;
    const timer = setTimeout(() => {
      authClient.api<{ options: Sro[] }>(`ec/sro?q=${encodeURIComponent(query.trim())}`)
        .then(data => { if (active) { setSearchResult({ query, session: auth.session, options: data.options || [] }); setError(''); } })
        .catch(e => { if (active) { setSearchResult(null); setError(friendly(e)); } });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [query, sro, auth.session]);

  async function poll(id: string) {
    const started = Date.now();
    while (alive.current && Date.now() - started < 10 * 60 * 1000) {
      await sleep(6000);
      if (!alive.current) return;
      try {
        const next = await authClient.api<Result>(`ec/search/${encodeURIComponent(id)}`);
        if (!alive.current) return;
        setResult(next);
        if (finished(next.status)) return;
      } catch (e) { setError(friendly(e)); }
    }
    if (alive.current) setError(t('This is taking longer than expected. Check again in a few minutes.'));
  }

  async function start() {
    if (busy || !sro) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const started = await authClient.api<{ id: string; status: string }>('ec/search', 'POST', { sro, docNo: docNo.trim(), year: year.trim(), ...(applicant.trim() ? { applicantName: applicant.trim() } : {}) });
      setResult({ id: started.id, status: started.status, progress: 0, found: null, recordCount: 0, records: [], documents: [], error: null });
      await poll(started.id);
    } catch (e) { setError(friendly(e)); }
    finally { if (alive.current) setBusy(false); }
  }

  async function openCertificate(file: string) {
    try {
      const data = await authClient.api<{ url: string }>(`ec/search/${encodeURIComponent(result!.id)}/document?file=${encodeURIComponent(file)}`);
      await Linking.openURL(data.url);
    } catch (e) { setError(friendly(e)); }
  }

  const ready = !!sro && /^[0-9A-Za-z/-]{1,20}$/.test(docNo.trim()) && /^(19|20)\d{2}$/.test(year.trim());
  // Say what is still missing instead of leaving the button silently greyed out.
  const missing = [!/^[0-9A-Za-z/-]{1,20}$/.test(docNo.trim()) && t('Enter the document number'), !/^(19|20)\d{2}$/.test(year.trim()) && t('Enter the 4-digit year of registration'), !sro && t('Choose the office from the list that appears as you type')].filter(Boolean) as string[];
  // A signed-out visitor can never pick an office, so the button stays pressable for them and takes them to sign in.
  const blocked = busy || (!!auth.session && !ready);
  const done = !!result && finished(result.status), ok = done && result!.status === 'succeeded' && result!.found !== false;
  const columns = result?.records.length ? Object.keys(result.records[0]).filter(key => typeof result.records[0][key] !== 'object').slice(0, 6) : [];

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}><KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <View style={s.card}>
      <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={s.back}><Text style={s.link}>{t('‹ Back')}</Text></Pressable>
      <Text accessibilityRole="header" style={s.title}>{t('e-Encumbrance Service')}</Text>
      <>
        <Text style={s.label}>{t('Select Encumbrance Type')} <Text style={s.req}>*</Text></Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Encumbrance type: Document No')} accessibilityState={{ expanded: typeOpen }} onPress={() => setTypeOpen(open => !open)} style={[s.field, s.select]}><Text style={s.selectText}>{t('Document No')}</Text><Ionicons name={typeOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} /></Pressable>
        {typeOpen && <View style={s.menu}>
          <Pressable accessibilityRole="button" onPress={() => setTypeOpen(false)} style={s.menuItem}><Text style={s.optionText}>{t('Document No')}</Text><Ionicons name="checkmark" size={18} color={colors.green} /></Pressable>
          <View style={[s.menuItem, s.disabled]}><Text style={s.optionText}>{t('Property details (survey / door no.) — coming soon')}</Text></View>
        </View>}
        <Text style={s.label}>{t('Enter the Doc No')} <Text style={s.req}>*</Text></Text>
        <TextInput accessibilityLabel={t('Document number')} placeholder={t('Enter the Doc No')} placeholderTextColor="#BCACC8" value={docNo} onChangeText={setDocNo} editable={!busy} autoCapitalize="characters" maxLength={20} style={s.field} />
        <Text style={s.label}>{t('Year of Registration')} <Text style={s.req}>*</Text></Text>
        <TextInput accessibilityLabel={t('Year of registration')} placeholder={t('Year of Registration')} placeholderTextColor="#BCACC8" value={year} onChangeText={text => setYear(text.replace(/\D/g, '').slice(0, 4))} editable={!busy} keyboardType="number-pad" style={s.field} />
        <Text style={s.label}>{t('Registered at SRO')} <Text style={s.req}>*</Text></Text>
        <View style={[s.field, s.select]}>
          <TextInput accessibilityLabel={t('Registered at SRO')} placeholder={t('Type the SRO name, e.g. Bapatla')} placeholderTextColor="#BCACC8" value={sro ? label(sro) : query} onChangeText={text => { setSro(null); setQuery(text); }} editable={!busy} autoCorrect={false} style={s.selectInput} />
          {(!!sro || !!query) && <Pressable accessibilityRole="button" accessibilityLabel={t('Clear SRO')} onPress={() => { setSro(null); setQuery(''); setSearchResult(null); }} hitSlop={10}><Ionicons name="close" size={18} color={colors.muted} /></Pressable>}
        </View>
        {!auth.session && !auth.restoring && <Text style={s.hint}>{t('Sign in to search for the office by name.')}</Text>}
        {!sro && options.map(option => <Pressable key={option.sro_code} accessibilityRole="button" onPress={() => { setSro(option); setSearchResult(null); }} style={s.option}><Text style={s.optionText}>{label(option)}</Text></Pressable>)}
        <Text style={s.label}>{t('Applicant name (optional)')}</Text>
        <TextInput accessibilityLabel={t('Applicant name')} placeholder={t('Printed on the certificate')} placeholderTextColor="#BCACC8" value={applicant} onChangeText={setApplicant} editable={!busy} maxLength={100} style={s.field} />
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {!!result && !done && <View style={s.progress}><ActivityIndicator color={colors.green} /><Text style={s.text}>Checking with the registration office… {result.status === 'awaiting_otp' ? 'waiting for the verification code' : result.status}{result.progress ? ` (${result.progress}%)` : ''}. This usually takes a few minutes, so you can keep this screen open.</Text></View>}
        {done && result!.status !== 'succeeded' && <Text accessibilityRole="alert" style={s.error}>{result!.error || t('The check did not complete. You were not charged. Try again.')}</Text>}
        {done && result!.status === 'succeeded' && result!.found === false && <Text accessibilityRole="alert" style={s.error}>{t('No registration was found for these details. Check the office, number and year on the deed.')}</Text>}
        {ok && <>
          <Text style={s.resultTitle}>{result!.recordCount} registered transaction{result!.recordCount === 1 ? '' : 's'} found</Text>
          <Text style={s.text}>{t('The certificate lists registered transactions only. Unregistered agreements and court cases are not included, so also review the title documents.')}</Text>
          {result!.records.slice(0, 25).map((row, index) => <View key={index} style={s.record}>{columns.map(column => <View key={column} style={s.recordRow}><Text style={s.recordLabel}>{heading(column)}</Text><Text style={s.recordValue}>{String(row[column] ?? '')}</Text></View>)}</View>)}
          {result!.documents.map(document => <Pressable key={document.filename} accessibilityRole="button" onPress={() => void openCertificate(document.filename)} style={s.outline}><Text style={s.outlineText}>{t('Open certificate PDF')}</Text></Pressable>)}
        </>}
        {!!auth.session && !busy && missing.length > 0 && (!!docNo || !!year || !!query) && <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>{missing.map(item => <Text key={item} style={s.hint}>• {item}</Text>)}</View>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={() => (auth.session ? void start() : router.push({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }))} style={[s.primary, blocked && s.disabled]}><Text style={s.primaryText}>{!auth.session ? t('Sign in to submit') : busy && !done ? t('Checking…') : done ? t('Submit again') : t('Submit')}</Text></Pressable>
      </>
    </View>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const blue = '#C923C3', teal = '#6534DC';
const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page }, content: { padding: 18, alignItems: 'center' },
  card: { width: '100%', maxWidth: 560, padding: 22, gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20, backgroundColor: colors.surface },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }, link: { color: blue, fontSize: 16, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 }, text: { color: colors.muted, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 4 }, req: { color: '#D92D20' },
  hint: { color: colors.muted, fontSize: 13 },
  menu: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' }, menuItem: { minHeight: 46, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, selectText: { color: colors.ink, fontSize: 15 }, selectInput: { flex: 1, minHeight: 48, color: colors.ink, fontSize: 15 },
  field: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: '#EDE3F1', borderRadius: 6, color: colors.ink, fontSize: 16, backgroundColor: colors.surface },
  option: { minHeight: 46, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.surface }, optionText: { color: colors.ink, fontSize: 15 },
  primary: { minHeight: 52, borderRadius: 6, backgroundColor: teal, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, primaryText: { color: 'white', fontSize: 17, fontWeight: '700' },
  outline: { minHeight: 50, borderRadius: 10, borderWidth: 1, borderColor: '#EDE3F1', alignItems: 'center', justifyContent: 'center' }, outlineText: { color: blue, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 }, error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
  progress: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  resultTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 6 },
  record: { gap: 4, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.surface },
  recordRow: { flexDirection: 'row', gap: 10 }, recordLabel: { width: 110, color: colors.muted, fontSize: 13 }, recordValue: { flex: 1, color: colors.ink, fontSize: 14 },
}));
