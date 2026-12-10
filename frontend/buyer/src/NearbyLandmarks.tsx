import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { AppText as Text } from './AppText';
import type { BuyerListing } from './data/listings';
import { showDistance, showRadius } from './units';
import { categoryInfo, landmarksAround, streetViewUrl, plotBoundary, radii, type LandmarkServer, type Place, type Radius } from './nearby';
import NearbyMap from './NearbyMap';
import { pinColor } from './nearby-map';
import { sellerAddress } from './seller/config';
import { colors, styles as s, themed } from './theme';
import { t } from './i18n';

// Property boundary drawn from the official plot outline (when the listing has a CRDA plot code).
function Boundary({ code }: { code: string }) {
  const [rings, setRings] = useState<[number, number][][] | null | undefined>(undefined), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    plotBoundary(code).then(value => { if (live) setRings(value); }).catch(() => { if (live) { setFailed(true); setRings(null); } });
    return () => { live = false; };
  }, [code]);
  if (rings === undefined) return <Text style={s.location}>{t('Looking up the plot boundary…')}</Text>;
  if (!rings) return <Text style={s.location}>{failed ? t('Could not reach APCRDA to load the boundary of plot {code}. Try again later.', { code }) : t('No official APCRDA outline was found for plot code {code}. Check the code with the seller.', { code })}</Text>;
  const all = rings.flat(), lons = all.map(p => p[0]), lats = all.map(p => p[1]);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons), minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const scale = 1000 / Math.max(maxLon - minLon || 1e-9, (maxLat - minLat || 1e-9));
  const width = (maxLon - minLon) * scale, height = (maxLat - minLat) * scale, pad = 40;
  const points = (ring: [number, number][]) => ring.map(([lon, lat]) => `${pad + (lon - minLon) * scale},${pad + (maxLat - lat) * scale}`).join(' ');
  return <View style={st.boundary}>
    <Svg width="100%" height={190} viewBox={`0 0 ${width + pad * 2} ${height + pad * 2}`} accessibilityLabel={t('Boundary of plot {code}', { code })}>
      {rings.map((ring, index) => <Polygon key={index} points={points(ring)} fill="#07598526" stroke={colors.green} strokeWidth={6} strokeLinejoin="round" />)}
    </Svg>
    <Text style={s.location}>Official APCRDA outline of plot {code}. Verify exact boundaries with a licensed survey.</Text>
  </View>;
}

// The server that lists the properties also keeps the saved landmarks for each of them.
function landmarkServer(propertyId: string): LandmarkServer | undefined {
  try { const base = process.env.EXPO_PUBLIC_API_URL || sellerAddress().url; return base ? { base, propertyId } : undefined; } catch { return undefined; }
}

export default function NearbyLandmarks({ property: p }: { property: BuyerListing }) {
  const [radius, setRadius] = useState<Radius>(1000), [attempt, setAttempt] = useState(0);
  const located = p.latitude !== undefined && p.longitude !== undefined;
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return <View style={st.box}>
    <Text accessibilityRole="header" style={s.heading}>{t('Boundary and nearby landmarks')}</Text>
    {p.plotCode ? <Boundary key={p.plotCode} code={p.plotCode} /> : null}
    {!located ? <Text style={s.subtitle}>{t('This listing has no confirmed location, so nearby landmarks cannot be shown.')}</Text> : <>
      <Text style={s.filterLabel}>{t('Show landmarks within')}</Text>
      <View style={st.segment}>{radii.map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: radius === value }} onPress={() => setRadius(value)} style={[st.segItem, radius === value && st.segActive]}><Text style={[st.segText, radius === value && st.segTextActive]}>{showRadius(value)}</Text></Pressable>)}</View>
      <NearbyResults key={`${p.id}:${p.latitude}:${p.longitude}:${radius}:${attempt}`} propertyId={p.id} latitude={p.latitude!} longitude={p.longitude!} radius={radius} retry={retry} />
    </>}
  </View>;
}

