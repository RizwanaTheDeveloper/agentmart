import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { getRates } from './currency';
import { convert, currencies, type Rates } from '../../shared/currency-math';
import Dropdown from './Dropdown';
import { t } from './i18n';
import { colors, themed } from './theme';

// Each currency's flag, from its main country. The picker shows only the flag; the list shows the flag, code and name.
// Flag images from flagcdn.com (emoji flags do not show on Windows, so an image is used instead).
const flagCountry: Record<string, string> = { INR: 'in', USD: 'us', EUR: 'eu', GBP: 'gb', AED: 'ae', SAR: 'sa', QAR: 'qa', KWD: 'kw', OMR: 'om', BHD: 'bh', SGD: 'sg', MYR: 'my', AUD: 'au', NZD: 'nz', CAD: 'ca', CHF: 'ch', JPY: 'jp', CNY: 'cn', THB: 'th' };
const options = currencies.map(item => ({ value: item.code, label: `${item.code} – ${item.name}` }));
// The closed picker shows only the flag.
const flagOnly = (option: { value: string }) => {
  const country = flagCountry[option.value];
  return country
    ? <Image accessibilityLabel={option.value} source={{ uri: `https://flagcdn.com/w40/${country}.png` }} style={{ width: 24, height: 17, borderRadius: 3 }} />
    : <Text style={{ fontWeight: '700' }}>{option.value}</Text>;
};
// The currencies buyers from abroad pick most often. Only the ones the rates service knows are shown.
const quickPicks = ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD'].filter(code => currencies.some(item => item.code === code));
const digits = (code: string, value: number) => ['JPY'].includes(code) || value >= 1000 ? 0 : value >= 1 ? 2 : 4;
const format = (code: string, value: number) => `${code} ${new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: digits(code, value) }).format(value)}`;

