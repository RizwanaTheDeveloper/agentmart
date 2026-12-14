import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { themed } from './theme';

// Opening animation: the Estanexa logo springs in with a soft glow and a light sweep, then the wordmark and tagline rise into place.
// It covers the app while fonts and preferences load, so there is never a blank screen, and it plays once each time the app opens.
// Everything runs on transforms and opacity (native driver), so it stays smooth. With "reduce motion" on, it is a plain fade.
const native = Platform.OS !== 'web';
const SIZE = 132;
// The brand sheet is on white, so the opening screen always uses the light page background (also in dark mode).
const LIGHT_PAGE = 'radial-gradient(ellipse at 1% 0%, #C9E1FB 0%, transparent 60%), radial-gradient(ellipse at 100% 20%, #FFE4CC 0%, transparent 55%), linear-gradient(180deg, #E8E8FA 0%, #FDEBF2 55%, #FFF2F7 100%)';
const MIN_SHOW = 2600;

export default function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [page] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [logoIn] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [shine] = useState(() => new Animated.Value(0));
  const [name] = useState(() => new Animated.Value(0));
  const [tagline] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));
  const [played, setPlayed] = useState(false), [leaving, setLeaving] = useState(false);
  const [started] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    const run = (value: Animated.Value, toValue: number, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: native });
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!live) return;
      if (reduced) {
        Animated.parallel([run(page, 1, 250), run(logoIn, 1, 250), run(spin, 1, 1), run(name, 1, 250), run(tagline, 1, 250)]).start(() => live && setPlayed(true));
        return;
      }
      Animated.parallel([
        run(page, 1, 450),
        run(glow, 1, 900, 150),
        Animated.sequence([Animated.delay(150), Animated.spring(logoIn, { toValue: 1, friction: 5, tension: 70, useNativeDriver: native })]),
        run(spin, 1, 1000, 150, Easing.out(Easing.back(1.4))),
        run(shine, 1, 750, 1250, Easing.inOut(Easing.quad)),
        run(name, 1, 550, 650),
        run(tagline, 1, 550, 1000),
      ]).start(() => live && setPlayed(true));
      Animated.loop(Animated.sequence([run(pulse, 1, 1300, 0, Easing.inOut(Easing.sin)), run(pulse, 0, 1300, 0, Easing.inOut(Easing.sin))])).start();
    });
    return () => { live = false; };
  }, [page, glow, pulse, logoIn, spin, shine, name, tagline]);

  // Leave once the animation has played for a moment and the app underneath is ready.
  useEffect(() => {
    if (!played || !ready || leaving) return;
    const wait = Math.max(0, MIN_SHOW - (Date.now() - started));
    const timer = setTimeout(() => { setLeaving(true); Animated.timing(exit, { toValue: 1, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(onDone); }, wait);
    return () => clearTimeout(timer);
  }, [played, ready, leaving, exit, onDone, started]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] });
  const flip = spin.interpolate({ inputRange: [0, 1], outputRange: ['70deg', '0deg'] });
  const logoScale = logoIn.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const slide = (v: Animated.Value) => v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });

  return <Animated.View pointerEvents="auto" accessibilityLabel="Estanexa" style={[s.root, {
    paddingTop: insets.top, paddingBottom: insets.bottom, opacity: Animated.multiply(page, exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
    transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
  }]}>
    <View style={s.stage}>
      <Animated.View style={[s.glow, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ scale: Animated.add(glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }), pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.08] })) }] }]} />
      <Animated.View style={[s.logo, { opacity: logoIn.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ perspective: 900 }, { scale: logoScale }, { rotateY: flip }, { rotate }] }]}>
        <Image source={require('../assets/icon.png')} accessibilityLabel="Estanexa logo" style={s.logoImage} resizeMode="cover" />
        <Animated.View pointerEvents="none" style={[s.shine, { opacity: shine.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-SIZE, SIZE * 1.4] }) }, { rotate: '18deg' }] }]} />
      </Animated.View>
      <Animated.View style={{ opacity: name, transform: [{ translateY: slide(name) }] }}><Image source={require('../assets/brand-wordmark.png')} accessibilityLabel="Estanexa" style={s.wordmark} resizeMode="contain" /></Animated.View>
      <Animated.View style={{ opacity: tagline, transform: [{ translateY: slide(tagline) }] }}><View style={s.taglineRow}><View style={s.rule} /><Text style={s.tagline}>EVERY PROPERTY. EVERY POSSIBILITY.</Text><View style={s.rule} /></View></Animated.View>
    </View>
  </Animated.View>;
}

const s = themed(() => StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 1000, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDECF3', backgroundImage: LIGHT_PAGE },
  stage: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  glow: { position: 'absolute', top: -34, width: SIZE + 68, height: SIZE + 68, borderRadius: (SIZE + 68) / 2, backgroundColor: 'rgba(101,52,220,0.16)', boxShadow: '0 0 70px rgba(201,35,195,0.4)' },
  logo: { width: SIZE, height: SIZE, borderRadius: 32, overflow: 'hidden', marginBottom: 22, boxShadow: '0 14px 34px rgba(101,52,220,0.32)' },
  logoImage: { width: '100%', height: '100%' },
  shine: { position: 'absolute', top: -30, bottom: -30, width: 34, backgroundColor: 'rgba(255,255,255,0.55)' },
  wordmark: { width: 250, height: 35 },
  taglineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  rule: { width: 22, height: 1.5, backgroundColor: '#D9A93A' },
  tagline: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, color: '#3B2C8F' },
}));