// A different location, radius or retry creates a fresh search with initial loading state.
function NearbyResults({ propertyId, latitude, longitude, radius, retry }: { propertyId: string; latitude: number; longitude: number; radius: Radius; retry: () => void }) {
  const [places, setPlaces] = useState<Place[] | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All'), [selected, setSelected] = useState<string | null>(null), [slow, setSlow] = useState(false);
  useEffect(() => {
    const controller = new AbortController(), hint = setTimeout(() => setSlow(true), 6000);
    landmarksAround(latitude, longitude, radius, controller.signal, landmarkServer(propertyId))
      .then(result => { if (!controller.signal.aborted) setPlaces(result); })
      .catch(error => { if (!controller.signal.aborted) setError((error as Error).message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); clearTimeout(hint); };
  }, [propertyId, latitude, longitude, radius]);

  const groups = new Map<string, number>();
  for (const place of places || []) { const label = categoryInfo(place.category).label; groups.set(label, (groups.get(label) || 0) + 1); }
  const shown = (places || []).filter(place => category === 'All' || categoryInfo(place.category).label === category);

  return <>
      {loading && <View style={st.center}><ActivityIndicator color={colors.green} /><Text style={[s.location, { flex: 1 }]}>{t('Finding landmarks within {distance}…', { distance: showRadius(radius) })}{slow ? ` ${t('Still searching: the free map servers are slow right now, so this can take up to 30 seconds.')}` : ''}</Text></View>}
      {!!error && <View style={st.error}><Text accessibilityRole="alert" style={st.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={retry} style={[s.chip, { alignSelf: 'flex-start' }]}><Text style={s.chipText}>{t('Try again')}</Text></Pressable></View>}
      {places && !loading && <>
        <Text style={s.subtitle}>{places.length ? t(places.length === 1 ? '{count} landmark within {distance}' : '{count} landmarks within {distance}', { count: places.length, distance: showRadius(radius) }) : t('No mapped landmarks found within {distance}. Try a larger distance.', { distance: showRadius(radius) })}</Text>
        {places.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.catRow}>{['All', ...groups.keys()].map(label => { const on = category === label; return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setCategory(label)} style={[st.cat, on && st.catActive]}><Text style={[st.catText, on && st.catTextActive]}>{t(label)}</Text><View style={[st.count, on && st.countActive]}><Text style={[st.countText, on && st.countTextActive]}>{label === 'All' ? places.length : groups.get(label)}</Text></View></Pressable>; })}</ScrollView>}
        {shown.length > 0 && <NearbyMap latitude={latitude} longitude={longitude} radius={radius} places={shown} selectedId={selected} onSelect={setSelected} />}
        {shown.length > 0 && <ScrollView nestedScrollEnabled showsVerticalScrollIndicator accessibilityLabel={t('Nearby landmarks list')} style={st.list}>{shown.slice(0, 150).map(place => <Pressable key={place.id} accessibilityRole="link" accessibilityLabel={`${place.name}, ${showDistance(place.distanceM)}`} onPress={() => { void Linking.openURL(streetViewUrl(place)); }} style={st.place}>
          <View style={[st.icon, { backgroundColor: pinColor(place.category) }]}><Ionicons name={categoryInfo(place.category).icon as 'school-outline'} size={19} color="white" /></View>
          <View style={{ flex: 1 }}><Text style={st.name}>{place.name}</Text><Text style={s.location}>{t(categoryInfo(place.category).label)}</Text></View>
          <Text style={st.distance}>{showDistance(place.distanceM)}</Text>
        </Pressable>)}</ScrollView>}
        {shown.length > 150 && <Text style={s.location}>{t('Showing the nearest 150. Choose a category to narrow the list.')}</Text>}
        {places.length > 0 && <Text style={s.location}>{t('Landmarks come from OpenStreetMap community data. Completeness and opening status are not verified.')}</Text>}
      </>}
  </>;
}

const st = themed(() => StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.soft, borderRadius: 12, padding: 4 },
  segItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segActive: { backgroundColor: colors.green, boxShadow: '0 2px 6px rgba(11,31,92,0.25)' },
  segText: { fontSize: 14, fontWeight: '600', color: colors.green },
  segTextActive: { color: 'white' },
  catRow: { gap: 8, paddingRight: 8 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingLeft: 14, paddingRight: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  catActive: { backgroundColor: colors.green, borderColor: colors.green },
  catText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  catTextActive: { color: 'white' },
  count: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  countActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  countText: { fontSize: 12, fontWeight: '700', color: colors.green },
  countTextActive: { color: 'white' },
  box: { gap: 14, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 1px 2px rgba(11,31,92,0.05), 0 8px 24px rgba(11,31,92,0.07)' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  center: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  error: { gap: 10, backgroundColor: '#fdf0f0', borderRadius: 10, padding: 12 },
  errorText: { color: '#9b2c2c', fontSize: 14, lineHeight: 20 },
  list: { maxHeight: 4 * 64, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.surface, overflow: 'hidden' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#EEF1F8' },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  distance: { color: colors.green, fontSize: 13, fontWeight: '700', backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' },
  boundary: { gap: 6, backgroundColor: colors.soft, borderRadius: 12, padding: 12 },
}));