// Material elevation on Android, a soft shadow on iOS, and a CSS shadow on web.
const raised = Platform.select({
  android: { elevation: 2 },
  ios: { shadowColor: '#0B1F5C', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  default: { boxShadow: '0 2px 12px rgba(11,31,92,0.08)' },
});
// Android ripple on touch; iOS and web show the pressed state from the style instead.
const ripple = Platform.OS === 'android' ? { color: 'rgba(11,31,92,0.12)' } : undefined;

// Converts an amount between currencies, starting from the property's price in rupees (US dollars by default), for buyers who pay from abroad.
export default function CurrencyConverter({ amountInr, bare }: { amountInr?: number; bare?: boolean }) {
  const [text, setText] = useState(amountInr && amountInr > 0 ? String(Math.round(amountInr)) : '');
  // The amount follows the property price whenever it changes (another listing opened), not only the first time the converter shows.
  const [seenInr, setSeenInr] = useState(amountInr);
  if (amountInr !== seenInr) {
    setSeenInr(amountInr);
    if (amountInr && amountInr > 0) setText(String(Math.round(amountInr)));
  }
  const [from, setFrom] = useState('INR'), [to, setTo] = useState('USD');
  const [focused, setFocused] = useState(false);
  const [data, setData] = useState<Rates | null>(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getRates().then(rates => { if (active) setData(rates); }).catch(() => { if (active) setError(t('Could not load exchange rates. Check your connection and try again.')); });
    return () => { active = false; };
  }, [attempt]);
  const amount = Number(text.replace(/,/g, ''));
  // The same currency on both sides needs no rates at all, so it works offline and before any rates have loaded.
  const same = from === to;
  const result = useMemo(() => (same ? (amount >= 0 ? amount : null) : data && amount >= 0 ? convert(amount, from, to, data) : null), [same, data, amount, from, to]);
  const oneUnit = same ? 1 : data ? convert(1, from, to, data) : null;
  const swap = () => { setFrom(to); setTo(from); };

  return <View style={st.box}>
    {!bare && <Text accessibilityRole="header" style={st.title}>{t('Currency converter')}</Text>}

    {/* You pay: the same card as You get, with the amount typed under the label and the currency on the right. */}
    <View style={[st.result, raised]}>
      <View style={st.resultText}>
        <Text style={st.label}>{t('You pay')}</Text>
        <TextInput
          accessibilityLabel={t('Amount')}
          value={text}
          onChangeText={value => setText(value.replace(/[^0-9.,]/g, ''))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.muted}
          style={[st.amountInput, focused && st.amountFocused]}
        />
      </View>
      <View style={st.currencyBox}><Dropdown title={t('From')} options={options} value={from} onChange={setFrom} searchable compact hideLabel shownNode={flagOnly} /></View>
    </View>

    {/* One tap swaps the two currencies: a round button that sits between the two cards. */}
    <View style={st.swapRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Swap currencies')}
        android_ripple={ripple}
        onPress={swap}
        style={({ pressed }) => [st.swap, raised, pressed && st.pressed]}
      >
        <Ionicons name="swap-vertical" size={22} color="white" />
      </Pressable>
    </View>

    {/* You get: the converted amount, the rate, and the currency to convert into. */}
    <View style={[st.result, raised]}>
      <View style={st.resultText}>
        <Text style={st.label}>{t('You get')}</Text>
        <Text accessibilityLiveRegion="polite" style={st.resultAmount}>{result === null ? '—' : format(to, result)}</Text>
      </View>
      <View style={st.toBox}><Dropdown title={t('To')} options={options} value={to} onChange={setTo} searchable compact hideLabel shownNode={flagOnly} /></View>
    </View>
    {oneUnit !== null && <Text style={st.rate}>1 {from} = {oneUnit.toLocaleString('en-US', { maximumFractionDigits: 6 })} {to}</Text>}

    {/* Quick picks: 48dp tall touch targets, selected chips filled green. */}
    <View style={st.chips}>
      {quickPicks.map(code => {
        const selected = code === to;
        return <Pressable
          key={code}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          android_ripple={ripple}
          onPress={() => setTo(code)}
          style={({ pressed }) => [st.chip, selected && st.chipOn, pressed && st.pressed]}
        >
          <Text style={[st.chipText, selected && st.chipTextOn]}>{code}</Text>
        </Pressable>;
      })}
    </View>

    
    {same ? null : error ? <View style={st.errorBox}>
      <Text style={st.errorText}>{error}</Text>
      <Pressable accessibilityRole="button" android_ripple={ripple} onPress={() => { setError(''); setAttempt(attempt + 1); }} style={st.retry}><Text style={st.retryText}>{t('Try again')}</Text></Pressable>
    </View>
      : !data ? <Text style={st.hint}>{t('Loading exchange rates…')}</Text>
      : null}
  </View>;
}

const st = themed(() => StyleSheet.create({
  // A compact filled card: 12dp padding and corners, capped in width so it stays tidy on wide web screens.
  box: { gap: 8, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.surface, borderRadius: 14, padding: 12 },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 12, color: colors.muted },
  label: { fontSize: 11, fontWeight: '600', color: colors.muted, letterSpacing: 0.3 },
  // Outlined field: a 1px outline that turns green while typing.
  field: { gap: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background, paddingHorizontal: 10, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amountInput: { minWidth: 0, minHeight: 32, fontSize: 22, fontWeight: '700', color: colors.green, paddingVertical: 0, paddingHorizontal: 0 },
  amountFocused: { backgroundColor: colors.surface },
  currencyBox: { width: 92, maxWidth: '44%' },
  swapRow: { alignItems: 'center', marginVertical: -16, zIndex: 1 },
  // Round 36dp button, a smaller Android floating-action style.
  swap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 2, borderColor: colors.surface },
  pressed: { opacity: 0.85 },
  // Result: a tonal card with the converted amount as the largest text.
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, backgroundColor: colors.soft, padding: 12 },
  resultText: { flex: 1, minWidth: 0, gap: 4 },
  resultAmount: { fontSize: 22, fontWeight: '700', color: colors.green },
  rate: { fontSize: 12, color: colors.muted, marginTop: 6, paddingHorizontal: 4 },
  toBox: { width: 92, maxWidth: '44%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 30, minWidth: 46, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  chipTextOn: { color: 'white' },
  errorBox: { gap: 6, backgroundColor: '#fdf0f0', borderRadius: 10, padding: 10 },
  errorText: { color: '#9b2c2c', fontSize: 13 },
  retry: { minHeight: 36, justifyContent: 'center' },
  retryText: { color: colors.green, fontWeight: '700' },
}));
