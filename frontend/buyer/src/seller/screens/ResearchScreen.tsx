// Seller Studio's Research page (Legal search and Investment scenarios) in React Native.
// It follows seller/app/research.tsx, legal-check.tsx and investment-scenarios.tsx. Plot references is given by the web-free
// route ('plots'); over the web page it is still the web page's own.
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { fetch as nativeFetch } from 'expo/fetch';
import { courtCaseLines, courtCaseNote, courtCnr, courtHasNames, courtNameNote, type CourtCase } from '../../../../shared/court-case';
import { legalDisclaimer, legalSections, type LegalAnswer, type LegalSection } from '../../../../shared/legal-report';
import { lookupKinds, lookupSection, type LookupAnswer, type LookupKind, type LookupSection } from '../../../../shared/record-lookup';
import { indianStates } from '../../../../shared/states';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import { loadTranslations, translateText } from '../../../../seller/lib/seller-i18n';
import { calculateScenarios } from '../../../../seller/lib/investment';
import PageHeading from '../components/PageHeading';
import Select from '../components/Select';
import { useKept } from '../lib/kept';
import { font, palettes } from '../lib/theme';

type Theme = 'light' | 'dark';
type Props = { tab: 0 | 1 | 2; plots?: ReactNode; origin: string; userId: string; theme: Theme; language: string; currency: string; rates: Rates | null; onTab: (index: number) => void };

const portals = [['CRDA plot lookup', 'https://crda.ap.gov.in/apcrdav2/Views/KnowYourPlot.aspx'], ['AP encumbrance search', 'https://registration.ec.ap.gov.in/ecSearch'], ['MeeBhoomi revenue records', 'https://meebhoomi.ap.gov.in/'], ['AP registration services', 'https://registration.ap.gov.in/'], ['AP RERA project search', 'https://rera.ap.gov.in/RERA/Views/index.html']];
const fields = [
  ['price', 'Purchase price (INR)', 1000, 1e12], ['acquisition', 'Acquisition costs (%)', 0, 30], ['holding', 'Annual holding cost (INR)', 0, 1e8], ['selling', 'Sale costs (%)', 0, 30], ['inflation', 'Inflation assumption (%)', 0, 20],
  ['rate0', 'Downside rate (%)', -20, 40], ['rate1', 'Moderate rate (%)', -20, 40], ['rate2', 'Higher-growth rate (%)', -20, 40], ['monthlyRent', 'Monthly rental income (INR)', 0, 1e8], ['years', 'Years', 1, 30],
] as const;
const assumptions: Record<string, string> = { price: '5000000', acquisition: '0', holding: '0', selling: '0', inflation: '0', rate0: '-2', rate1: '5', rate2: '8', monthlyRent: '0', years: '10' };

// Colours only this page uses.
const extra = {
  light: { chip: '#FFFFFF', chipText: '#6534DC', input: '#FFFFFF', inputText: '#2E2945', inputLine: '#EDE3F1', field: '#616E7D', muted: '#716B82', light: '#EDEFF2', lightText: '#6534DC', faint: '#8C96A2', factLabel: '#7E8C9C', portal: '#7D8EA2' },
  dark: { chip: '#2A202F', chipText: '#D7C1F2', input: '#201826', inputText: '#F5EFFA', inputLine: '#46364F', field: '#939EAB', muted: '#828C97', light: '#37264B', lightText: '#D7C1F2', faint: '#74808E', factLabel: '#798798', portal: '#6D7E92' },
};
const stateOptions = indianStates.map(value => ({ value, label: value }));
const tones = { warn: ['alert-circle', '#b4530a'], clear: ['check-circle', '#15803d'], info: ['info', '#5b5bd6'] } as const;
const fill = (text: string, values?: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (whole, name: string) => values && name in values ? String(values[name]) : whole);

