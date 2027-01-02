// Seller Studio's Map page in React Native (seller/app/property-map.tsx). The status filter and Street/Satellite
// choice and the buttons are handled by whoever draws it: the web page underneath, or the web-free route.
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { ESRI_IMAGERY_TILE_TEMPLATE, GOOGLE_MAPS_SEARCH_URL } from '../../../../shared/seller-lib/constants';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import { ARCGIS_STREET_TILE_TEMPLATE } from '../../constants';
import PageHeading from '../components/PageHeading';
import TileMap from '../components/TileMap';
import { clickNth } from '../lib/chat-scripts';
import { scrollMemory } from '../lib/kept';
import type { MapState } from '../lib/slot';
import { font, palettes } from '../lib/theme';

// 'view' is given the property and its place among the pins; 'add' the place among those with no location.
export type MapActions = { filter: (index: number) => void; layer: (index: number) => void; view: (id: string, pin: number) => void; add: (index: number) => void };
type Props = { data: WorkspaceData; map: MapState; theme: 'light' | 'dark'; actions: MapActions };

const statuses = ['All properties', 'Published', 'Private drafts'];
// Opens the web map's pop-up for the same pin and presses "View details" in it.
const openDetails = (pin: number) => `(()=>{${clickNth('.property-map .leaflet-marker-icon', pin)};setTimeout(()=>[...document.querySelectorAll('.property-map .leaflet-popup [data-open]')].pop()?.click(),250)})()`;
const webMapActions = (run: (script: string) => void): MapActions => ({
  filter: index => run(clickNth('.map-status-selector .segmented-selector-option', index)),
  layer: index => run(clickNth('.map-layers button', index)),
  view: (_, pin) => run(openDetails(pin)),
  add: index => run(clickNth('.map-missing .text-btn', index)),
});
const located = (p: any) => p.lat !== '' && p.lon !== '' && p.lat != null && p.lon != null && Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lon)) <= 180;
const price = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0);

// The map over the web page: its buttons press the web page's own.
export function WebMapScreen({ run, ...props }: Omit<Props, 'actions'> & { run: (script: string) => void }) {
  return <MapScreen {...props} actions={webMapActions(run)} />;
}

