import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { readBuyerPreferences } from '../../buyer-preferences';
import { Pressable, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { PropertyGrid, Screen } from '../../components';
import { PurposeSwitch, ResultCount, RoundButton } from '../../DiscoverBar';
import { useBuyer } from '../../state';
import { colors, styles as s } from '../../theme';
import BuyerAd, { adAfter, firstAdAfter } from '../../BuyerAd';
import BuyerFilters from '../../BuyerFilters';
import { activeFilterCount, buildContext, distinct, emptyFilters, field, localityOf, matchesFilters, stateOf, type PropertyFilters } from '../../../../shared/property-filters';
import { t } from '../../i18n';
import { useSavedSearches } from '../../saved-searches';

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
  // A search with a city is saved automatically a moment after the buyer stops changing filters, so new matching listings alert them without any button.
  // A repeat of an already saved search, or a full list of 20, is quietly ignored (the Notifications screen lets them delete old ones).
  const saved = useSavedSearches(), addSearch = saved.add, signedIn = saved.signedIn;
  const searchType = purpose === 'Commercial' ? 'Commercial' : purpose === 'Agricultural' ? 'Farm land' : adv.types.length === 1 ? adv.types[0] : '';
  useEffect(() => {
    if (!signedIn || !adv.city.trim()) return;
    const timer = setTimeout(() => { void addSearch({ city: adv.city, type: searchType, purpose: purpose === 'Sale' || purpose === 'Rent' ? purpose.toLowerCase() : '', minPrice: Number(adv.minPrice) || 0, maxPrice: Number(adv.maxPrice) || 0 }).catch(() => undefined); }, 3000);
    return () => clearTimeout(timer);
  }, [signedIn, addSearch, adv.city, adv.minPrice, adv.maxPrice, searchType, purpose]);
  const showSearch = searchOpen || search !== '';
  function closeSearch() { setSearch(''); setSearchOpen(false); }
  function reset() { setAdv(emptyFilters); closeSearch(); setSort('Recommended'); }
  const narrowed = activeFilterCount(adv) > 0 || search.trim() !== '' || sort !== 'Recommended';
  const ctx = useMemo(() => buildContext(listings), [listings]);
  const lists = useMemo(() => ({ locations: listings.map(p => ({ state: stateOf(p), district: String(field(p, 'district') || '').trim(), village: localityOf(p) })), microMarkets: distinct(listings, p => field(p, 'microMarket')) }), [listings]);
  const filtered = useMemo(() => listings.filter(p => (purpose === 'All' || (purpose === 'Commercial' ? p.type === 'Commercial' : purpose === 'Agricultural' ? p.type === 'Farm land' : p.purpose === purpose)) && matchesFilters(p, adv, ctx) && `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => sort === 'Price: low' ? a.price - b.price : sort === 'Price: high' ? b.price - a.price : 0), [listings, purpose, search, sort, adv, ctx]);
  return <Screen>
    {/* One line: the purpose pill stays in place and its choices scroll inside it; the count (with reset while something narrows the list),
        search and filters always stay visible on the right. */}
    <View style={[s.row, { gap: 6, flexWrap: 'nowrap', paddingVertical: 0 }]}>
      <PurposeSwitch value={purpose} onChange={setPurpose} />
      <ResultCount count={filtered.length} onReset={narrowed ? reset : undefined} />
      <View style={[s.row, { gap: 6, flexWrap: 'nowrap', flexShrink: 0 }]}><RoundButton icon="search" label={showSearch ? t('Close search') : t('Search properties')} active={showSearch} onPress={() => (showSearch ? closeSearch() : setSearchOpen(true))} /><BuyerFilters value={adv} onChange={setAdv} lists={lists} sort={sort} onSort={setSort} /></View>
    </View>
    {showSearch ? <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput autoFocus accessibilityLabel={t('Search properties')} placeholder={t('City, locality or property')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={[s.input, { minHeight: 36, paddingVertical: 6, fontSize: 14, borderWidth: 0, backgroundColor: 'transparent', boxShadow: 'none' }]} returnKeyType="search" /><Pressable accessibilityLabel={t('Close search')} accessibilityRole="button" onPress={closeSearch} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.green} /></Pressable></View> : null}{filtered.length ? <PropertyGrid properties={filtered} renderAfterPair={pair => { const ad = adAfter((pair + 1) * 2); return ad < 0 ? null : <BuyerAd index={ad} />; }} /> : <View style={s.empty}><Text style={s.heading}>{t('No properties match just yet.')}</Text><Text style={s.subtitle}>{t('Try another location, type or budget.')}</Text><Pressable accessibilityRole="button" onPress={reset} style={s.primary}><Text style={s.primaryText}>{t('Reset')}</Text></Pressable></View>}{filtered.length < firstAdAfter && <BuyerAd />}</Screen>;
}
