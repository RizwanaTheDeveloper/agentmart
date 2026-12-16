import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { getRates } from './currency';
import { convert, currencies, type Rates } from '../../shared/currency-math';
import Dropdown from './Dropdown';
import { t } from './i18n';
import { colors, themed } from './theme';

const options = currencies.map(item => ({ value: item.code, label: `${item.code} – ${item.name}` }));
const digits = (code: string, value: number) => ['JPY'].includes(code) || value >= 1000 ? 0 : value >= 1 ? 2 : 4;
const format = (code: string, value: number) => `${code} ${new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: digits(code, value) }).format(value)}`;

// Converts an amount between currencies, starting from the property's price in rupees, for buyers who pay from abroad.
export default function CurrencyConverter({ amountInr, bare }: { amountInr?: number; bare?: boolean }) {
  const [text, setText] = useState(amountInr && amountInr > 0 ? String(Math.round(amountInr)) : '');
  const [from, setFrom] = useState('INR'), [to, setTo] = useState('USD');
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
    {!bare && <Text style={st.title}>{t('Currency converter')}</Text>}
    <Text style={st.label}>{t('Amount')}</Text>
    <TextInput accessibilityLabel={t('Amount')} value={text} onChangeText={value => setText(value.replace(/[^0-9.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.muted} style={st.input} />
    <View style={st.pair}>
      <View style={{ flex: 1 }}><Dropdown title={t('From')} options={options} value={from} onChange={setFrom} searchable /></View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Swap currencies')} onPress={swap} style={st.swap}><Ionicons name="swap-horizontal" size={20} color={colors.green} /></Pressable>
      <View style={{ flex: 1 }}><Dropdown title={t('To')} options={options} value={to} onChange={setTo} searchable /></View>
    </View>
    {same ? null : error ? <View style={st.errorBox}><Text style={st.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setError(''); setAttempt(attempt + 1); }} style={st.retry}><Text style={st.retryText}>{t('Try again')}</Text></Pressable></View>
      : !data ? <Text style={st.hint}>{t('Loading exchange rates…')}</Text>
      : null}
    {(same || data) && <View style={st.result}>
        <Text style={st.from}>{text ? format(from, amount || 0) : '—'} =</Text>
        <Text accessibilityLiveRegion="polite" style={st.to}>{result === null ? '—' : format(to, result)}</Text>
        {oneUnit !== null && <Text style={st.rate}>1 {from} = {oneUnit.toLocaleString('en-US', { maximumFractionDigits: 6 })} {to}</Text>}
      </View>}
    {!same && !data && !!error && <Text style={st.note}>{t('Rates are unavailable, so no converted amount is shown.')}</Text>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  box: { gap: 10, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 1px 2px rgba(11,31,92,0.05), 0 8px 24px rgba(11,31,92,0.07)' },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 13, color: colors.muted },
  label: { fontSize: 12, fontWeight: '600', color: colors.muted },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background, paddingHorizontal: 14, fontSize: 18, fontWeight: '600', color: colors.ink },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  swap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  result: { gap: 2, backgroundColor: colors.soft, borderRadius: 14, padding: 14 },
  from: { fontSize: 14, color: colors.muted },
  to: { fontSize: 26, fontWeight: '800', color: colors.green },
  rate: { fontSize: 12, color: colors.muted, marginTop: 4 },
  note: { fontSize: 11, lineHeight: 16, color: colors.muted },
  errorBox: { gap: 8, backgroundColor: '#fdf0f0', borderRadius: 10, padding: 12 },
  errorText: { color: '#9b2c2c', fontSize: 14 },
  retry: { minHeight: 40, justifyContent: 'center' },
  retryText: { color: colors.green, fontWeight: '700' },
}));
