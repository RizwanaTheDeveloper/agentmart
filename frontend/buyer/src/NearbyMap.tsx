import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import GoogleFrame from './GoogleFrame';
import { showDistance, showRadius } from './units';
import { categoryInfo, streetViewUrl, type Place } from './nearby';
import { googleMapsKey, googleTileTemplate, mapView, MAX_ZOOM, MIN_ZOOM, pinColor, TILE } from './nearby-map';
import { colors, styles as s, themed } from './theme';
import { t } from './i18n';

const HEIGHT = 280, MAX_PINS = 60, PIN = 28;
const agent = 'AgentMart/1.0 (property listing app)';
const open = (url: string) => { void Linking.openURL(url).catch(() => undefined); };
// Google Maps without a key: Google's free map embed is shown at the property's position and zoom, and the ring and landmark pins are laid over it
// with the same map maths. The embed cannot be dragged, so zooming uses the + and − buttons. With a Map Tiles key the app draws Google's tiles itself.
const googleEmbedUrl = (lat: number, lon: number, zoom: number) => `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${lat},${lon}!6i${zoom}!3m1!1sen`;

type Props = { latitude: number; longitude: number; radius: number; places: Place[]; selectedId: string | null; onSelect: (id: string | null) => void };

// Landmarks as pins on an OpenStreetMap background, centred on the property, with a ring for the chosen distance.
export default function NearbyMap({ latitude, longitude, radius, places, selectedId, onSelect }: Props) {
  const [width, setWidth] = useState(0), [tileFailed, setTileFailed] = useState(false);
  const [zoomBy, setZoomBy] = useState(0), [pan, setPan] = useState({ x: 0, y: 0 }), [google, setGoogle] = useState<string | undefined>();
  // With a Google Maps key the background is Google's map; if Google cannot be reached the default map is used.
  useEffect(() => { if (googleMapsKey) googleTileTemplate().then(setGoogle).catch(() => setGoogle(undefined)); }, []);
  const showGoogle = !googleMapsKey;
  const view = useMemo(() => (width > 0 ? mapView({ latitude, longitude, radius, width, height: HEIGHT, zoomBy, panX: pan.x, panY: pan.y, template: google }) : null), [latitude, longitude, radius, width, zoomBy, pan, google]);
  // Zooming keeps the middle of the map fixed, so the drag offset grows or shrinks with the zoom.
  const zoomTo = useCallback((delta: number) => {
    if (!view) return;
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom + delta)), scale = 2 ** (zoom - view.zoom);
    if (zoom === view.zoom) return;
    setZoomBy(value => value + (zoom - view.zoom)); setPan(value => ({ x: value.x * scale, y: value.y * scale }));
  }, [view]);
  const zoomRef = useRef(zoomTo);
  const start = useRef({ x: 0, y: 0 }), current = useRef(pan), locked = useRef(showGoogle);
  useEffect(() => { zoomRef.current = zoomTo; current.current = pan; locked.current = showGoogle; }, [zoomTo, pan, showGoogle]);
  // PanResponder.create registers callbacks; it does not read these refs until a gesture occurs.
  // eslint-disable-next-line react-hooks/refs
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, g) => !locked.current && Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = current.current; },
    onPanResponderMove: (_event, g) => setPan({ x: start.current.x - g.dx, y: start.current.y - g.dy }),
  }));
  // Web: the wheel and trackpad pinch zoom only this map. A non-passive listener is needed to stop the browser zooming or scrolling the whole page.
  const box = useRef<unknown>(null), lastWheel = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = box.current as unknown as HTMLElement | null;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = Date.now();
      if (now - lastWheel.current < 200) return;
      lastWheel.current = now; zoomRef.current(event.deltaY < 0 ? 1 : -1);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, []);
  const home = view ? view.point(latitude, longitude) : { x: 0, y: 0 };
  const zoomButton = (label: string, icon: 'add' | 'remove', delta: number, disabled: boolean, top: number) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={() => zoomTo(delta)} style={[st.zoom, { top }, disabled && { opacity: 0.4 }]}><Ionicons name={icon} size={22} color={colors.ink} /></Pressable>;
  const selected = places.find(place => place.id === selectedId) || null;
  const pins = places.slice(0, MAX_PINS);
  if (selected && !pins.includes(selected)) pins.push(selected);

  return <View style={st.wrap}>
    <View accessibilityLabel={t('Map of nearby landmarks')} ref={box as never} style={[st.map, { touchAction: 'none' } as object]} {...drag.panHandlers} onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}>
      {view && <>
        {showGoogle && <GoogleFrame url={googleEmbedUrl(latitude, longitude, view.zoom)} />}
        {!showGoogle && view.tiles.map(tile => <Image key={tile.key} accessible={false} resizeMode="stretch" onError={() => setTileFailed(true)}
          source={Platform.OS === 'web' ? { uri: tile.url } : { uri: tile.url, headers: { 'User-Agent': agent } }}
          style={{ position: 'absolute', left: tile.left, top: tile.top, width: TILE, height: TILE }} />)}
        <View pointerEvents="none" style={[st.ring, { width: view.ringRadiusPx * 2, height: view.ringRadiusPx * 2, borderRadius: view.ringRadiusPx, left: home.x - view.ringRadiusPx, top: home.y - view.ringRadiusPx }]} />
        {pins.filter(place => place.id !== selectedId).map(place => <Pin key={place.id} place={place} view={view} width={width} selected={false} onSelect={onSelect} />)}
        <View accessibilityLabel={t('This property')} style={[st.home, { left: home.x - 17, top: home.y - 17 }]}><Ionicons name="home" size={18} color="white" /></View>
        {selected && <Pin place={selected} view={view} width={width} selected onSelect={onSelect} />}
        {zoomButton(t('Zoom in'), 'add', 1, view.zoom >= MAX_ZOOM, 10)}
        {zoomButton(t('Zoom out'), 'remove', -1, view.zoom <= MIN_ZOOM, 56)}
        {(zoomBy !== 0 || pan.x !== 0 || pan.y !== 0) && <Pressable accessibilityRole="button" accessibilityLabel={t('Reset map')} onPress={() => { setZoomBy(0); setPan({ x: 0, y: 0 }); }} style={[st.zoom, { top: 102 }]}><Ionicons name="locate" size={20} color={colors.ink} /></Pressable>}
      </>}
    </View>
    {tileFailed && <Text style={s.location}>{t('The map background could not load. Pins are still placed by distance from the property.')}</Text>}
    {selected
      ? <View style={st.callout}>
        <View style={[st.dot, { backgroundColor: pinColor(selected.category) }]}><Ionicons name={categoryInfo(selected.category).icon as 'school-outline'} size={18} color="white" /></View>
        <View style={{ flex: 1 }}><Text style={st.title}>{selected.name}</Text><Text style={s.location}>{t(categoryInfo(selected.category).label)} · {t('{distance} away', { distance: showDistance(selected.distanceM) })}</Text></View>
        <Pressable accessibilityRole="link" accessibilityLabel={`${selected.name} · Google Maps`} onPress={() => open(streetViewUrl(selected))} style={s.chip}><Text style={s.chipText}>Google Maps</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close details')} onPress={() => onSelect(null)} style={st.close}><Ionicons name="close" size={18} color={colors.muted} /></Pressable>
      </View>
      : <Text style={s.location}>{t(showGoogle ? 'Tap a pin for details. Use + and − to look closer.' : 'Tap a pin for details. Use + and − or drag the map to look closer.')} {t('The ring marks {distance} from the property.', { distance: showRadius(radius) })}{places.length > MAX_PINS ? ` ${t('The nearest {count} places are pinned.', { count: MAX_PINS })}` : ''}</Text>}
    <Pressable accessibilityRole="link" onPress={() => open('https://www.openstreetmap.org/copyright')}><Text style={st.credit}>{showGoogle || google ? 'Map data © Google' : 'Map © Esri and contributors'} · Places © OpenStreetMap contributors</Text></Pressable>
  </View>;
}

