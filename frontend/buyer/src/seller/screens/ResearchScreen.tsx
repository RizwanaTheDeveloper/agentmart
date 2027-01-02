// Seller Studio's Research page (Legal search and Investment scenarios) in React Native.
// It follows seller/app/research.tsx, legal-check.tsx and investment-scenarios.tsx. Plot references is given by the web-free
// route ('plots'); over the web page it is still the web page's own.
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetch as nativeFetch } from 'expo/fetch';
import type { CourtCase, CourtSearch } from '../../../../shared/court-case';
import { formatMoney, type Rates } from '../../../../shared/currency-math';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { calculateScenarios } from '../../../../shared/seller-lib/investment';
import { recordTones, type Tone } from '../../record-tones';
import RecordServices, { RecordTool } from '../../RecordServices';
import { SellerRecords, type RecordsClient } from '../../records-client';
import type { RegisterToolAnswer } from '../../register';
import PageHeading from '../components/PageHeading';
import { useKept } from '../lib/kept';
import { font, palettes } from '../lib/theme';

type Theme = 'light' | 'dark';
type Props = { tab: 0 | 1 | 2; plots?: ReactNode; origin: string; userId: string; theme: Theme; language: string; currency: string; rates: Rates | null; onTab: (index: number) => void };

// The assumptions, in the order they are laid out: the price on its own, pairs below it, then one rate for each scenario.
const fields = [
  ['price', 'Purchase price (INR)', 1000, 1e12], ['acquisition', 'Acquisition costs (%)', 0, 30], ['selling', 'Sale costs (%)', 0, 30], ['holding', 'Annual holding cost (INR)', 0, 1e8], ['monthlyRent', 'Monthly rental income (INR)', 0, 1e8],
  ['inflation', 'Inflation assumption (%)', 0, 20], ['years', 'Years', 1, 30], ['rate0', 'Downside rate (%)', -20, 40], ['rate1', 'Moderate rate (%)', -20, 40], ['rate2', 'Higher-growth rate (%)', -20, 40],
] as const;
const fieldRows = [fields.slice(0, 1), fields.slice(1, 3), fields.slice(3, 5), fields.slice(5, 7), fields.slice(7)];
// Each scenario keeps its own colour in its rate box, its bar and its card. The pale dark-theme inks look alike as bars, so bars have stronger ones.
const darkBars = ['#D67A22', '#4A9BEC', '#7F52E6'];
const scenarioLooks: { tone: Tone; icon: ComponentProps<typeof Ionicons>['name'] }[] = [{ tone: 'orange', icon: 'trending-down' }, { tone: 'sky', icon: 'analytics' }, { tone: 'violet', icon: 'trending-up' }];
// What each box starts with. The seller enters the price; any other box left empty goes back to this value when comparing.
const assumptions: Record<string, string> = { price: '', acquisition: '0', holding: '0', selling: '0', inflation: '0', rate0: '-2', rate1: '5', rate2: '8', monthlyRent: '0', years: '10' };

