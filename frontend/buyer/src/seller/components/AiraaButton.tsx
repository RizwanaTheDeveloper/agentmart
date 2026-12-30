// The round Airaa button. A tap opens Airaa; dragging moves it anywhere on the screen, and it stays there next time,
// as on the website (seller/app/seller-assistant.tsx) and the Buyer side (ChatButton.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RobotIcon } from '../../ChatButton';
import type { Box } from '../lib/slot';
import { font } from '../lib/theme';

const size = 72, edge = 8, storageKey = 'agentmart-seller-chat-button-v1';
// Distance from the right and bottom of the screen area.
type Spot = { right: number; bottom: number };
let savedSpot: Spot | null = null;
function keepSpot(spot: Spot) {
  savedSpot = spot;
  void AsyncStorage.setItem(storageKey, JSON.stringify(spot)).catch(() => { /* It stays in place until the app closes. */ });
}
const within = (value: number, space: number) => Math.round(Math.max(edge, Math.min(value, Math.max(edge, space - size - edge))));

// 'home' is where the page puts the button until it is moved; 'low' keeps it above the bottom bar.
export default function AiraaButton({ home, low, fill, onPress }: { home: Box; low: number; fill: string; onPress: () => void }) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [moved, setSpot] = useState<Spot | null>(savedSpot), [dragging, setDragging] = useState(false);
  const spot = moved ?? (area.width ? { right: area.width - home.x - size, bottom: area.height - home.y - size } : { right: 20, bottom: low });
  const shown = { right: area.width ? within(spot.right, area.width) : spot.right, bottom: Math.max(low, area.height ? within(spot.bottom, area.height) : spot.bottom) };
  const now = useRef({ shown, area }), start = useRef(shown), dragged = useRef(false);
  useEffect(() => { now.current = { shown, area }; });
  useEffect(() => {
    if (savedSpot) return;
    let active = true;
    void AsyncStorage.getItem(storageKey).then(raw => {
      const saved = raw ? JSON.parse(raw) as Spot : null;
      if (active && !dragged.current && Number.isFinite(saved?.right) && Number.isFinite(saved?.bottom)) { savedSpot = saved; setSpot(saved); }
    }).catch(() => { /* Keep the usual place. */ });
    return () => { active = false; };
  }, []);
  const drag = useMemo(() => {
    const finish = () => {
      setDragging(false);
      keepSpot(now.current.shown);
    };
    // The refs are read only while a finger or mouse moves, never during render.
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      // A few pixels of movement is still a tap.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderGrant: () => { dragged.current = true; start.current = now.current.shown; setDragging(true); },
      onPanResponderMove: (_, g) => setSpot({ right: within(start.current.right - g.dx, now.current.area.width), bottom: within(start.current.bottom - g.dy, now.current.area.height) }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);
  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={e => setArea(e.nativeEvent.layout)}>
    <View {...drag.panHandlers} style={[s.holder, shown, Platform.OS === 'web' && webDrag]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Airaa" onPressIn={() => { dragged.current = false; }}
        // Browsers also report a click at the end of a drag; that one does not open Airaa.
        onPress={() => { if (dragged.current) dragged.current = false; else onPress(); }}
        style={[s.button, { backgroundImage: fill, backgroundColor: '#6534DC' }, dragging && { transform: [{ scale: 1.08 }] }]}>
        <RobotIcon /><Text style={s.text}>Airaa</Text>
      </Pressable>
    </View>
  </View>;
}

const webDrag = { touchAction: 'none', userSelect: 'none' } as object;
const s = StyleSheet.create({
  holder: { position: 'absolute', width: size, height: size },
  button: { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 18px rgba(48,38,66,0.3)' },
  text: { fontFamily: font, color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
});