function Pin({ place, view, width, selected, onSelect }: { place: Place; view: NonNullable<ReturnType<typeof mapView>>; width: number; selected: boolean; onSelect: (id: string | null) => void }) {
  const { x, y } = view.point(place.lat, place.lon);
  if (x < -PIN || y < -PIN || x > width + PIN || y > HEIGHT + PIN) return null;
  const size = selected ? PIN + 8 : PIN;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${place.name}, ${showDistance(place.distanceM)}`} accessibilityState={{ selected }} hitSlop={6}
    onPress={() => onSelect(selected ? null : place.id)}
    style={[st.pin, { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: pinColor(place.category), zIndex: selected ? 5 : 2 }, selected && st.pinOn]}>
    <Ionicons name={categoryInfo(place.category).icon as 'school-outline'} size={selected ? 20 : 15} color="white" />
  </Pressable>;
}

const st = themed(() => StyleSheet.create({
  wrap: { gap: 8 },
  map: { height: HEIGHT, borderRadius: 12, overflow: 'hidden', backgroundColor: '#e3e9f0', borderWidth: 1, borderColor: colors.line },
  ring: { position: 'absolute', borderWidth: 2, borderColor: colors.green, backgroundColor: 'rgba(30,90,168,0.08)' },
  zoom: { position: 'absolute', right: 10, width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  home: { position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: colors.deep, borderWidth: 3, borderColor: 'white', alignItems: 'center', justifyContent: 'center', zIndex: 4 },
  pin: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'white' },
  pinOn: { borderColor: colors.deep, borderWidth: 3 },
  callout: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.soft, borderRadius: 12, padding: 10 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  credit: { color: colors.muted, fontSize: 11 },
}));