// Colours only this page uses.
const extra = {
  light: { chip: '#FFFFFF', chipText: '#6534DC', input: '#FFFFFF', inputText: '#2E2945', inputLine: '#EDE3F1', field: '#616E7D', muted: '#716B82', light: '#EDEFF2', lightText: '#6534DC', faint: '#8C96A2', factLabel: '#7E8C9C' },
  dark: { chip: '#2A202F', chipText: '#D7C1F2', input: '#201826', inputText: '#F5EFFA', inputLine: '#46364F', field: '#939EAB', muted: '#828C97', light: '#37264B', lightText: '#D7C1F2', faint: '#74808E', factLabel: '#798798' },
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

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null), tiles = recordTones(theme === 'dark');

  // Investment scenarios.
  const [values, setValues] = useKept<Record<string, string>>(key('assumptions'), assumptions);
  // The comparison shows only after the button is tapped, and only for the values it was made with.
  const [compared, setCompared] = useKept<Record<string, string> | null>(key('compared'), null);
  const [tried, setTried] = useState(false);
  const revealResults = useRef(false);
  const wrong = (from: Record<string, string>) => fields.filter(([name, , min, max]) => from[name].trim() === '' || !(Number(from[name]) >= min && Number(from[name]) <= max) || (name === 'years' && !Number.isInteger(Number(from[name])))).map(([name]) => name as string);
  const invalid = tried ? wrong(values) : [];
  const results = useMemo(() => {
    if (!compared || fields.some(([name]) => compared[name] !== values[name])) return [];
    const n = (name: string) => Number(compared[name]);
    return calculateScenarios({ price: n('price'), acquisition: n('acquisition'), holding: n('holding'), selling: n('selling'), inflation: n('inflation'), years: n('years'), monthlyRent: n('monthlyRent'), rates: [n('rate0'), n('rate1'), n('rate2')] });
  }, [compared, values]);
  function compareScenarios() {
    const filled = Object.fromEntries(fields.map(([name]) => [name, values[name].trim() || assumptions[name]]));
    Keyboard.dismiss(); setValues(filled);
    if (wrong(filled).length) { setTried(true); return; }
    revealResults.current = true;
    setTried(false); setCompared(filled);
  }
  // The app's own short form (₹40.85L, ₹1.08Cr): Android ignores the "compact" number style and printed ₹40,85,364.0.
  const money = (value: number) => formatMoney(value || 0, currency, rates);
  const highest = Math.max(0, ...results.map(r => r.gross));

  const card = [s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }];
  const ink = { color: c.ink };
  const h2 = (title: string, icon: ComponentProps<typeof Ionicons>['name'], tone: Tone) => <View style={s.h2Row}><View style={[s.h2Icon, { backgroundColor: tiles[tone].tint }]}><Ionicons name={icon} size={21} color={tiles[tone].ink} /></View><Text accessibilityRole="header" style={[s.h2, ink]}>{t(title)}</Text></View>;
  const softBox = theme === 'dark' ? '#37264B' : '#EFE7FB';
  if (tab === 1 && record) return <SellerRecords.Provider value={records}><RecordTool id={record} /></SellerRecords.Provider>;

  return <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <PageHeading title={t('A little research.')} theme={theme} />
    <View style={s.tabs}>{['Plot references', 'Legal search', 'Investment scenarios'].map((label, i) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: i === tab }} onPress={() => i !== tab && onTab(i)}
      style={[s.tab, i === tab ? { backgroundImage: 'linear-gradient(120deg, #6534DC, #D63ABD)', backgroundColor: '#6534DC', borderColor: 'transparent' } : { backgroundColor: x.chip, borderColor: c.line }]}>
      <Text style={[s.tabText, { color: i === tab ? '#FFFFFF' : x.chipText, fontWeight: i === tab ? '600' : '500' }]}>{t(label)}</Text>
    </Pressable>)}</View>

    {tab === 0 && plots}

    {tab === 1 && <SellerRecords.Provider value={records}><RecordServices /></SellerRecords.Provider>}

    {tab === 2 && <>
      <View style={[card, s.legalCard]}>
        {h2('Your investment assumptions', 'calculator', 'pink')}
        {fieldRows.map((row, n) => <View key={n} style={s.fieldRow}>{row.map(([name, label], i) => {
          const tone = name.startsWith('rate') ? tiles[scenarioLooks[i].tone] : undefined;
          return <View key={name} style={s.assumption}>
            <Text style={[s.assumptionLabel, { color: tone?.ink ?? x.field }]}>{t(label)}</Text>
            <TextInput accessibilityLabel={label} value={values[name]} onChangeText={v => setValues({ ...values, [name]: v })} keyboardType="numbers-and-punctuation" placeholder={name === 'price' ? 'e.g. 5000000' : assumptions[name]} placeholderTextColor={x.faint}
              style={[s.input, s.assumptionInput, name === 'price' && s.priceInput, { backgroundColor: tone?.tint ?? softBox, borderColor: invalid.includes(name) ? '#D64545' : x.inputLine, color: x.inputText }]} />
          </View>;
        })}</View>)}
        {invalid.length > 0 && <Text accessibilityRole="alert" style={[s.error, { marginTop: 0 }]}>{t('Complete the assumptions within the displayed limits.')}</Text>}
        {!!values.price.trim() && !results.length && <Pressable accessibilityRole="button" onPress={compareScenarios} style={({ pressed }) => [s.submit, { backgroundImage: c.fill, backgroundColor: c.violet }, pressed && { opacity: 0.85 }]}><Ionicons name="bar-chart" size={18} color="#FFFFFF" /><Text style={s.submitText}>{t('Compare the scenarios')}</Text></Pressable>}
      </View>
      {results.length > 0 && <View style={[card, s.legalCard]} onLayout={event => { if (revealResults.current) { revealResults.current = false; scroller.current?.scrollTo({ y: event.nativeEvent.layout.y - 10, animated: true }); } }}>
        {h2('Compare the scenarios', 'bar-chart', 'violet')}
        <View style={s.bars}>
          <Text style={[s.barsTitle, { color: x.muted }]}>{t('Gross exit price')}</Text>
          {results.map((r, i) => <View key={r.label} style={s.barBlock}>
            <View style={s.barText}><Text style={[s.barName, ink]}>{t(r.label)}</Text><Text style={[s.barValue, ink]}>{money(r.gross)}</Text></View>
            <View style={[s.barTrack, { backgroundColor: tiles[scenarioLooks[i].tone].tint }]}><View style={[s.bar, { width: `${Math.max(r.gross / highest * 100, 1)}%`, backgroundColor: theme === 'dark' ? darkBars[i] : tiles[scenarioLooks[i].tone].ink }]} /></View>
          </View>)}
        </View>
        <Text style={[s.small, { color: x.muted, marginTop: 0 }]}>{t('Illustrative outcomes, not forecasts. Nearby landmarks and plot codes do not determine these rates.')}</Text>
      </View>}
      {results.map((r, i) => {
        const look = tiles[scenarioLooks[i].tone], result = r.profit < 0 ? { ink: theme === 'dark' ? '#F2A0A8' : '#B3261E', icon: 'arrow-down-circle' as const } : { ink: tiles.green.ink, icon: 'arrow-up-circle' as const };
        return <View key={r.label} style={[card, s.scenario]}>
          <View style={s.scenarioHead}>
            <View style={[s.h2Icon, { backgroundColor: look.tint }]}><Ionicons name={scenarioLooks[i].icon} size={21} color={look.ink} /></View>
            <Text accessibilityRole="header" style={[s.scenarioTitle, ink]}>{t(`${r.label} · ${r.rate}% annually`)}</Text>
          </View>
          <View style={[s.net, { backgroundColor: look.tint }]}>
            <Text style={[s.netLabel, { color: x.field }]}>{t('Net gain / loss before tax')}</Text>
            <View style={s.netRow}><Ionicons name={result.icon} size={26} color={result.ink} /><Text style={[s.netValue, { color: result.ink }]}>{money(r.profit)}</Text></View>
          </View>
          {([['Gross exit price', r.gross], ['Purchase plus acquisition costs', r.upfront], ['Total holding costs', r.holdingCosts], ['Total rental income', r.rent], ['Selling costs', r.sellingCosts], ["Net sale proceeds in today's money", r.realNetSale]] as const).map(([label, amount], n) =>
            <View key={label} style={[s.fact, { borderColor: c.line }, n === 0 && { borderTopWidth: 0 }]}><Text style={[s.factLabel, { color: x.muted }]}>{t(label)}</Text><Text style={[s.factValue, ink]}>{money(amount)}</Text></View>)}
        </View>;
      })}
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
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  h2Icon: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  h2: { fontFamily: font, flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '800' },
  small: { fontFamily: font, fontSize: 12, lineHeight: 19, marginTop: 10 },
  input: { fontFamily: font, fontSize: 16, minHeight: 50, paddingVertical: 10, paddingHorizontal: 18, borderWidth: 1.5, borderRadius: 999, fontWeight: '600' },
  submit: { flexDirection: 'row', gap: 8, minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  submitText: { fontFamily: font, fontSize: 15, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  legalCard: { gap: 14, padding: 18, borderRadius: 24 },
  error: { fontFamily: font, fontSize: 14, color: '#A8694C', backgroundColor: '#FFF1EB', borderColor: '#F3DACA', borderWidth: 1, borderRadius: 8, paddingVertical: 14, paddingHorizontal: 17, marginTop: 18 },
  // Investment scenarios. Labels in one row may take a different number of lines; the boxes under them stay level.
  fieldRow: { flexDirection: 'row', gap: 10 },
  assumption: { flex: 1, minWidth: 0, gap: 6 },
  assumptionLabel: { fontFamily: font, flexGrow: 1, fontSize: 13, lineHeight: 17, fontWeight: '600' },
  assumptionInput: { minWidth: 0, width: '100%', paddingHorizontal: 15, borderRadius: 18 },
  priceInput: { minHeight: 58, fontSize: 22, fontWeight: '800' },
  bars: { gap: 12 },
  barsTitle: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  barBlock: { gap: 6 },
  barText: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  barName: { fontFamily: font, flexShrink: 1, fontSize: 14, fontWeight: '600' },
  barValue: { fontFamily: font, fontSize: 14, fontWeight: '800' },
  barTrack: { height: 12, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 12, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  scenario: { padding: 18, paddingBottom: 8, borderRadius: 24 },
  scenarioHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scenarioTitle: { fontFamily: font, flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  net: { gap: 4, marginTop: 14, marginBottom: 4, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20 },
  netLabel: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  netRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  netValue: { fontFamily: font, flexShrink: 1, fontSize: 26, lineHeight: 33, fontWeight: '800' },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, paddingVertical: 12, borderTopWidth: 1 },
  factLabel: { fontFamily: font, fontSize: 14, flexShrink: 1 },
  factValue: { fontFamily: font, fontSize: 14, fontWeight: '700' },
});
