import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { readBuyerPreferences } from '../../buyer-preferences';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Chip, PropertyGrid, Screen } from '../../components';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import BuyerAdCarousel from '../../BuyerAdCarousel';
import BuyerFilters from '../../BuyerFilters';
import PropertyVideos from '../../PropertyVideos';
import { buildContext, distinct, emptyFilters, field, matchesFilters, type PropertyFilters } from '../../../../shared/property-filters';
import { t } from '../../i18n';

// Properties shown before "View all properties".
const FIRST_PAGE = 4;

export default function Discover() {
  const { listings, session } = useBuyer();
  const auth = useAuth();
  const accountId = auth.session?.user.id || session?.user.id;
  const [search, setSearch] = useState(''), [purpose, setPurpose] = useState('Sale'), [sort, setSort] = useState('Recommended'), [showAll, setShowAll] = useState(false), [adv, setAdv] = useState<PropertyFilters>(emptyFilters);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (accountId) void readBuyerPreferences(accountId).then(saved => { if (active && saved) setAdv(old => ({ ...old, city: saved.city && saved.city !== 'All cities' ? saved.city : old.city, maxPrice: Number(saved.maxPrice) ? String(Number(saved.maxPrice)) : old.maxPrice })); }).catch(() => { /* Keep the current filters when device storage is unavailable. */ });
    return () => { active = false; };
  }, [accountId]));
  function reset() { setAdv(emptyFilters); setSearch(''); setSort('Recommended'); }
  const ctx = useMemo(() => buildContext(listings), [listings]);
  const lists = useMemo(() => ({ locations: listings.map(p => ({ state: String(field(p, 'state') || '').trim(), district: String(field(p, 'district') || '').trim() })), microMarkets: distinct(listings, p => field(p, 'microMarket')) }), [listings]);
  const filtered = useMemo(() => listings.filter(p => p.purpose === purpose && matchesFilters(p, adv, ctx) && `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => sort === 'Price: low' ? a.price - b.price : sort === 'Price: high' ? b.price - a.price : 0), [listings, purpose, search, sort, adv, ctx]);
  return <Screen>
    <View style={{ gap: 8 }}>
      
    <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput accessibilityLabel={t('Search properties')} placeholder={t('City, locality or property')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={[s.input, { minHeight: 36, paddingVertical: 6, fontSize: 14 }]} returnKeyType="search" />{search ? <Pressable accessibilityLabel={t('Clear search')} accessibilityRole="button" onPress={() => setSearch('')} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.green} /></Pressable> : null}</View></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 12, paddingRight: 8 }}><View style={[s.row, { gap: 8, flexWrap: 'nowrap' }]}>{['Sale', 'Rent'].map(value => <Chip small key={value} label={value === 'Sale' ? t('Buy a property') : t('Find a rental')} active={purpose === value} onPress={() => { setPurpose(value); }} />)}</View><View style={[s.row, { gap: 10, flexWrap: 'nowrap' }]}><BuyerFilters value={adv} onChange={setAdv} lists={lists} sort={sort} onSort={setSort} /><Text accessibilityLabel={t(filtered.length === 1 ? '{count} property' : '{count} properties', { count: filtered.length })} style={[s.filterLabel, { fontSize: 13, fontWeight: '800', color: colors.green, backgroundColor: colors.soft, borderColor: colors.green, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', marginBottom: 0 }]}>{filtered.length}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Reset filters')} onPress={reset} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}><Ionicons name="refresh" size={16} color={colors.green} /><Text style={{ fontSize: 13, fontWeight: '700', color: colors.green }}>{t('Reset filters')}</Text></Pressable></View></ScrollView>{filtered.length ? <><PropertyVideos properties={filtered} /><PropertyGrid properties={showAll ? filtered : filtered.slice(0, FIRST_PAGE)} />{(!showAll || filtered.length > FIRST_PAGE) && <Pressable accessibilityRole="button" accessibilityLabel={t(showAll ? 'View less' : 'View all properties')} onPress={() => { if (showAll) setShowAll(false); else { reset(); setShowAll(true); } }} style={[s.textButton, { alignSelf: 'flex-end', minHeight: 28, marginTop: -10, marginBottom: -20 }]}><Text style={{ color: colors.green, fontWeight: '700', fontSize: 15 }}>{`${t(showAll ? 'View less' : 'View all properties')} →`}</Text></Pressable>}</> : <View style={s.empty}><Text style={s.heading}>{t('No properties match just yet.')}</Text><Text style={s.subtitle}>{t('Try another location, type or budget.')}</Text><Pressable accessibilityRole="button" onPress={reset} style={s.primary}><Text style={s.primaryText}>{t('Reset filters')}</Text></Pressable></View>}<View style={{ marginTop: 12 }}><BuyerAdCarousel /></View></Screen>;

}