export default function MapScreen({ data, map, theme, actions }: Props) {
  const c = palettes[theme], dark = theme === 'dark';
  const window = useWindowDimensions();
  const scroll = scrollMemory(`${data.user.userId}:map`);
  const [selected, setSelected] = useState<string | null>(null);
  const [touching, setTouching] = useState(false);

  const properties: any[] = (data.records || []).filter(r => r.kind === 'property');
  const shown = properties.filter(p => map.filter === 0 || (map.filter === 1 ? p.published : !p.published));
  const placed = shown.filter(located), missing = shown.filter(p => !located(p));
  const counts = [properties.length, properties.filter(p => p.published).length, properties.filter(p => !p.published).length];
  const chosen = placed.find(p => p.id === selected);
  const soft = dark ? '#3B2E42' : '#F4F1FB';
  const where = chosen ? [chosen.type, chosen.village || chosen.city].filter(Boolean).join(' · ') : '';

  const popup = chosen && <View style={[s.popup, { backgroundColor: dark ? '#251D2D' : '#FFFFFF' }]}>
    <View style={[s.stripe, { backgroundImage: c.fill, backgroundColor: c.violet }]} />
    <View style={s.popupBody}>
      <Text style={[s.tag, chosen.published ? { color: dark ? '#7CCDB2' : '#187D68', backgroundColor: dark ? '#20392F' : '#E3F6EE' } : { color: dark ? '#BCACC8' : '#716B82', backgroundColor: dark ? '#46364F' : '#F1EEF7' }]}>{chosen.published ? 'PUBLISHED' : 'PRIVATE DRAFT'}</Text>
      <Text style={[s.popupTitle, { color: c.ink }]}>{chosen.title}</Text>
      {!!where && <Text style={[s.popupSmall, { color: c.muted }]}>{where}</Text>}
      {!!chosen.price && <Text style={[s.popupPrice, { color: dark ? '#CDB5FA' : '#6534DC', backgroundColor: dark ? '#3B2B58' : '#F6E3FA' }]}>{price(chosen.price)}</Text>}
      <View style={s.popupActions}>
        <Pressable accessibilityRole="button" onPress={() => actions.view(chosen.id, placed.indexOf(chosen))} style={[s.popupButton, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Text style={[s.popupButtonText, { color: '#FFFFFF' }]}>View details</Text></Pressable>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`${GOOGLE_MAPS_SEARCH_URL}${Number(chosen.lat)},${Number(chosen.lon)}`)} style={[s.popupButton, { backgroundColor: dark ? '#3A2853' : '#F1EBFE' }]}><Text style={[s.popupButtonText, { color: dark ? '#C9B5FF' : '#6534DC' }]}>Google Maps</Text></Pressable>
      </View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Close popup" hitSlop={8} onPress={() => setSelected(null)} style={[s.close, { backgroundColor: dark ? '#3A2853' : '#F1EBFE' }]}><Feather name="x" size={14} color={c.violet} /></Pressable>
  </View>;

  const layers = <View style={[s.layers, { backgroundColor: dark ? '#251D2D' : '#FFFFFF' }]}>{['Street', 'Satellite'].map((label, i) => {
    const on = map.satellite === (i === 1);
    return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => actions.layer(i)} style={[s.layer, on && { backgroundImage: c.fill, backgroundColor: c.violet }]}><Text style={[s.layerText, { color: on ? '#FFFFFF' : dark ? '#BCACC8' : '#716B82' }]}>{label}</Text></Pressable>;
  })}</View>;

  return <ScrollView scrollEnabled={!touching} contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100}
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.pageContent}>
    <View style={s.heading}><PageHeading title={map.title} theme={theme} /></View>
    <View style={s.statuses}>{statuses.map((label, i) => {
      const on = map.filter === i;
      return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setSelected(null); actions.filter(i); }}
        style={[s.status, on ? { backgroundImage: c.fill, backgroundColor: c.violet, borderColor: 'transparent' } : { backgroundColor: c.card, borderColor: c.line }]}>
        <Text style={[s.statusText, { color: on ? '#FFFFFF' : dark ? '#D7C1F2' : '#6534DC' }]}>{label}</Text>
        <Text style={[s.statusCount, on ? { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.25)' } : { color: dark ? '#C9B5FF' : '#6534DC', backgroundColor: dark ? '#35244C' : '#F1EBFE' }]}>{counts[i]}</Text>
      </Pressable>;
    })}</View>

    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <TileMap height={Math.max(320, Math.min(window.height * 0.62, 560))} dark={dark} remember={`${data.user.userId}:map:${map.filter}`}
        template={map.satellite ? ESRI_IMAGERY_TILE_TEMPLATE : ARCGIS_STREET_TILE_TEMPLATE}
        attribution={map.satellite ? 'Imagery © Esri, Maxar, Earthstar Geographics' : 'Map © Esri and contributors'}
        pins={placed.map(p => ({ id: p.id, lat: Number(p.lat), lon: Number(p.lon), live: !!p.published, label: p.title }))}
        selected={chosen ? selected : null} onSelect={setSelected} popup={popup} onTouch={setTouching} controls={layers} />
      <View style={s.legend}>{[['Published', 'linear-gradient(135deg, #6534DC, #D63ABD)', '#6534DC'], ['Private draft', 'linear-gradient(135deg, #B7A9D6, #D9CBE9)', '#B7A9D6']].map(([label, fill, colour]) => <View key={label} style={[s.legendItem, { backgroundColor: soft }]}><View style={[s.legendDot, { backgroundImage: fill, backgroundColor: colour }]} /><Text style={[s.legendText, { color: c.ink }]}>{label}</Text></View>)}</View>
    </View>

    {!properties.length && <View style={s.empty}>
      <View style={[s.emptyIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Ionicons name="business-outline" size={28} color="#FFFFFF" /></View>
      <Text style={[s.emptyTitle, { color: c.ink }]}>No properties yet</Text>
      <Text style={[s.emptyText, { color: c.muted }]}>Add a property with a location to see it on the map.</Text>
    </View>}

    {missing.length > 0 && <View style={[s.panel, s.missing, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={s.sectionTitle}><View style={[s.mark, { backgroundImage: c.fill, backgroundColor: c.violet }]} /><Text style={[s.h2, { color: c.ink }]}>No location yet</Text></View>
      {missing.map((p, i) => <View key={p.id} style={[s.row, { backgroundColor: dark ? '#2F2432' : '#FFFFFF', borderColor: dark ? '#46364F' : '#EDE3F1' }]}>
        <View style={[s.rowIcon, { backgroundColor: dark ? '#48283E' : '#FDEAF6' }]}><View style={[s.rowDot, { backgroundColor: dark ? '#E58AD6' : '#D63ABD' }]} /></View>
        <View style={s.rowCopy}><Text style={[s.rowTitle, { color: c.ink }]}>{p.title}</Text><Text style={[s.rowSmall, { color: c.muted }]}>{p.type} · {p.village || p.city || 'No address'} · {price(p.price)}</Text></View>
        <Text style={[s.badge, { color: c.muted, backgroundColor: soft }]}>{p.published ? 'Published' : 'Draft'}</Text>
        {map.canEdit && <Pressable accessibilityRole="button" onPress={() => actions.add(i)} style={[s.add, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Text style={s.addText}>Add location</Text></Pressable>}
      </View>)}
    </View>}
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 100 },
  heading: { marginBottom: -12 },
  statuses: { flexDirection: 'row', gap: 6, marginBottom: 8, paddingVertical: 2 },
  status: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 32, paddingVertical: 5, paddingHorizontal: 4, borderWidth: 1, borderRadius: 999 },
  statusText: { flexShrink: 1, textAlign: 'center', fontFamily: font, fontSize: 11.84, fontWeight: '600', lineHeight: 14 },
  statusCount: { fontFamily: font, fontSize: 10.9, fontWeight: '700', minWidth: 18, textAlign: 'center', paddingHorizontal: 6, borderRadius: 10, overflow: 'hidden' },
  panel: { borderWidth: 1, borderRadius: 26, padding: 6, marginBottom: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 10, paddingHorizontal: 8, paddingBottom: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 999 },
  legendDot: { width: 11, height: 11, borderRadius: 6 },
  legendText: { fontFamily: font, fontSize: 12, fontWeight: '600' },
  layers: { position: 'absolute', top: 12, right: 12, zIndex: 5, flexDirection: 'row', padding: 3, borderRadius: 12, boxShadow: '0 6px 18px rgba(46,41,69,0.2)' },
  layer: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9 },
  layerText: { fontFamily: font, fontSize: 13.6, fontWeight: '700' },
  popup: { borderRadius: 20, overflow: 'hidden', boxShadow: '0 18px 40px -12px rgba(101,52,220,0.6)' },
  stripe: { height: 5 },
  popupBody: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 14, gap: 4, alignItems: 'flex-start' },
  tag: { fontFamily: font, fontSize: 10.6, fontWeight: '800', letterSpacing: 0.5, paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, overflow: 'hidden' },
  popupTitle: { fontFamily: font, fontSize: 15.2, fontWeight: '700', paddingRight: 22 },
  popupSmall: { fontFamily: font, fontSize: 12.5 },
  popupPrice: { fontFamily: font, fontSize: 13.1, fontWeight: '700', marginTop: 2, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  popupActions: { flexDirection: 'row', gap: 6, marginTop: 8, alignSelf: 'stretch' },
  popupButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 999 },
  popupButtonText: { fontFamily: font, fontSize: 12.2, fontWeight: '700' },
  close: { position: 'absolute', top: 10, right: 8, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  missing: { padding: 14, marginBottom: 24 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  mark: { width: 6, height: 18, borderRadius: 6 },
  h2: { fontFamily: font, fontSize: 16.8, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: 12, borderWidth: 1, borderRadius: 18, marginVertical: 6 },
  rowIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowDot: { width: 10, height: 10, borderRadius: 5 },
  rowCopy: { flex: 1, minWidth: 120 },
  rowTitle: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  rowSmall: { fontFamily: font, fontSize: 12, marginTop: 4 },
  badge: { fontFamily: font, fontSize: 11, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden' },
  add: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999 },
  addText: { fontFamily: font, color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: font, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyText: { fontFamily: font, fontSize: 13, lineHeight: 20.8, textAlign: 'center' },
});
