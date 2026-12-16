import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Intro, Screen } from '../../components';
import { t } from '../../i18n';
import { registerAuctions, registerEnabled, type RegisterAuctions } from '../../register';
import { useBuyer } from '../../state';
import { colors, themed } from '../../theme';

const rupees = (value?: number) => value === undefined ? '' : `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)}`;

// Upcoming bank (SARFAESI), tribunal and government property auctions near a city, from India Property Register.
export default function Auctions() {
  const store = useBuyer();
  // The cities buyers already browse here come first.
  const cities = useMemo(() => [...new Set(store.listings.map(p => p.city).filter(Boolean))].slice(0, 8), [store.listings]);
  const [chosen, setChosen] = useState(''), [typed, setTyped] = useState('');
  const city = (chosen || cities[0] || '').trim();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  // The answer for one city; while it belongs to another city, that city is loading.
  const [answer, setAnswer] = useState<{ city: string; data?: RegisterAuctions; error?: string } | null>(null);
  useEffect(() => { void registerEnabled().then(setEnabled); }, []);
  useEffect(() => {
    if (!enabled || city.length < 3) return;
    let active = true;
    registerAuctions(city).then(data => active && setAnswer({ city, data }), e => active && setAnswer({ city, error: e instanceof Error ? e.message : t('Could not load auctions. Try again later.') }));
    return () => { active = false; };
  }, [city, enabled]);
  const current = answer?.city === city ? answer : null, loading = !!enabled && city.length >= 3 && !current;
  const result = current?.data, error = current?.error;
  const search = () => { if (typed.trim().length >= 3) setChosen(typed.trim()); };
  return <Screen>
    <Intro noEyebrow title={t('Bank auctions')} subtitle={t('Upcoming bank, tribunal and government property auctions near you.')} />
    {enabled === false ? <Empty title={t('Not available yet')} message={t('Bank auctions are not set up on this server.')} /> : <>
      <View style={st.searchRow}>
        <TextInput accessibilityLabel={t('City or district')} value={typed} onChangeText={setTyped} onSubmitEditing={search} returnKeyType="search" placeholder={t('City or district')} placeholderTextColor={colors.muted} style={st.input} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Search')} onPress={search} style={st.searchButton}><Ionicons name="search" size={20} color="white" /></Pressable>
      </View>
      {cities.length > 0 && <View style={st.chips}>{cities.map(name => <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: name === city }} onPress={() => setChosen(name)} style={[st.chip, name === city && st.chipOn]}><Text style={[st.chipText, name === city && st.chipTextOn]}>{name}</Text></Pressable>)}</View>}
      {loading && <ActivityIndicator color={colors.green} />}
      {!!error && <Text style={st.muted}>{error}</Text>}
      {result && <Text style={st.muted}>{t('Upcoming auctions in {area}', { area: result.area })}</Text>}
      {result && !result.auctions.length && <Empty title={t('No upcoming auctions')} message={t('Try another city or district.')} />}
      {result?.auctions.map(a => <View key={a.id} style={st.card}>
        <Text style={st.cardTitle}>{a.title}</Text>
        {!!a.reserve && <Text style={st.price}>{t('Reserve price')} {rupees(a.reserve)}</Text>}
        {[a.emd ? `${t('EMD')} ${rupees(a.emd)}` : '', a.date ? `${t('Auction on')} ${a.date.slice(0, 10)}` : '', a.issuer, a.place].filter(Boolean).map(line => <Text key={line} style={st.line}>{line}</Text>)}
        {!!a.url && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(a.url!)} style={st.link}><Text style={st.linkText}>{t('View on India Property Register')}</Text><Ionicons name="open-outline" size={14} color={colors.green} /></Pressable>}
      </View>)}
      {result && result.auctions.length > 0 && <Text style={st.small}>{t('Source: India Property Register. Check the auction notice from the bank, inspect the property and verify its title before you bid.')}</Text>}
    </>}
  </Screen>;
}

const st = themed(() => StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  searchButton: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  chipTextOn: { color: 'white' },
  card: { gap: 4, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 16 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  price: { fontSize: 17, fontWeight: '800', color: colors.green },
  line: { fontSize: 14, color: colors.muted },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  linkText: { color: colors.green, fontWeight: '700', fontSize: 13 },
}));
