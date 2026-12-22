import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { readBuyerPreferences } from '../../buyer-preferences';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { PropertyGrid, Screen } from '../../components';
import { PurposeSwitch, ResultCount, RoundButton } from '../../DiscoverBar';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import BuyerAd, { adAfter, firstAdAfter } from '../../BuyerAd';
import BuyerFilters from '../../BuyerFilters';
import { activeFilterCount, buildContext, distinct, emptyFilters, field, localityOf, matchesFilters, stateOf, type PropertyFilters } from '../../../../shared/property-filters';
import { t } from '../../i18n';

export default function Discover() {
  const { listings, session } = useBuyer();
  const auth = useAuth();
  const accountId = auth.session?.user.id || session?.user.id;
  const [search, setSearch] = useState(''), [purpose, setPurpose] = useState('Sale'), [sort, setSort] = useState('Recommended'), [adv, setAdv] = useState<PropertyFilters>(emptyFilters);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (accountId) void readBuyerPreferences(accountId).then(saved => { if (active && saved) setAdv(old => ({ ...old, city: saved.city && saved.city !== 'All cities' ? saved.city : old.city, maxPrice: Number(saved.maxPrice) ? String(Number(saved.maxPrice)) : old.maxPrice })); }).catch(() => { /* Keep the current filters when device storage is unavailable. */ });
    return () => { active = false; };
  }, [accountId]));
  // The search box opens from the search button and stays open while it holds text; closing it clears the search.
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearch = searchOpen || search !== '';
  function closeSearch() { setSearch(''); setSearchOpen(false); }
  function reset() { setAdv(emptyFilters); closeSearch(); setSort('Recommended'); }
  const narrowed = activeFilterCount(adv) > 0 || search.trim() !== '' || sort !== 'Recommended';
  const ctx = useMemo(() => buildContext(listings), [listings]);
  const lists = useMemo(() => ({ locations: listings.map(p => ({ state: stateOf(p), district: String(field(p, 'district') || '').trim(), village: localityOf(p) })), microMarkets: distinct(listings, p => field(p, 'microMarket')) }), [listings]);
  const filtered = useMemo(() => listings.filter(p => (purpose === 'All' || (purpose === 'Commercial' ? p.type === 'Commercial' : purpose === 'Agricultural' ? p.type === 'Farm land' : p.purpose === purpose)) && matchesFilters(p, adv, ctx) && `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => sort === 'Price: low' ? a.price - b.price : sort === 'Price: high' ? b.price - a.price : 0), [listings, purpose, search, sort, adv, ctx]);
  return <Screen>
    {/* Buy / Rent and the number found on the left; search and filters on the right. Reset sits inside the count, only while something narrows the list.
        Scrolls sideways only if a long translation needs the room. */}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, paddingHorizontal: 2 }}>
      <View style={[s.row, { gap: 6, flexWrap: 'nowrap' }]}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexShrink: 1, flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 4 }}><PurposeSwitch value={purpose} onChange={setPurpose} /></ScrollView><ResultCount count={filtered.length} onReset={narrowed ? reset : undefined} /></View>
      <View style={[s.row, { gap: 6, flexWrap: 'nowrap' }]}><RoundButton icon="search" label={showSearch ? t('Close search') : t('Search properties')} active={showSearch} onPress={() => (showSearch ? closeSearch() : setSearchOpen(true))} /><BuyerFilters value={adv} onChange={setAdv} lists={lists} sort={sort} onSort={setSort} /></View>
    </ScrollView>
    {showSearch ? <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput autoFocus accessibilityLabel={t('Search properties')} placeholder={t('City, locality or property')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={[s.input, { minHeight: 36, paddingVertical: 6, fontSize: 14, borderWidth: 0, backgroundColor: 'transparent', boxShadow: 'none' }]} returnKeyType="search" /><Pressable accessibilityLabel={t('Close search')} accessibilityRole="button" onPress={closeSearch} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.green} /></Pressable></View> : null}{filtered.length ? <PropertyGrid properties={filtered} renderAfterPair={pair => { const ad = adAfter((pair + 1) * 2); return ad < 0 ? null : <BuyerAd index={ad} />; }} /> : <View style={s.empty}><Text style={s.heading}>{t('No properties match just yet.')}</Text><Text style={s.subtitle}>{t('Try another location, type or budget.')}</Text><Pressable accessibilityRole="button" onPress={reset} style={s.primary}><Text style={s.primaryText}>{t('Reset')}</Text></Pressable></View>}{filtered.length < firstAdAfter && <BuyerAd />}</Screen>;
}
