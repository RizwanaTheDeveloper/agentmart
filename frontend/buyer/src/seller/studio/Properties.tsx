// Properties: the seller's inventory with status pills, search, type and sort, and the advanced Filters panel.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { activeFilterCount, emptyFilters, type PropertyFilters as Advanced } from '../../../../shared/property-filters';
import type { SellerWorkspace } from '../workspace';
import { Button, Empty, Pills } from './common';
import { FilterPanel } from './PropertyFilters';
import { PropertyCard } from './PropertyCard';
import { filterProperties, canWrite, enquiriesFor, matchesStatus, propertyTypes, recordsOf, type Item, type SortOrder, type StatusFilter } from './model';
import { st } from './styles';

const statuses: StatusFilter[] = ['All properties', 'Published', 'Private drafts', 'Available', 'Unavailable'];

export default function Properties({ workspace, onOpen, onAdd }: { workspace: SellerWorkspace; onOpen: (property: Item) => void; onAdd: () => void }) {
  const { records, members, user } = workspace;
  const [status, setStatus] = useState<StatusFilter>('All properties');
  const [type, setType] = useState('All types');
  const [sort, setSort] = useState<SortOrder>('recent');
  const [search, setSearch] = useState('');
  const [advanced, setAdvanced] = useState<Advanced>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const properties = useMemo(() => recordsOf(records, 'property'), [records]);
  const shown = useMemo(() => filterProperties(records, members, { status, type, search, advanced, sort }), [records, members, status, type, search, advanced, sort]);
  const filters = activeFilterCount(advanced);
  const writable = canWrite(user.role);

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={st.heading}>Properties</Text>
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
        <Pills label="Property type" value={type} onChange={setType} options={['All types', ...propertyTypes].map(value => ({ value, label: value }))} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={filters ? `More filters (${filters})` : 'More filters'} onPress={() => setShowFilters(value => !value)}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: showFilters ? colors.green : colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="options-outline" size={20} color={showFilters ? '#FFFFFF' : colors.ink} />
        {filters > 0 && <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{filters}</Text>
        </View>}
      </Pressable>
    </View>
    <Pills label="Sort properties" value={sort} onChange={setSort} options={[
      { value: 'recent', label: 'Recently updated' }, { value: 'low', label: 'Price: low to high' }, { value: 'high', label: 'Price: high to low' },
    ]} />
    {showFilters && <FilterPanel key={JSON.stringify(advanced)} value={advanced} onApply={setAdvanced} onClose={() => setShowFilters(false)} properties={properties} />}
    <Text style={st.muted}><Text style={[st.subheading]}>{shown.length}</Text> {shown.length === 1 ? 'property' : 'properties'} · Private drafts stay in your workspace until you publish.</Text>
    {shown.map(property => <PropertyCard key={property.id} property={property} enquiries={enquiriesFor(records, property.id).length} onPress={() => onOpen(property)} />)}
    {!shown.length && <Empty title="No properties here yet" text="Try different filters or add a property to your inventory."
      action={writable ? <Button label="Add property" icon="add" onPress={onAdd} /> : undefined} />}
  </View>;
}
