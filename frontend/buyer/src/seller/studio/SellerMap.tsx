// The native map for Seller Studio: street tiles drawn by the phone, with a pin for each property. It reuses the buyer's map maths
// (nearby-map.ts: mapView, the same tiles and zoom limits as NearbyMap), so no WebView is involved.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, themed } from '../../theme';
import { mapView, TILE, MAX_ZOOM, MIN_ZOOM } from '../../nearby-map';
import { ESRI_IMAGERY_TILE_TEMPLATE } from '../../../../shared/seller/constants';

export type MapPin = { id: string; lat: number; lon: number; title: string; published: boolean };

const HEIGHT = 300;
const agent = 'AgentMart/1.0 (property listing app)';
const EARTH_RADIUS_M = 6371000;

// Distance in metres between two points (haversine), used to size the view around every pin.
function metresBetween(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180, dLat = (bLat - aLat) * rad, dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// The centre of all pins, and a radius that reaches the farthest one (with a margin), so the map opens showing every pin.
export function frameOf(pins: MapPin[]) {
  if (!pins.length) return { latitude: 16.5, longitude: 80.6, radius: 4000 };
  const lats = pins.map(pin => pin.lat), lons = pins.map(pin => pin.lon);
  const latitude = (Math.min(...lats) + Math.max(...lats)) / 2, longitude = (Math.min(...lons) + Math.max(...lons)) / 2;
  const farthest = Math.max(...pins.map(pin => metresBetween(latitude, longitude, pin.lat, pin.lon)));
  return { latitude, longitude, radius: Math.max(150, farthest * 1.25) };
}

export default function SellerMap({ pins, selectedId, onSelect, height = HEIGHT, satellite = false }: { pins: MapPin[]; selectedId?: string | null; onSelect?: (id: string) => void; height?: number; satellite?: boolean }) {
  const [width, setWidth] = useState(0), [zoomBy, setZoomBy] = useState(0);
  const frame = useMemo(() => frameOf(pins), [pins]);
  // Street tiles by default; the satellite view uses the same imagery as the web map.
  const view = useMemo(() => (width > 0 ? mapView({ ...frame, width, height, zoomBy, template: satellite ? ESRI_IMAGERY_TILE_TEMPLATE : undefined }) : null), [frame, width, height, zoomBy, satellite]);
  const zoom = (delta: number) => setZoomBy(value => Math.max(-6, Math.min(6, value + delta)));
  return <View style={[styles.wrap, { height }]} accessibilityRole="image" accessibilityLabel="Map of your properties"
    onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}>
    {view && <>
      {view.tiles.map(tile => <Image key={tile.key} accessible={false} resizeMode="stretch"
        source={Platform.OS === 'web' ? { uri: tile.url } : { uri: tile.url, headers: { 'User-Agent': agent } }}
        style={{ position: 'absolute', left: tile.left, top: tile.top, width: TILE, height: TILE }} />)}
      {pins.map(pin => {
        const point = view.point(pin.lat, pin.lon);
        if (point.x < -20 || point.y < -20 || point.x > width + 20 || point.y > height + 20) return null;
        const selected = pin.id === selectedId, size = selected ? 36 : 28;
        return <Pressable key={pin.id} accessibilityRole="button" accessibilityLabel={`${pin.title}, ${pin.published ? 'published' : 'private draft'}`}
          accessibilityState={{ selected }} onPress={() => onSelect?.(pin.id)} hitSlop={6}
          style={[styles.pin, { left: point.x - size / 2, top: point.y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: pin.published ? colors.green : colors.muted, zIndex: selected ? 5 : 2 }]}>
          <Ionicons name={pin.published ? 'home' : 'home-outline'} size={selected ? 18 : 14} color="#FFFFFF" />
        </Pressable>;
      })}
      <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" onPress={() => zoom(1)} disabled={view.zoom >= MAX_ZOOM} style={[styles.zoom, { top: 10 }]}>
        <Ionicons name="add" size={22} color={colors.ink} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" onPress={() => zoom(-1)} disabled={view.zoom <= MIN_ZOOM} style={[styles.zoom, { top: 56 }]}>
        <Ionicons name="remove" size={22} color={colors.ink} />
      </Pressable>
    </>}
    <Text style={styles.credit}>{satellite ? 'Imagery © Esri, Maxar, Earthstar Geographics' : 'Map © Esri and contributors'}</Text>
  </View>;
}

const styles = themed(() => StyleSheet.create({
  wrap: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#e3e9f0', borderWidth: 1, borderColor: colors.line },
  pin: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.onPrimary },
  zoom: { position: 'absolute', right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  credit: { position: 'absolute', left: 8, bottom: 4, color: '#37424e', fontSize: 10 },
}));