export default function ResearchScreen({ tab, plots, origin, userId, theme, language, currency, rates, onTab }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const key = (name: string) => `${userId}:${name}`;

  async function load<T>(path: string, query: Record<string, string>) {
    const reply = await nativeFetch(`${origin}/api/buyer/${path}?${new URLSearchParams(query)}`, { credentials: 'include' });
    const data = await reply.json().catch(() => ({})) as T & { error?: string };
    if (!reply.ok) throw Error(data.error || 'Could not load this record. Try again later.');
    return data as T;
  }

  // Legal search.
  const [state, setState] = useKept(key('state'), 'Andhra Pradesh');
  const [village, setVillage] = useKept(key('village'), '');
  const [survey, setSurvey] = useKept(key('survey'), '');
  const [rera, setRera] = useKept(key('rera'), '');
  const [legal, setLegal] = useKept<LegalAnswer | null>(key('legal'), null);
  const [asked, setAsked] = useKept<Record<string, string>>(key('asked'), {});
  const [cnr, setCnr] = useKept(key('cnr'), '');
  const [found, setFound] = useKept<CourtCase | null>(key('case'), null);
  const [kind, setKind] = useKept<LookupKind>(key('kind'), 'agent');
  const [number, setNumber] = useKept(key('number'), '');
  const [otherState, setOtherState] = useKept(key('otherState'), 'Andhra Pradesh');
  const [lookup, setLookup] = useKept<LookupAnswer | null>(key('lookup'), null);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function run(name: string, work: () => Promise<void>) {
    setBusy(name); setErrors(e => ({ ...e, [name]: '' }));
    try { await work(); } catch (e) { setErrors(all => ({ ...all, [name]: (e as Error).message })); } finally { setBusy(''); }
  }
  function checkPlot(query: Record<string, string>) {
    if (query.village.length < 3) { setErrors(e => ({ ...e, legal: 'Enter the revenue village (at least 3 characters).' })); return; }
    setLegal(null); setAsked(query);
    void run('legal', async () => setLegal(await load<LegalAnswer>('register/legal', query)));
  }
  function checkCase() {
    const value = courtCnr(cnr);
    setFound(null);
    if (!value) { setErrors(e => ({ ...e, case: 'Enter the 16-character CNR number, such as APGN010001232024.' })); return; }
    void run('case', async () => setFound(await load<CourtCase>('court/case', { cnr: value })));
  }
  function checkRecord() {
    if (number.trim().length < 3) { setErrors(e => ({ ...e, lookup: 'Enter at least 3 characters.' })); return; }
    setLookup(null);
    void run('lookup', async () => setLookup(await load<LookupAnswer>('register/lookup', { kind, state: otherState, number: number.trim() })));
  }

  // Investment scenarios.
  const [values, setValues] = useKept<Record<string, string>>(key('assumptions'), assumptions);
  let problem = '', results: ReturnType<typeof calculateScenarios> = [];
  try {
    if (fields.some(([name, , min, max]) => values[name].trim() === '' || !(Number(values[name]) >= min && Number(values[name]) <= max))) throw Error('Complete the assumptions within the displayed limits.');
    const n = (name: string) => Number(values[name]);
    results = calculateScenarios({ price: n('price'), acquisition: n('acquisition'), holding: n('holding'), selling: n('selling'), inflation: n('inflation'), years: n('years'), monthlyRent: n('monthlyRent'), rates: [n('rate0'), n('rate1'), n('rate2')] });
  } catch (e) { problem = (e as Error).message; }
  const money = (value: number) => currency === 'INR'
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0)
    : formatMoney(value || 0, currency, rates);

  const card = [s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }];
  const ink = { color: c.ink }, muted = [s.muted, { color: x.muted }], small = [s.small, { color: x.muted }];
  const h2 = (title: string, icon?: ReactNode) => <View style={s.h2Row}>{icon}<Text style={[s.h2, ink]}>{t(title)}</Text></View>;
  const input = (label: string, value: string, onChange: (v: string) => void, more: { placeholder?: string; max?: number; required?: boolean; numeric?: boolean } = {}) => <View style={s.field} key={label}>
    <Text style={[s.fieldLabel, { color: x.field }]}>{t(label)}{more.required && <Text style={{ color: '#A8473A' }}> *</Text>}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={more.placeholder} placeholderTextColor={x.faint} maxLength={more.max} keyboardType={more.numeric ? 'numbers-and-punctuation' : 'default'} style={[s.input, { backgroundColor: x.input, borderColor: x.inputLine, color: x.inputText }]} />
  </View>;
  const primary = (label: string, onPress: () => void, waiting: boolean) => <Pressable accessibilityRole="button" disabled={!!busy} onPress={onPress} style={[s.button, s.submit, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Text style={s.buttonText}>{t(waiting ? 'Checking records…' : label)}</Text></Pressable>;
  const choice = (label: string, onPress: () => void, chosen: boolean, id: string) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: chosen }} disabled={!!busy} onPress={onPress} style={[s.button, chosen ? { backgroundImage: c.fill, backgroundColor: c.violet } : { backgroundColor: x.light }]}><Text style={[s.buttonText, !chosen && { color: x.lightText }]}>{label}</Text></Pressable>;
  const error = (name: string) => !!errors[name] && <Text accessibilityRole="alert" style={s.error}>{t(errors[name])}</Text>;
  const section = (item: LegalSection | LookupSection, id: string) => {
    const [icon, color] = tones[item.tone], lines = 'lines' in item ? item.lines : [];
    return <View key={id} style={s.section}><Feather name={icon} size={20} color={color} style={s.sectionIcon} /><View style={s.flex}>
      <Text style={[s.strong, ink]}>{item.title}</Text><Text style={[s.body, ink, item.tone === 'warn' && s.strong]}>{fill(item.summary.text, item.summary.values)}</Text>
      {item.items.map((text, i) => <Text key={i} style={muted}>• {text}</Text>)}{lines.map((line, i) => <Text key={'l' + i} style={muted}>• {fill(line.text, line.values)}</Text>)}
    </View></View>;
  };

  return <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <PageHeading title={t('A little research.')} theme={theme} />
    <View style={s.tabs}>{['Plot references', 'Legal search', 'Investment scenarios'].map((label, i) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: i === tab }} onPress={() => i !== tab && onTab(i)}
      style={[s.tab, i === tab ? { backgroundImage: 'linear-gradient(120deg, #6534DC, #D63ABD)', backgroundColor: '#6534DC', borderColor: 'transparent' } : { backgroundColor: x.chip, borderColor: c.line }]}>
      <Text style={[s.tabText, { color: i === tab ? '#FFFFFF' : x.chipText, fontWeight: i === tab ? '600' : '500' }]}>{t(label)}</Text>
    </Pressable>)}</View>

    {tab === 0 && plots}

    {tab === 1 && <>
      <View style={card}>
        {h2('Check a plot', <Ionicons name="shield-checkmark-outline" size={21} color={c.ink} />)}
        <Text style={muted}>{t('Check a plot for restricted land, land acquisition and court cases before you list it.')}</Text>
        <View style={s.picker}><Select label={t('State')} value={state} options={stateOptions} onChange={setState} theme={theme} /></View>
        {input('Revenue village', village, setVillage, { placeholder: 'e.g. Rayapudi', max: 80, required: true })}
        {input('Survey number', survey, setSurvey, { placeholder: 'e.g. 123/2A', max: 40 })}
        {input('RERA number (optional)', rera, setRera, { max: 120 })}
        {primary('Check this plot', () => checkPlot({ state, village: village.trim(), survey: survey.trim(), rera: rera.trim() }), busy === 'legal')}
        {error('legal')}
        {legal?.choices && <View style={s.result}>
          <Text style={[s.h3, ink]}>{t(legal.choices.length ? 'Choose the village' : 'Village not found')}</Text>
          {!legal.choices.length && <Text style={muted}>{t('Check the spelling, or try the official revenue village name from the documents.')}</Text>}
          <View style={s.wrap}>{legal.choices.map(v => choice([v.name, v.mandal, v.district].filter(Boolean).join(', '), () => checkPlot({ ...asked, lgd: String(v.lgd) }), false, String(v.lgd)))}</View>
        </View>}
        {legal?.report && <View style={s.result}>
          <Text style={[s.h3, ink]}>{[legal.report.survey && 'Survey no. ' + legal.report.survey, legal.report.village, legal.report.mandal, legal.report.district, legal.report.state].filter(Boolean).join(', ')}</Text>
          {legalSections(legal.report).map(item => section(item, item.key))}
          <Text style={small}>{legalDisclaimer}</Text>
          <Text style={small}>{legal.report.source}{legal.report.fetchedAt ? ' · ' + legal.report.fetchedAt.slice(0, 10) : ''}</Text>
        </View>}
      </View>

      <View style={card}>
        {h2('Court case status')}
        <Text style={muted}>{t('Enter the CNR number printed on the case papers to see its status and hearing dates.')}</Text>
        {input('CNR number', cnr, setCnr, { placeholder: 'APGN010001232024', max: 24, required: true })}
        {primary('Check this case', checkCase, busy === 'case')}
        {error('case')}
        {found && <View style={s.result}>
          {courtCaseLines(found).map(([label, value]) => <Text key={label} style={[s.body, ink]}>• <Text style={s.strong}>{label}:</Text> {value}</Text>)}
          {courtHasNames(found) && <Text style={small}>{t(courtNameNote)}</Text>}
          {!!found.orderList?.length && <><Text style={[s.h3, ink]}>{t('Orders')}</Text>{found.orderList.map((x, i) => <Text key={i} style={[s.body, ink]}>• {[x.date, t(x.type)].filter(Boolean).join(' · ')}</Text>)}</>}
          {found.hearings.length > 0 && <><Text style={[s.h3, ink]}>{t('Hearing history')}</Text>{found.hearings.map((h, i) => <Text key={i} style={[s.body, ink]}>• {[h.date, h.purpose, h.note].filter(Boolean).join(' · ')}</Text>)}</>}
          <Text style={small}>{courtCaseNote}</Text>
          <Text style={small}>{found.source}{found.fetchedAt ? ' · ' + found.fetchedAt.slice(0, 10) : ''}</Text>
        </View>}
      </View>

      <View style={card}>
        {h2('More checks')}
        <View style={s.wrap}>{lookupKinds.map(k => choice(t(k.label), () => { setKind(k.kind); setNumber(''); setLookup(null); setErrors(e => ({ ...e, lookup: '' })); }, k.kind === kind, k.kind))}</View>
        <View style={s.picker}><Select label={t('State')} value={otherState} options={stateOptions} onChange={setOtherState} theme={theme} /></View>
        {input(lookupKinds.find(k => k.kind === kind)!.field, number, setNumber, { placeholder: lookupKinds.find(k => k.kind === kind)!.example, max: 120, required: true })}
        {primary('Check this record', checkRecord, busy === 'lookup')}
        {error('lookup')}
        {lookup && <View style={s.result}>{section(lookupSection(lookup), 'lookup')}<Text style={small}>{lookup.source}{lookup.fetchedAt ? ' · ' + lookup.fetchedAt.slice(0, 10) : ''}</Text></View>}
      </View>

      <View style={s.portals}>{portals.map(([title, url]) => <Pressable key={title} accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={[s.portal, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
        <Feather name="file-text" size={23} color={x.portal} /><Text style={[s.portalTitle, ink]}>{t(title)}</Text>
        <View style={s.portalFoot}><Text style={[s.body, { color: x.portal }]}>{t('Open official source')}</Text><Feather name="external-link" size={15} color={x.portal} /></View>
      </Pressable>)}</View>
    </>}

    {tab === 2 && <>
      <View style={card}>
        {h2('Your investment assumptions')}
        {fields.map(([name, label]) => input(label, values[name], v => setValues({ ...values, [name]: v }), { numeric: true }))}
        {!!problem && <Text accessibilityRole="alert" style={s.error}>{t(problem)}</Text>}
      </View>
      <View style={card}>
        {h2('Compare the scenarios')}
        <Text style={[s.small, { color: x.faint }]}>{t('Illustrative outcomes, not forecasts. Nearby landmarks and plot codes do not determine these rates.')}</Text>
        {results.map(r => <View key={r.label} style={s.scenario}>
          <Text style={[s.h3, ink]}>{t(r.label)} · {r.rate}% {t('annually')}</Text>
          {([['Gross exit price', r.gross], ['Purchase plus acquisition costs', r.upfront], ['Total holding costs', r.holdingCosts], ['Total rental income', r.rent], ['Selling costs', r.sellingCosts], ['Net gain / loss before tax', r.profit], ['Net sale proceeds in today’s money', r.realNetSale]] as const).map(([label, amount]) =>
            <View key={label} style={[s.fact, { borderColor: c.line }]}><Text style={[s.factLabel, { color: x.factLabel }]}>{t(label)}</Text><Text style={[s.factValue, ink]}>{money(amount)}</Text></View>)}
        </View>)}
      </View>
    </>}
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  tabs: { flexDirection: 'row', gap: 8, paddingVertical: 2, marginBottom: 8 },
  tab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingVertical: 5, paddingHorizontal: 8, borderWidth: 1, borderRadius: 999 },
  tabText: { fontFamily: font, fontSize: 12.48, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 26, padding: 14, marginBottom: 16 },
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  h2: { fontFamily: font, fontSize: 17.92, fontWeight: '700', flexShrink: 1 },
  h3: { fontFamily: font, fontSize: 14, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  muted: { fontFamily: font, fontSize: 14, lineHeight: 23, marginBottom: 8 },
  small: { fontFamily: font, fontSize: 12, lineHeight: 19, marginTop: 10 },
  body: { fontFamily: font, fontSize: 14, lineHeight: 23 },
  strong: { fontWeight: '700' },
  field: { gap: 6, marginVertical: 12 },
  picker: { marginVertical: 12 },
  fieldLabel: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  input: { fontFamily: font, fontSize: 16, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 13 },
  submit: { alignSelf: 'flex-start', marginTop: 12 },
  buttonText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  error: { fontFamily: font, fontSize: 14, color: '#A8694C', backgroundColor: '#FFF1EB', borderColor: '#F3DACA', borderWidth: 1, borderRadius: 8, paddingVertical: 14, paddingHorizontal: 17, marginTop: 18 },
  result: { marginTop: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  section: { flexDirection: 'row', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderColor: 'rgba(128,128,160,0.25)' },
  sectionIcon: { marginTop: 2 },
  flex: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  portals: { gap: 12 },
  portal: { borderWidth: 1, borderRadius: 26, padding: 24 },
  portalTitle: { fontFamily: font, fontSize: 14, fontWeight: '700', marginVertical: 16 },
  portalFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scenario: { marginTop: 18, paddingTop: 2, borderTopWidth: 1, borderColor: '#E2E8F0' },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 12, borderBottomWidth: 1 },
  factLabel: { fontFamily: font, fontSize: 14, flexShrink: 1 },
  factValue: { fontFamily: font, fontSize: 14, fontWeight: '500' },
});
