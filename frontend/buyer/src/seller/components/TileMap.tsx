// A draggable, pinch-zoomable map made of image tiles, drawn in React Native like the Buyer app's NearbyMap.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type ViewInstance } from 'react-native';
import { memory } from '../lib/kept';
import { font } from '../lib/theme';

const MIN = 3, MAX = 19;
const agent = 'AgentMart/1.0 (property listing app)';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// Positions are kept on the world map as it is at zoom 0 (256 units across); a zoom step doubles the screen size of a unit.
export function worldPoint(lat: number, lon: number) {
  const sin = Math.sin((clamp(lat, -85, 85) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * 256, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * 256 };
}
export type MapPin = { id: string; lat: number; lon: number; live: boolean; label: string };
export type MapLook = { x: number; y: number; z: number };
type Props = {
  pins: MapPin[]; height: number; template: string; attribution: string; dark: boolean; remember: string;
  selected: string | null; onSelect: (id: string | null) => void; popup?: React.ReactNode; onTouch: (touching: boolean) => void;
  controls?: React.ReactNode;
};

// The view that shows every pin, chosen the same way as the web map (seller/app/property-map.tsx).
function fit(pins: MapPin[], width: number, height: number): MapLook {
  if (!pins.length) return { ...worldPoint(16.5, 80.6), z: 9 };
  const points = pins.map(pin => worldPoint(pin.lat, pin.lon));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const most = pins.length > 1 ? 15 : 13;
  const z = Math.floor(Math.min(Math.log2((width - 80) / (right - left || 1e-9)), Math.log2((height - 80) / (bottom - top || 1e-9)), most));
  return { x: (left + right) / 2, y: (top + bottom) / 2, z: clamp(z, MIN, most) };
}

export default function TileMap({ pins, height, template, attribution, dark, remember, selected, onSelect, popup, onTouch, controls }: Props) {
  const saved = memory<{ look: MapLook; pins: string }>(remember);
  const pinsKey = pins.map(p => `${p.id},${p.lat},${p.lon},${p.live}`).join('|');
  const [width, setWidth] = useState(0);
  const [state, setState] = useState(() => saved.get() || null);
  // The map is framed around the pins when they change, and otherwise stays where the seller left it.
  if (width > 0 && state?.pins !== pinsKey) setState({ look: fit(pins, width, height), pins: pinsKey });
  useEffect(() => { if (state) saved.set(state); });
  const look = state?.look;
  const change = (next: (look: MapLook) => MapLook) => setState(current => current && { ...current, look: next(current.look) });

  const box = useRef<ViewInstance>(null);
  const size = useRef({ width: 0, height, left: 0, top: 0 });
  const touches = useRef<{ x: number; y: number }[]>([]);
  const read = (event: GestureResponderEvent) => (event.nativeEvent.touches?.length ? Array.from(event.nativeEvent.touches) : [event.nativeEvent]).slice(0, 2).map(t => ({ x: t.pageX - size.current.left, y: t.pageY - size.current.top }));
  const middle = (points: { x: number; y: number }[]) => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });
  const spread = (points: { x: number; y: number }[]) => points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
  function drag(event: GestureResponderEvent) {
    const before = touches.current, now = read(event);
    touches.current = now;
    if (before.length !== now.length) return;
    const from = middle(before), to = middle(now), ratio = spread(before) > 0 ? spread(now) / spread(before) : 1;
    // The spot under the fingers stays under the fingers.
    change(({ x, y, z }) => {
      const next = clamp(z + Math.log2(ratio || 1), MIN, MAX);
      const spot = { x: x + (from.x - size.current.width / 2) / 2 ** z, y: y + (from.y - size.current.height / 2) / 2 ** z };
      return { x: spot.x - (to.x - size.current.width / 2) / 2 ** next, y: spot.y - (to.y - size.current.height / 2) / 2 ** next, z: next };
    });
  }
  const moved = (_: unknown, g: { dx: number; dy: number; numberActiveTouches: number }) => g.numberActiveTouches > 1 || Math.abs(g.dx) + Math.abs(g.dy) > 6;
  // PanResponder.create registers callbacks; it does not read these refs until a gesture occurs.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: moved,
    onMoveShouldSetPanResponderCapture: moved,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => { touches.current = read(event); },
    onPanResponderMove: drag,
  }));

  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.out(Easing.ease), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // A pop-up opens above its pin; the map moves so that it is fully in view.
  const [shownFor, setShownFor] = useState<string | null>(null);
  if (selected !== shownFor) {
    setShownFor(selected);
    const pin = pins.find(p => p.id === selected);
    if (pin && look) {
      const at = worldPoint(pin.lat, pin.lon), scale = 2 ** look.z;
      const sx = (at.x - look.x) * scale + width / 2, sy = (at.y - look.y) * scale + height / 2;
      const dx = sx - clamp(sx, 125, width - 125), dy = sy - clamp(sy, 240, height - 10);
      if (dx || dy) change(current => ({ ...current, x: current.x + dx / scale, y: current.y + dy / scale }));
    }
  }

  function tiles(level: number) {
    if (!look || !width) return null;
    const across = 2 ** level, unit = 256 / across, scale = 2 ** look.z, side = unit * scale;
    const left = look.x - width / 2 / scale, top = look.y - height / 2 / scale;
    const out: React.ReactNode[] = [];
    for (let ty = Math.max(0, Math.floor(top / unit)); ty <= Math.min(across - 1, Math.floor((top + height / scale) / unit)); ty++)
      for (let tx = Math.floor(left / unit); tx <= Math.floor((left + width / scale) / unit); tx++) {
        const url = template.replace('{z}', String(level)).replace('{x}', String(((tx % across) + across) % across)).replace('{y}', String(ty));
        out.push(<Image key={`${level}/${tx}/${ty}`} accessible={false} fadeDuration={0} resizeMode="stretch" source={Platform.OS === 'web' ? { uri: url } : { uri: url, headers: { 'User-Agent': agent } }}
          // A half-point overlap hides hairlines between tiles.
          style={{ position: 'absolute', left: (tx * unit - left) * scale, top: (ty * unit - top) * scale, width: side + 0.5, height: side + 0.5 }} />);
      }
    return out;
  }
  const level = look ? clamp(Math.round(look.z), 2, MAX) : 2;
  const point = (pin: MapPin) => {
    const at = worldPoint(pin.lat, pin.lon), scale = 2 ** (look?.z || 0);
    return { x: (at.x - (look?.x || 0)) * scale + width / 2, y: (at.y - (look?.y || 0)) * scale + height / 2 };
  };
  const chosen = pins.find(p => p.id === selected);
  const zoom = (step: number) => change(current => ({ ...current, z: clamp(Math.round(current.z) + step, MIN, MAX) }));
  const paper = dark ? 'rgba(37,29,45,0.95)' : 'rgba(255,255,255,0.94)';

  return <View ref={box} accessibilityLabel="Map of your properties" {...responder.panHandlers}
    onLayout={e => { size.current.width = e.nativeEvent.layout.width; setWidth(e.nativeEvent.layout.width); }}
    onTouchStart={() => { onTouch(true); box.current?.measureInWindow((left, top) => { size.current.left = left; size.current.top = top; }); }}
    onTouchEnd={() => onTouch(false)} onTouchCancel={() => onTouch(false)}
    style={[s.map, { height, backgroundColor: dark ? '#231E31' : '#F1EBFE' }, { touchAction: 'none' } as object]}>
    <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => onSelect(null)}>
      <View style={[StyleSheet.absoluteFill, s.untouched]}>{level > 4 && tiles(level - 3)}{tiles(level)}{dark && <View style={[StyleSheet.absoluteFill, s.dim]} />}</View>
    </Pressable>
    {look && pins.map(pin => {
      const at = point(pin);
      if (at.x < -20 || at.y < -5 || at.x > width + 20 || at.y > height + 45) return null;
      return <Pressable key={pin.id} accessibilityRole="button" accessibilityLabel={pin.label} onPress={() => onSelect(pin.id)} style={[s.marker, { left: at.x - 17, top: at.y - 40, zIndex: pin.id === selected ? 3 : 2 }]}>
        <View style={s.shadow} />
        {pin.live && <Animated.View style={[s.pulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.2] }) }] }]} />}
        <View style={[s.pin, { backgroundColor: pin.live ? '#6534DC' : '#B7A9D6', backgroundImage: pin.live ? 'linear-gradient(135deg, #6534DC, #D63ABD)' : 'linear-gradient(135deg, #B7A9D6, #D9CBE9)' }]}><View style={s.dot} /></View>
      </Pressable>;
    })}
    {look && chosen && popup && <View style={[s.popupHolder, { left: clamp(point(chosen).x - 116, 4, Math.max(4, width - 236)), bottom: height - point(chosen).y + 42 }]}>{popup}</View>}
    <View style={[s.zoom, { backgroundColor: paper }]}>{([['+', 'Zoom in', 1], ['−', 'Zoom out', -1]] as const).map(([sign, label, step], i) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => zoom(step)} style={[s.zoomButton, i === 0 && { borderBottomWidth: 1, borderColor: dark ? '#46364F' : '#EDE3F1' }]}><Text style={[s.zoomText, { color: dark ? '#B894F6' : '#6534DC' }]}>{sign}</Text></Pressable>)}</View>
    {controls}
    <Text style={[s.attribution, { backgroundColor: paper, color: dark ? '#BCACC8' : '#4C4560' }]}>{attribution}</Text>
  </View>;
}

