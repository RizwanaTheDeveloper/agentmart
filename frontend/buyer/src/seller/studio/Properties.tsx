// Properties: the seller's inventory as on the web: the status row with counts, search, the type and sort pickers with icons,
// the grid or list view, and the advanced Filters panel.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { activeFilterCount, emptyFilters, type PropertyFilters as Advanced } from '../../../../shared/property-filters';
import type { SellerWorkspace } from '../workspace';
import { Button, Empty, Pills } from './common';
import { FilterPanel } from './PropertyFilters';
import { PropertyCard } from './PropertyCard';
import { filterProperties, canWrite, enquiriesFor, matchesStatus, propertyTypes, recordsOf, type Item, type SortOrder, type StatusFilter, type IconName } from './model';
import { st } from './styles';

const statuses: StatusFilter[] = ['All properties', 'Published', 'Private drafts', 'Available', 'Unavailable'];
const typeIcons: Record<string, IconName> = {
  'All types': 'grid-outline', Plot: 'map-outline', Apartment: 'business-outline', House: 'home-outline', Commercial: 'storefront-outline', 'Farm land': 'leaf-outline',
};
const sortIcons: Record<SortOrder, IconName> = { recent: 'time-outline', low: 'arrow-up-outline', high: 'arrow-down-outline' };

export default function Properties({ workspace, onOpen, onAdd }: { workspace: SellerWorkspace; onOpen: (property: Item) => void; onAdd: () => void }) {
  const { records, members, user } = workspace;
  const { width } = useWindowDimensions();
  const [status, setStatus] = useState<StatusFilter>('All properties');
  const [type, setType] = useState('All types');
  const [sort, setSort] = useState<SortOrder>('recent');
  const [search, setSearch] = useState('');
  const [advanced, setAdvanced] = useState<Advanced>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const properties = useMemo(() => recordsOf(records, 'property'), [records]);
  const shown = useMemo(() => filterProperties(records, members, { status, type, search, advanced, sort }), [records, members, status, type, search, advanced, sort]);
  const filters = activeFilterCount(advanced);
  const writable = canWrite(user.role);
  // The grid always shows two compact cards to a row, as on the web's phone layout; the list view is one column.
  const columns = layout === 'grid' ? 2 : 1;

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text accessibilityRole="header" style={{ flex: 1, color: colors.green, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }}>Properties</Text>
      {writable && <Button label="Add property" icon="add" onPress={onAdd} />}
    </View>
    <Pills label="Filter properties by status" value={status} onChange={setStatus} options={statuses.map(value => ({
      value, label: value, count: properties.filter(property => matchesStatus(property, value)).length,
    }))} />
    <View style={st.search}>
      <Ionicons name="search" size={18} color={colors.muted} />
      <TextInput accessibilityLabel="Search inventory" value={search} onChangeText={setSearch} placeholder="Search location, title or plot code"
        placeholderTextColor={colors.muted} style={st.searchInput} returnKeyType="search" />
      {!!search && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.muted} /></Pressable>}
    </View>
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Pills label="Property type" value={type} onChange={setType} options={['All types', ...propertyTypes].map(value => ({ value, label: value, icon: typeIcons[value] }))} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={filters ? `More filters (${filters})` : 'More filters'} onPress={() => setShowFilters(value => !value)}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: showFilters ? colors.green : colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="options-outline" size={20} color={showFilters ? colors.onPrimary : colors.ink} />
        {filters > 0 && <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.onPrimary, fontSize: 11, fontWeight: '700' }}>{filters}</Text>
        </View>}
      </Pressable>
    </View>
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Pills label="Sort properties" value={sort} onChange={setSort} options={[
          { value: 'recent', label: 'Recently updated', icon: sortIcons.recent }, { value: 'low', label: 'Price: low to high', icon: sortIcons.low }, { value: 'high', label: 'Price: high to low', icon: sortIcons.high },
        ]} />
      </View>
      <View style={{ flexDirection: 'row', borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' }}>
        {(['grid', 'list'] as const).map(option => <Pressable key={option} accessibilityRole="button" accessibilityLabel={option === 'grid' ? 'Grid view' : 'List view'}
          accessibilityState={{ selected: layout === option }} onPress={() => setLayout(option)}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: layout === option ? colors.green : 'transparent' }}>
          <Ionicons name={option === 'grid' ? 'grid-outline' : 'list-outline'} size={18} color={layout === option ? colors.onPrimary : colors.ink} />
        </Pressable>)}
      </View>
    </View>
    {showFilters && <FilterPanel key={JSON.stringify(advanced)} value={advanced} onApply={setAdvanced} onClose={() => setShowFilters(false)} properties={properties} />}
    <View style={{ gap: 2 }}>
      <Text style={st.subheading}>{shown.length} {shown.length === 1 ? 'property' : 'properties'}</Text>
      <Text style={st.muted}>Private drafts stay in your workspace until you publish.</Text>
    </View>
    {columns === 1
      ? shown.map(property => <PropertyCard key={property.id} property={property} enquiries={enquiriesFor(records, property.id).length} onPress={() => onOpen(property)} />)
      : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {shown.map(property => <View key={property.id} style={{ width: '48.5%' }}>
          <PropertyCard compact property={property} enquiries={enquiriesFor(records, property.id).length} onPress={() => onOpen(property)} />
        </View>)}
      </View>}
    {!shown.length && <Empty title="No properties here yet" text="Try different filters or add a property to your inventory."
      action={writable ? <Button label="Add property" icon="add" onPress={onAdd} /> : undefined} />}
  </View>;
}
