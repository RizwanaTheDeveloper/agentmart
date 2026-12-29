// Seller Studio's top bar, bottom menu, side menu and Airaa button in React Native (seller/app/studio.tsx).
// Each press names the control it stands for; the screen using these bars decides what that does.
import { useEffect, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { lucide } from './lucide';
import type { Chrome } from './slot';
import { font } from './theme';

type Press = (selector: string, index?: number) => void;
type Props = { chrome: Chrome; press: Press };

const colours = {
  light: { bar: '#FFFFFF', line: '#EDE3F1', tint: '#6534DC', dot: '#D28B63', dotLine: '#FFFFFF', idle: '#716B82', active: '#6534DC', fill: 'linear-gradient(105deg, #6534DC, #C923C3)', ring: '#EFE7FB', drawer: 'linear-gradient(105deg, #6534DC, #C923C3)', count: 'rgba(255,255,255,0.2)', fab: 'linear-gradient(105deg, #6534DC, #C923C3)' },
  dark: { bar: '#251D2D', line: '#46364F', tint: '#E0B5E9', dot: '#593622', dotLine: '#4C3B54', idle: '#BCACC8', active: '#B894F6', fill: 'linear-gradient(105deg, #7445BA, #A83CA4)', ring: '#37264B', drawer: 'linear-gradient(105deg, #7445BA, #A83CA4)', count: '#7445BA', fab: 'linear-gradient(105deg, #7445BA, #A83CA4)' },
};

function Drawer({ drawer, theme, press }: { drawer: NonNullable<Chrome['drawer']>; theme: 'light' | 'dark'; press: Press }) {
  const x = colours[theme];
  const [slide] = useState(() => new Animated.Value(-304));
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: true }).start(); }, [slide]);
  return <View style={StyleSheet.absoluteFill}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => press('.scrim')} style={s.scrim} />
    <Animated.View style={[s.drawer, { backgroundImage: x.drawer, backgroundColor: '#6534DC', transform: [{ translateX: slide }] }]}>
      <View style={s.brandRow}>
        <Pressable accessibilityRole="button" onPress={() => press('.sidebar .brand')} style={s.brand}>
          {!!drawer.logo && <Image source={{ uri: drawer.logo }} resizeMode="contain" accessibilityLabel="iSmart Realty" style={s.logo} />}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => press('.drawer-close')} style={s.close}><Feather name="x" size={26} color="#FFFFFF" /></Pressable>
      </View>
      <View style={s.user}><Text numberOfLines={1} style={s.userName}>{drawer.name}</Text><Text numberOfLines={1} style={s.userEmail}>{drawer.email}</Text></View>
      <ScrollView style={s.items} contentContainerStyle={s.itemsContent}>
        {drawer.items.map((item, i) => <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: item.active }} onPress={() => press('.sidebar nav button', i)} style={[s.item, item.active && s.itemActive]}>
          <MaterialCommunityIcons name={lucide(item.icon)} size={25} color={item.active ? '#FFFFFF' : 'rgba(255,255,255,0.88)'} />
          <Text style={[s.itemText, item.active ? { fontWeight: '600' } : { color: 'rgba(255,255,255,0.88)' }]}>{item.label}</Text>
          {item.counts.map((count, k) => <Text key={k} style={[s.count, { backgroundColor: x.count }]}>{count}</Text>)}
        </Pressable>)}
      </ScrollView>
    </Animated.View>
  </View>;
}

export default function ChromeBars({ chrome, press }: Props) {
  const x = colours[chrome.theme];
  const { top, nav, drawer, assistant } = chrome;
  return <>
    {top && <View style={[s.top, { height: top.height, backgroundColor: x.bar, borderColor: x.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open navigation" onPress={() => press('.menu-btn')} style={s.menu}>
        <Feather name="menu" size={26} color={x.tint} /><Text style={[s.menuText, { color: x.tint }]}>{top.label}</Text>
      </Pressable>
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
          ? <View style={[s.tabFill, { backgroundImage: x.fill, backgroundColor: '#6534DC', boxShadow: `0 0 0 5px ${x.ring}` }]}><MaterialCommunityIcons name={lucide(item.icon)} size={20} color="#FFFFFF" /></View>
          : <View style={s.tabIcon}><MaterialCommunityIcons name={lucide(item.icon)} size={22} color={x.idle} /></View>}
        <Text numberOfLines={1} style={[s.tabText, { color: item.active ? x.active : x.idle }, item.active && { fontWeight: '700' }]}>{item.label}</Text>
      </Pressable>)}
    </View>}
    {drawer && <Drawer drawer={drawer} theme={chrome.theme} press={press} />}
    {assistant && <Pressable accessibilityRole="button" accessibilityLabel="Airaa" onPress={() => press('.sa-fab')}
      style={[s.fab, { left: assistant.x, top: assistant.y, width: assistant.width, height: assistant.height, borderRadius: assistant.width / 2, backgroundImage: x.fab, backgroundColor: '#6534DC' }]}>
      <MaterialCommunityIcons name="robot-outline" size={30} color="#FFFFFF" /><Text style={s.fabText}>Airaa</Text>
    </Pressable>}
  </>;
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: 1 },
  menu: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  menuText: { fontFamily: font, fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 5, right: 6, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  nav: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', paddingHorizontal: 7, paddingTop: 8, borderWidth: 1, borderBottomWidth: 0, borderTopLeftRadius: 25, borderTopRightRadius: 25, boxShadow: '0 -5px 25px rgba(100,51,113,0.075)' },
  tab: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tabFill: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabIcon: { height: 24, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: font, fontSize: 10, lineHeight: 14 },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(7,18,61,0.35)' },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 304, maxWidth: '85%', boxShadow: '8px 0 30px rgba(7,18,61,0.35)' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingTop: 22, paddingBottom: 18, paddingLeft: 20, paddingRight: 14 },
  brand: { flex: 1, height: 48, justifyContent: 'center', alignItems: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 6 },
  logo: { width: 196, maxWidth: '100%', height: 40 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  user: { height: 80, justifyContent: 'center', gap: 2, paddingHorizontal: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  userName: { fontFamily: font, fontSize: 19, fontWeight: '700', color: '#FFFFFF' },
  userEmail: { fontFamily: font, fontSize: 15, color: 'rgba(255,255,255,0.82)' },
  items: { flex: 1 },
  itemsContent: { paddingTop: 8, paddingBottom: 24 },
  item: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 20, paddingHorizontal: 20 },
  itemActive: { backgroundColor: 'rgba(255,255,255,0.24)' },
  itemText: { flex: 1, fontFamily: font, fontSize: 18, fontWeight: '500', color: '#FFFFFF' },
  count: { minWidth: 18, textAlign: 'center', fontFamily: font, fontSize: 11.2, fontWeight: '700', color: '#FFFFFF', paddingVertical: 2, paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden' },
  fab: { position: 'absolute', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 18px rgba(48,38,66,0.3)' },
  fabText: { fontFamily: font, color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
});
