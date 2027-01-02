// Seller Studio's top bar, bottom menu, side menu and Airaa button in React Native (seller/app/studio.tsx).
// Each press names the control it stands for; the screen using these bars decides what that does.
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { BrandLockup } from '../../BrandLogo';
import AiraaButton from './AiraaButton';
import LucideIcon from './LucideIcon';
import type { Chrome } from '../lib/slot';
import { font } from '../lib/theme';

type Press = (selector: string, index?: number) => void;
type Props = { chrome: Chrome; press: Press };

const colours = {
  light: { bar: '#FFFFFF', line: '#EDE3F1', tint: '#6534DC', dot: '#D28B63', dotLine: '#FFFFFF', idle: '#716B82', active: '#6534DC', fill: 'linear-gradient(105deg, #6534DC, #C923C3)', ring: '#EFE7FB', drawer: 'linear-gradient(105deg, #6534DC, #C923C3)', fab: 'linear-gradient(105deg, #6534DC, #C923C3)' },
  dark: { bar: '#251D2D', line: '#46364F', tint: '#E0B5E9', dot: '#593622', dotLine: '#4C3B54', idle: '#BCACC8', active: '#B894F6', fill: 'linear-gradient(105deg, #7445BA, #A83CA4)', ring: '#37264B', drawer: 'linear-gradient(105deg, #7445BA, #A83CA4)', fab: 'linear-gradient(105deg, #7445BA, #A83CA4)' },
};

function Drawer({ drawer, theme, press }: { drawer: NonNullable<Chrome['drawer']>; theme: 'light' | 'dark'; press: Press }) {
  const x = colours[theme];
  const [slide] = useState(() => new Animated.Value(-304));
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: true }).start(); }, [slide]);
  return <View style={StyleSheet.absoluteFill}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => press('.scrim')} style={s.scrim} />
    <Animated.View style={[s.drawer, { backgroundImage: x.drawer, backgroundColor: '#6534DC', transform: [{ translateX: slide }] }]}>
      <View style={s.profile}>
      <View style={s.brandRow}>
        <Pressable accessibilityRole="button" onPress={() => press('.sidebar .brand')} style={s.brand}>
          <BrandLockup width={184} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => press('.drawer-close')} style={s.close}><Feather name="x" size={26} color="#FFFFFF" /></Pressable>
      </View>
        <Text numberOfLines={1} style={s.userName}>{drawer.name}</Text><Text numberOfLines={1} style={s.userEmail}>{drawer.email}</Text>
      </View>
      <ScrollView style={s.items} contentContainerStyle={s.itemsContent}>
        {drawer.items.map((item, i) => <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: item.active }} onPress={() => press('.sidebar nav button', i)} style={[s.item, item.active && s.itemActive]}>
          <LucideIcon name={item.icon} size={22} color={item.active ? '#FFFFFF' : 'rgba(255,255,255,0.88)'} />
          <Text style={[s.itemText, item.active ? { fontWeight: '600' } : { color: 'rgba(255,255,255,0.88)' }]}>{item.label}</Text>
          {item.counts.map((count, k) => <Text key={k} style={s.count}>{count}</Text>)}
        </Pressable>)}
      </ScrollView>
    </Animated.View>
  </View>;
}

export default function ChromeBars({ chrome, press }: Props) {
  const x = colours[chrome.theme];
  const { top, nav, drawer, assistant } = chrome;
  // The logo fills the space between the menu button and the two icons. In the dark theme it sits on a white plate, so its own colours stay readable.
  const { width } = useWindowDimensions(), logo = Math.min(200, width - 184), dark = chrome.theme === 'dark';
  return <>
    {top && <View style={[s.top, { height: top.height, backgroundColor: x.bar, borderColor: x.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open navigation" onPress={() => press('.menu-btn')} style={s.menu}>
        <Feather name="menu" size={26} color={x.tint} />
      </Pressable>
      <View style={s.topLogo}><View style={dark && s.logoPlate}><BrandLockup width={dark ? logo - 8 : logo} /></View></View>
      <View style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={top.bell} onPress={() => press('.topbar .notification')} style={s.action}>
          <Feather name="bell" size={25} color={x.tint} />{top.dot && <View style={[s.dot, { backgroundColor: x.dot, borderColor: x.dotLine }]} />}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Open profile menu" onPress={() => press('.topbar .profile-btn')} style={s.action}><MaterialCommunityIcons name="account-circle-outline" size={31} color={x.tint} /></Pressable>
      </View>
    </View>}
    {nav && <View style={[s.nav, { top: nav.top, height: nav.height, backgroundColor: x.bar, borderColor: x.line }]}>
      {nav.items.map((item, i) => <Pressable key={item.label} accessibilityRole="tab" accessibilityState={{ selected: item.active }} onPress={() => press('.mobile-nav button', i)} style={s.tab}>
        {item.active
          ? <View style={[s.tabFill, { backgroundImage: x.fill, backgroundColor: '#6534DC', boxShadow: `0 0 0 2px ${x.ring}` }]}><LucideIcon name={item.icon} size={21} color="#FFFFFF" /></View>
          : <View style={s.tabIcon}><LucideIcon name={item.icon} size={21} color={x.idle} /></View>}
        <Text numberOfLines={1} style={[s.tabText, { color: item.active ? x.active : x.idle }, item.active && { fontWeight: '700' }]}>{item.label}</Text>
      </Pressable>)}
    </View>}
    {drawer && <Drawer drawer={drawer} theme={chrome.theme} press={press} />}
    {assistant && <AiraaButton home={assistant} low={nav ? nav.height + 8 : 8} fill={x.fab} onPress={() => press('.sa-fab')} />}
  </>;
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: 1 },
  menu: { minHeight: 44, minWidth: 40, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  topLogo: { flex: 1, alignItems: 'flex-start', paddingLeft: 4 },
  logoPlate: { backgroundColor: '#FFFFFF', borderRadius: 11, padding: 4 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 5, right: 6, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  nav: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', paddingVertical: 5, borderWidth: 1, borderBottomWidth: 0, borderTopLeftRadius: 25, borderTopRightRadius: 25, boxShadow: '0 -5px 25px rgba(100,51,113,0.075)' },
  tab: { flex: 1, minWidth: 0, height: 58, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center' },
  tabFill: { width: 28, height: 28, margin: 2, borderRadius: 9, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -1 }, { scale: 1.08 }] },
  tabIcon: { height: 32, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: font, fontSize: 11, lineHeight: 15 },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(7,18,61,0.35)' },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: '78%', maxWidth: 340, boxShadow: '8px 0 30px rgba(7,18,61,0.35)' },
  profile: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18, gap: 4, marginBottom: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  brand: { flexShrink: 1, justifyContent: 'center', alignItems: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 14, padding: 6, overflow: 'hidden' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  userName: { fontFamily: font, fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  userEmail: { fontFamily: font, fontSize: 13, color: 'rgba(255,255,255,0.82)' },
  items: { flex: 1 },
  itemsContent: { paddingBottom: 16 },
  item: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 18, paddingVertical: 12, paddingHorizontal: 20 },
  itemActive: { backgroundColor: 'rgba(255,255,255,0.24)' },
  itemText: { flex: 1, fontFamily: font, fontSize: 15, color: '#FFFFFF' },
  count: { minWidth: 28, textAlign: 'center', fontFamily: font, fontSize: 12, fontWeight: '700', color: '#FFFFFF', paddingVertical: 2, paddingHorizontal: 8, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', borderRadius: 8, overflow: 'hidden' },
});
