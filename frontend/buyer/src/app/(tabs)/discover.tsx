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
import { useResponsive } from '../../responsive';

export default function Discover() {
  const { listings, session } = useBuyer();
  const { tablet } = useResponsive();
  const auth = useAuth();
  const accountId = auth.session?.user.id || session?.user.id;
  const [search, setSearch] = useState(''), [purpose, setPurpose] = useState('Sale'), [type, setType] = useState('All types'), [city, setCity] = useState('All cities'), [budget, setBudget] = useState(0), [sort, setSort] = useState('Recommended');
  useFocusEffect(useCallback(() => {
    let active = true;
    if (accountId) void readBuyerPreferences(accountId).then(saved => { if (active && saved) { setCity(saved.city || 'All cities'); setType(saved.type || 'All types'); setBudget(Number(saved.maxPrice) || 0); } }).catch(() => { /* Keep the current filters when device storage is unavailable. */ });
    return () => { active = false; };
  }, [accountId]));
  function reset() { setSearch(''); setType('All types'); setCity('All cities'); setBudget(0); setSort('Recommended'); }
  const filtered = useMemo(() => listings.filter(p => p.purpose === purpose && (type === 'All types' || p.type === type) && (city === 'All cities' || p.city.toLowerCase() === city.toLowerCase()) && (!budget || p.price <= budget) && `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => sort === 'Price: low' ? a.price - b.price : sort === 'Price: high' ? b.price - a.price : 0), [listings, purpose, type, city, budget, search, sort]);
  return <Screen>
    <View style={{ gap: 8 }}>
      
    <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput accessibilityLabel="Search properties" placeholder="City, locality or property" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={[s.input, { minHeight: 36, paddingVertical: 6, fontSize: 14 }]} returnKeyType="search" />{search ? <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => setSearch('')} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.green} /></Pressable> : null}</View><View style={{ flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'space-between' }}><Filter title="Type" values={['All types', 'Plot', 'Apartment', 'House', 'Commercial', 'Farm land']} value={type} onChange={setType} /><Filter title="Location" values={[...new Set(['All cities', ...listings.map(p => p.city).filter(Boolean), city])]} value={city} onChange={setCity} /><Dropdown inline title={purpose === 'Rent' ? 'Monthly rent' : 'Price'} options={[...new Set([0, ...(purpose === 'Rent' ? [20000, 30000, 50000] : [5000000, 7500000, 10000000, 15000000]), budget])].map(value => ({ label: value ? money(value) : 'All', value: String(value) }))} value={String(budget)} onChange={next => setBudget(Number(next))} /><Filter title="Sort by" values={['Recommended', 'Price: low', 'Price: high']} value={sort} onChange={setSort} /></View></View><View style={[s.row, { justifyContent: 'space-between', flexWrap: 'nowrap', gap: 8 }]}><View style={[s.row, { gap: 8, flexWrap: 'nowrap' }]}>{['Sale', 'Rent'].map(value => <Chip small key={value} label={value === 'Sale' ? 'Buy a property' : 'Find a rental'} active={purpose === value} onPress={() => { setPurpose(value); setBudget(0); }} />)}</View><View style={[s.row, { gap: 10, flexWrap: 'nowrap' }]}><Text accessibilityLabel={`${filtered.length} ${filtered.length === 1 ? 'property' : 'properties'}`} style={[s.filterLabel, { fontSize: 12, marginBottom: 0 }]}>({filtered.length})</Text><Pressable accessibilityRole="button" onPress={reset} style={[s.textButton, { minHeight: 30 }]}><Text style={[s.filterLabel, { fontSize: 12, marginBottom: 0 }]}>Reset filters</Text></Pressable></View></View>{filtered.length ? <PropertyGrid properties={filtered} /> : <View style={s.empty}><Text style={s.heading}>No properties match just yet.</Text><Text style={s.subtitle}>Try another location, type or budget.</Text><Pressable accessibilityRole="button" onPress={reset} style={s.primary}><Text style={s.primaryText}>Reset filters</Text></Pressable></View>}<View style={{ marginTop: 12 }}><BuyerAdCarousel /></View></Screen>;
}
function Filter({ title, values, value, onChange }: { title: string; values: string[]; value: string; onChange: (next: string) => void }) { return <Dropdown inline title={title} options={values.map(next => ({ label: /^All /.test(next) || next === 'Recommended' ? 'All' : next, value: next }))} value={value} onChange={onChange} />; }
