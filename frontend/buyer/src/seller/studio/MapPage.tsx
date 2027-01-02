// Map: every located property as a pin (published in green, private drafts in grey). Tap a pin to see it, then open the details.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { money } from '../../components';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { Button, Empty, Pills, Section } from './common';
import SellerMap, { type MapPin } from './SellerMap';
import { canWrite, located, matchesStatus, recordsOf, type Item, type StatusFilter } from './model';
import { st } from './styles';

const filters: StatusFilter[] = ['All properties', 'Published', 'Private drafts'];

export default function MapPage({ workspace, onOpen, onEdit }: { workspace: SellerWorkspace; onOpen: (property: Item) => void; onEdit: (property: Item) => void }) {
  const [filter, setFilter] = useState<StatusFilter>('All properties');
  const [selected, setSelected] = useState<string | null>(null);
  const [satellite, setSatellite] = useState(false);
  const properties = useMemo(() => recordsOf(workspace.records, 'property'), [workspace.records]);
  const shown = properties.filter(property => matchesStatus(property, filter));
  const pins: MapPin[] = shown.filter(located).map(property => ({ id: property.id, lat: Number(property.lat), lon: Number(property.lon), title: property.title, published: !!property.published }));
  const missing = shown.filter(property => !located(property));
  const choice = shown.find(property => property.id === selected && located(property));
  const writable = canWrite(workspace.user.role);

  return <View style={{ gap: 12 }}>
    <Text style={st.heading}>Map</Text>
    <Pills label="Filter map by listing status" value={filter} onChange={setFilter} options={filters.map(value => ({
      value, label: value, count: properties.filter(property => matchesStatus(property, value)).length,
    }))} />
    {properties.length
      ? <>
        <Pills label="Map view" value={satellite ? 'Satellite' : 'Street'} onChange={value => setSatellite(value === 'Satellite')}
          options={[{ value: 'Street', label: 'Street' }, { value: 'Satellite', label: 'Satellite' }]} />
        <SellerMap pins={pins} selectedId={selected} onSelect={setSelected} satellite={satellite} />
        <View style={[st.row, { gap: 16 }]}>
          <View style={st.row}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.green }} /><Text style={st.caption}>Published</Text></View>
          <View style={st.row}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.muted }} /><Text style={st.caption}>Private draft</Text></View>
        </View>
        {choice && <Pressable accessibilityRole="button" onPress={() => onOpen(choice)} style={st.panel}>
          <Text style={st.subheading}>{choice.title}</Text>
          <Text style={st.muted}>{choice.type} · {choice.village}, {choice.city} · {money(Number(choice.price) || 0)}</Text>
          <Text style={st.caption}>Tap to open the details</Text>
        </Pressable>}
      </>
      : <Empty title="No properties yet" text="Add a property with a location to see it on the map." />}
    {missing.length > 0 && <Section title="No location yet">
      {missing.map(property => <View key={property.id} style={[st.between, { alignItems: 'center' }]}>
        <View style={st.grow}>
          <Text style={st.body}>{property.title}</Text>
          <Text style={st.caption}>{property.type} · {property.village || property.city || 'No address'} · {money(Number(property.price) || 0)}</Text>
        </View>
        {writable && <Button label="Add location" variant="ghost" onPress={() => onEdit(property)} />}
      </View>)}
    </Section>}
  </View>;
}
