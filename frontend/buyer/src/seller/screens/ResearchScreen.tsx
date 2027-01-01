// Seller Studio's Research page (Legal search and Investment scenarios) in React Native.
// It follows seller/app/research.tsx, legal-check.tsx and investment-scenarios.tsx. Plot references is given by the web-free
// route ('plots'); over the web page it is still the web page's own.
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { fetch as nativeFetch } from 'expo/fetch';
import type { CourtCase, CourtSearch } from '../../../../shared/court-case';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import { loadTranslations, translateText } from '../../../../seller/lib/seller-i18n';
import { calculateScenarios } from '../../../../seller/lib/investment';
import PageHeading from '../components/PageHeading';
import CourtCaseCard from '../../CourtCaseCard';
import RecordServices, { RecordTool } from '../../RecordServices';
import { SellerRecords, type RecordsClient } from '../../records-client';
import type { RegisterToolAnswer } from '../../register';
import { useKept } from '../lib/kept';
import { font, palettes } from '../lib/theme';

type Theme = 'light' | 'dark';
type Props = { tab: 0 | 1 | 2; plots?: ReactNode; origin: string; userId: string; theme: Theme; language: string; currency: string; rates: Rates | null; onTab: (index: number) => void };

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

  // Legal search: the same property records as the buyer's Legal tab. A record opens here, in place of the page.
  const [record, setRecord] = useState('');
  useEffect(() => {
    if (tab !== 1 || !record) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setRecord(''); return true; });
    return () => back.remove();
  }, [tab, record]);
  const records: RecordsClient = {
    seller: { open: setRecord, close: () => setRecord('') },
    signedIn: true,
    run: (toolId, query) => load<RegisterToolAnswer>('register/tool', { tool: toolId, ...Object.fromEntries(Object.entries(query).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])) }),
    courtCase: cnr => load<CourtCase>('court/case', { cnr }),
    courtSearch: (by, words, state) => load<CourtSearch>('court/search', { by, words, state }),
  };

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
  const ink = { color: c.ink };
  const h2 = (title: string, icon?: ReactNode) => <View style={s.h2Row}>{icon}<Text style={[s.h2, ink]}>{t(title)}</Text></View>;
  const input = (label: string, value: string, onChange: (v: string) => void, more: { placeholder?: string; max?: number; required?: boolean; numeric?: boolean } = {}) => <View style={s.field} key={label}>
    <Text style={[s.fieldLabel, { color: x.field }]}>{t(label)}{more.required && <Text style={{ color: '#A8473A' }}> *</Text>}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={more.placeholder} placeholderTextColor={x.faint} maxLength={more.max} keyboardType={more.numeric ? 'numbers-and-punctuation' : 'default'} style={[s.input, { backgroundColor: x.input, borderColor: x.inputLine, color: x.inputText }]} />
  </View>;
  if (tab === 1 && record) return <SellerRecords.Provider value={records}><RecordTool id={record} /></SellerRecords.Provider>;

  return <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <PageHeading title={t('A little research.')} theme={theme} />
    <View style={s.tabs}>{['Plot references', 'Legal search', 'Investment scenarios'].map((label, i) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: i === tab }} onPress={() => i !== tab && onTab(i)}
      style={[s.tab, i === tab ? { backgroundImage: 'linear-gradient(120deg, #6534DC, #D63ABD)', backgroundColor: '#6534DC', borderColor: 'transparent' } : { backgroundColor: x.chip, borderColor: c.line }]}>
      <Text style={[s.tabText, { color: i === tab ? '#FFFFFF' : x.chipText, fontWeight: i === tab ? '600' : '500' }]}>{t(label)}</Text>
    </Pressable>)}</View>

    {tab === 0 && plots}

    {tab === 1 && <SellerRecords.Provider value={records}><View style={s.records}>
      <RecordServices />
      <CourtCaseCard />
    </View></SellerRecords.Provider>}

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
  records: { gap: 16 },
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  h2: { fontFamily: font, fontSize: 17.92, fontWeight: '700', flexShrink: 1 },
  h3: { fontFamily: font, fontSize: 14, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  small: { fontFamily: font, fontSize: 12, lineHeight: 19, marginTop: 10 },
  field: { gap: 6, marginVertical: 12 },
  fieldLabel: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  input: { fontFamily: font, fontSize: 16, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10 },
  error: { fontFamily: font, fontSize: 14, color: '#A8694C', backgroundColor: '#FFF1EB', borderColor: '#F3DACA', borderWidth: 1, borderRadius: 8, paddingVertical: 14, paddingHorizontal: 17, marginTop: 18 },
  flex: { flex: 1 },
  scenario: { marginTop: 18, paddingTop: 2, borderTopWidth: 1, borderColor: '#E2E8F0' },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 12, borderBottomWidth: 1 },
  factLabel: { fontFamily: font, fontSize: 14, flexShrink: 1 },
  factValue: { fontFamily: font, fontSize: 14, fontWeight: '500' },
});
