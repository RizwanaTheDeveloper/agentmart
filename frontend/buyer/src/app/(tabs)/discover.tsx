import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { readBuyerPreferences } from '../../buyer-preferences';
import { Pressable, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Chip, PropertyGrid, Screen, money } from '../../components';
import Dropdown from '../../Dropdown';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import BuyerAdCarousel from '../../BuyerAdCarousel';
import { t } from '../../i18n';

// Properties shown before "View all properties".
const FIRST_PAGE = 4;

export default function Discover() {
  const { listings, session } = useBuyer();
  const auth = useAuth();
  const accountId = auth.session?.user.id || session?.user.id;
  const [search, setSearch] = useState(''), [purpose, setPurpose] = useState('Sale'), [type, setType] = useState('All types'), [city, setCity] = useState('All cities'), [budget, setBudget] = useState(0), [sort, setSort] = useState('Recommended'), [showAll, setShowAll] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (accountId) void readBuyerPreferences(accountId).then(saved => { if (active && saved) { setCity(saved.city || 'All cities'); setType(saved.type || 'All types'); setBudget(Number(saved.maxPrice) || 0); } }).catch(() => { /* Keep the current filters when device storage is unavailable. */ });
    return () => { active = false; };
  }, [accountId]));
  function reset() { setSearch(''); setType('All types'); setCity('All cities'); setBudget(0); setSort('Recommended'); }
  const filtered = useMemo(() => listings.filter(p => p.purpose === purpose && (type === 'All types' || p.type === type) && (city === 'All cities' || p.city.toLowerCase() === city.toLowerCase()) && (!budget || p.price <= budget) && `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => sort === 'Price: low' ? a.price - b.price : sort === 'Price: high' ? b.price - a.price : 0), [listings, purpose, type, city, budget, search, sort]);
  return <Screen>
    <View style={{ gap: 8 }}>
      
    <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput accessibilityLabel={t('Search properties')} placeholder={t('City, locality or property')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={[s.input, { minHeight: 36, paddingVertical: 6, fontSize: 14 }]} returnKeyType="search" />{search ? <Pressable accessibilityLabel={t('Clear search')} accessibilityRole="button" onPress={() => setSearch('')} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.green} /></Pressable> : null}</View><View style={{ flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'space-between' }}><Filter title={t('Type')} values={['All types', 'Plot', 'Apartment', 'House', 'Commercial', 'Farm land']} value={type} onChange={setType} /><Filter searchable title={t('Location')} values={[...new Set(['All cities', ...listings.map(p => p.city).filter(Boolean), city])]} value={city} onChange={setCity} /><Dropdown inline title={purpose === 'Rent' ? t('Monthly rent') : t('Price')} options={[...new Set([0, ...(purpose === 'Rent' ? [20000, 30000, 50000] : [5000000, 7500000, 10000000, 15000000]), budget])].map(value => ({ label: value ? money(value) : t('All'), value: String(value) }))} value={String(budget)} onChange={next => setBudget(Number(next))} custom={{ placeholder: purpose === 'Rent' ? t('Max rent in ₹, e.g. 25000') : t('Max price in ₹, e.g. 6000000'), preview: money }} /><Filter title={t('Sort by')} values={['Recommended', 'Price: low', 'Price: high']} value={sort} onChange={setSort} /></View></View><View style={[s.row, { justifyContent: 'space-between', flexWrap: 'nowrap', gap: 8 }]}><View style={[s.row, { gap: 8, flexWrap: 'nowrap' }]}>{['Sale', 'Rent'].map(value => <Chip small key={value} label={value === 'Sale' ? t('Buy a property') : t('Find a rental')} active={purpose === value} onPress={() => { setPurpose(value); setBudget(0); }} />)}</View><View style={[s.row, { gap: 10, flexWrap: 'nowrap' }]}><Text accessibilityLabel={t(filtered.length === 1 ? '{count} property' : '{count} properties', { count: filtered.length })} style={[s.filterLabel, { fontSize: 12, marginBottom: 0 }]}>({filtered.length})</Text><Pressable accessibilityRole="button" onPress={reset} style={[s.textButton, { minHeight: 30 }]}><Text style={[s.filterLabel, { fontSize: 12, marginBottom: 0 }]}>{t('Reset filters')}</Text></Pressable></View></View>{filtered.length ? <><PropertyGrid properties={showAll ? filtered : filtered.slice(0, FIRST_PAGE)} />{(!showAll || filtered.length > FIRST_PAGE) && <Pressable accessibilityRole="button" accessibilityLabel={t(showAll ? 'View less' : 'View all properties')} onPress={() => { if (showAll) setShowAll(false); else { reset(); setShowAll(true); } }} style={[s.textButton, { alignSelf: 'flex-end', minHeight: 28, marginTop: -10, marginBottom: -20 }]}><Text style={{ color: colors.green, fontWeight: '700', fontSize: 15 }}>{`${t(showAll ? 'View less' : 'View all properties')} →`}</Text></Pressable>}</> : <View style={s.empty}><Text style={s.heading}>{t('No properties match just yet.')}</Text><Text style={s.subtitle}>{t('Try another location, type or budget.')}</Text><Pressable accessibilityRole="button" onPress={reset} style={s.primary}><Text style={s.primaryText}>{t('Reset filters')}</Text></Pressable></View>}<View style={{ marginTop: 12 }}><BuyerAdCarousel /></View></Screen>;
}
function Filter({ title, values, value, onChange, searchable }: { title: string; values: string[]; value: string; onChange: (next: string) => void; searchable?: boolean }) { return <Dropdown inline title={title} options={values.map(next => ({ label: /^All /.test(next) || next === 'Recommended' ? t('All') : t(next), value: next }))} value={value} onChange={onChange} searchable={searchable} />; }
