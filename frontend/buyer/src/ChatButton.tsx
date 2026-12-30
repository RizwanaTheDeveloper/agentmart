import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, gradients, themed } from './theme';
import { t } from './i18n';

const size = 72, edge = 8, storageKey = 'agentmart-chat-button-v1';
// Distance from the right and bottom of the page area. Kept here too, because the button is removed while the keyboard is open.
type Spot = { right: number; bottom: number };
let savedSpot: Spot | null = null;
function keepSpot(spot: Spot) {
  savedSpot = spot;
  void AsyncStorage.setItem(storageKey, JSON.stringify(spot)).catch(() => { /* It stays in place until the app closes. */ });
}

const within = (value: number, space: number) => Math.round(Math.max(edge, Math.min(value, Math.max(edge, space - size - edge))));

// The round chatbot button. A tap opens the chat; dragging moves it anywhere on the page, and it stays there next time.
export default function ChatButton({ area, bottomOffset, minBottom = edge, onPress }: { area: { width: number; height: number }; bottomOffset: number; minBottom?: number; onPress: () => void }) {
  const [spot, setSpot] = useState<Spot>(() => savedSpot ?? { right: 16, bottom: bottomOffset }), [dragging, setDragging] = useState(false);
  const shown = { right: area.width ? within(spot.right, area.width) : spot.right, bottom: Math.max(minBottom, area.height ? within(spot.bottom, area.height) : spot.bottom) };
  const now = useRef({ shown, area }), start = useRef(shown), moved = useRef(false);
  useEffect(() => { now.current = { shown, area }; });
  useEffect(() => {
    if (savedSpot) return;
    let active = true;
    void AsyncStorage.getItem(storageKey).then(raw => {
      const saved = raw ? JSON.parse(raw) : null;
      if (active && !moved.current && Number.isFinite(saved?.right) && Number.isFinite(saved?.bottom)) { savedSpot = { right: saved.right, bottom: saved.bottom }; setSpot(savedSpot); }
    }).catch(() => { /* Keep the usual place. */ });
    return () => { active = false; };
  }, []);
  const drag = useMemo(() => {
    const finish = () => { setDragging(false); keepSpot(now.current.shown); };
    // The refs are read only while a finger or mouse moves, never during render.
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      // A few pixels of movement is still a tap.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderGrant: () => { moved.current = true; start.current = now.current.shown; setDragging(true); },
      onPanResponderMove: (_, g) => setSpot({ right: within(start.current.right - g.dx, now.current.area.width), bottom: within(start.current.bottom - g.dy, now.current.area.height) }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);
  return <View {...drag.panHandlers} style={[s.holder, shown, Platform.OS === 'web' && webDrag]}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Open Airaa')} onPressIn={() => { moved.current = false; }}
      // Browsers also report a click at the end of a drag; that one does not open the chat.
      onPress={() => { if (moved.current) moved.current = false; else onPress(); }}
      style={({ pressed }) => [s.button, pressed && !dragging && { opacity: 0.85 }, dragging && { transform: [{ scale: 1.08 }] }]}>
      <RobotIcon />
      <Text style={s.name}>Airaa</Text>
    </Pressable>
  </View>;
}

// A two-colour robot: the main colour is the page text on the button, the accent comes from the theme's pink.
export function RobotIcon() {
  const main = '#FFFFFF', accent = '#F5A3F0';
  return <Svg width={32} height={32} viewBox="0 0 24 24" fill="none">
    <Line x1="12" y1="2.5" x2="12" y2="6" stroke={main} strokeWidth="1.8" strokeLinecap="round" />
    <Circle cx="12" cy="2.5" r="1.6" fill={accent} />
    <Rect x="4" y="6.5" width="16" height="12.5" rx="4" stroke={main} strokeWidth="1.8" />
    <Rect x="1.3" y="11" width="2" height="4" rx="1" fill={accent} />
    <Rect x="20.7" y="11" width="2" height="4" rx="1" fill={accent} />
    <Circle cx="9" cy="12.5" r="1.7" fill={accent} />
    <Circle cx="15" cy="12.5" r="1.7" fill={accent} />
    <Line x1="9.5" y1="16.2" x2="14.5" y2="16.2" stroke={main} strokeWidth="1.6" strokeLinecap="round" />
  </Svg>;
}

// In a browser, a finger on the button moves the button and not the page.
const webDrag = { touchAction: 'none', userSelect: 'none' } as object;
const s = themed(() => StyleSheet.create({
  holder: { position: 'absolute', width: size, height: size, zIndex: 50 },
  button: { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  name: { color: 'white', fontSize: 11, fontWeight: '800', marginTop: -2, letterSpacing: 0.3 },
}));