const s = StyleSheet.create({
  map: { borderRadius: 21, overflow: 'hidden' },
  untouched: { pointerEvents: 'none' },
  dim: { backgroundColor: 'rgba(20,12,30,0.16)' },
  marker: { position: 'absolute', width: 34, height: 42 },
  shadow: { position: 'absolute', left: 10, bottom: 0, width: 14, height: 5, borderRadius: 7, backgroundColor: 'rgba(46,41,69,0.28)' },
  pulse: { position: 'absolute', left: 11, bottom: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: 'rgba(214,58,189,0.65)' },
  pin: { position: 'absolute', left: 4, top: 6, width: 26, height: 26, borderWidth: 3, borderColor: '#FFFFFF', borderRadius: 13, borderBottomLeftRadius: 0, transform: [{ rotate: '-45deg' }], alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 16px -6px rgba(70,50,110,0.55)' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  popupHolder: { position: 'absolute', width: 232, zIndex: 6 },
  zoom: { position: 'absolute', left: 14, top: 14, zIndex: 5, borderRadius: 16, overflow: 'hidden', boxShadow: '0 14px 30px -16px rgba(101,52,220,0.55)' },
  zoomButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  zoomText: { fontFamily: font, fontSize: 22, fontWeight: '700', lineHeight: 26 },
  attribution: { position: 'absolute', right: 0, bottom: 0, zIndex: 4, fontFamily: font, fontSize: 10, paddingVertical: 2, paddingHorizontal: 10, borderTopLeftRadius: 999 },
});
