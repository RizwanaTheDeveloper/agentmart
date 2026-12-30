// Seller Studio's Settings list in React Native (seller/app/seller-settings.tsx). It shows the rows the web page has,
// in its words, and pressing one presses it there; the sub-pages it opens are still the web ones.
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import PageHeading from '../components/PageHeading';
import { clickNth } from '../lib/chat-scripts';
import { scrollMemory } from '../lib/kept';
import { lucide } from '../lib/lucide';
import { pickPhoto } from '../lib/pick-photo';
import type { Settings } from '../lib/slot';
import { font, palettes } from '../lib/theme';

type Actions = { photo: (dataUrl: string) => void; removePhoto: () => void; edit: () => void; row: (index: number) => void; toggle: (index: number) => void; signOut: () => void };
type Props = { settings: Settings; userId: string; theme: 'light' | 'dark'; actions: Actions };

const colours = {
  light: { grad: 'linear-gradient(105deg, #6534DC, #D63ABD)', heading: '#6534DC', title: '#2E2A3D', small: '#7C7791', avatar: '#E3B594', avatarText: '#383D42', off: '#DCD3EC', out: 'linear-gradient(105deg, #E2466B, #B3261E)', danger: ['#FBECEA', '#B4473A'], on: '', knob: '#FFFFFF',
    tints: [['#EFE7FF', '#6534DC'], ['#FDE7F5', '#C02B9E'], ['#E4F0FE', '#2F7BD6'], ['#E3F7EE', '#1E9467'], ['#FFF0E0', '#D2731E']] },
  dark: { grad: 'linear-gradient(105deg, #7445BA, #A83CA4)', heading: '#BCACC8', title: '#F5EFFA', small: '#BCACC8', avatar: '#6D4529', avatarText: '#C0C5C9', off: '#46364F', out: 'linear-gradient(105deg, #D9456A, #A8322A)', danger: ['#3A1F1B', '#E58A7E'], on: '#B894F6', knob: '#2A202F',
    tints: [['#382A51', '#C3AEFF'], ['#4C2943', '#F3A3E1'], ['#283A4E', '#9CC8F7'], ['#25413A', '#86DDB5'], ['#483523', '#F4B77E']] },
};

// The list over the web page: its buttons press the web page's own.
export function WebSettingsScreen({ run, onPhoto, ...props }: Omit<Props, 'actions'> & { run: (script: string) => void; onPhoto: (dataUrl: string) => void }) {
  return <SettingsScreen {...props} actions={{
    photo: onPhoto, removePhoto: () => run(clickNth('.ss-profile .avatar-remove')), edit: () => run(clickNth('.ss-profile .ss-outline')),
    row: index => run(clickNth('.ss-settings .ss-section .ss-row', index)), toggle: index => run(clickNth('.ss-settings .ss-switch', index)), signOut: () => run(clickNth('.ss-settings > .ss-logout')),
  }} />;
}

export default function SettingsScreen({ settings, userId, theme, actions }: Props) {
  const c = palettes[theme], x = colours[theme];
  const scroll = scrollMemory(`${userId}:settings`);
  const [error, setError] = useState('');
  const { profile } = settings;
  async function choose() {
    try { setError(''); const photo = await pickPhoto(); if (photo) actions.photo(photo); }
    catch { setError('Could not use that photo. Try another one.'); }
  }

  return <ScrollView contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100}
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <View style={s.heading}><PageHeading title={settings.title} theme={theme} /></View>

    <View style={[s.profile, { backgroundImage: x.grad, backgroundColor: '#6534DC' }]}>
      <View style={[s.bubble, { width: 150, height: 150, right: -40, top: -60 }]} />
      <View style={[s.bubble, { width: 90, height: 90, right: 70, bottom: -50 }]} />
      <View style={s.identity}>
        <View style={s.photo}>
          <Pressable accessibilityRole="button" accessibilityLabel={profile.photo ? 'Change profile photo' : 'Add a profile photo'} onPress={() => void choose()} style={[s.avatar, { backgroundColor: x.avatar }]}>
            {profile.photo ? <Image source={{ uri: profile.photo }} style={s.image} /> : <Text style={[s.initial, { color: x.avatarText }]}>{profile.initial}</Text>}
            <View style={s.camera}><Feather name="camera" size={11} color="#FFFFFF" /></View>
          </Pressable>
          {!!profile.photo && <Pressable accessibilityRole="button" hitSlop={8} onPress={actions.removePhoto}><Text style={s.meta}>Remove</Text></Pressable>}
        </View>
        <View style={s.details}>
          <View style={s.nameRow}><Text numberOfLines={1} style={s.name}>{profile.name}</Text><Text style={s.role}>{profile.role}</Text></View>
          {profile.lines.map((line, i) => <Text key={i} numberOfLines={1} style={s.meta}>{line}</Text>)}
          {!!(error || profile.error) && <Text style={s.meta}>{error || profile.error}</Text>}
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={actions.edit} style={s.edit}><Feather name="edit-2" size={16} color="#6534DC" /><Text style={s.editText}>{profile.edit}</Text></Pressable>
    </View>

    {settings.sections.map(section => <View key={section.title} style={s.section}>
      <View style={s.sectionTitle}><View style={[s.sectionDot, { backgroundImage: x.grad, backgroundColor: c.violet }]} /><Text style={[s.sectionText, { color: x.heading }]}>{section.title.toUpperCase()}</Text></View>
      <View style={[s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>{section.items.map((item, i) => {
        const line = i > 0 && { borderTopWidth: 1, borderColor: c.line };
        if (item.note) return <Text key={i} style={[s.note, line, { color: item.error ? x.danger[1] : x.small }]}>{item.note}</Text>;
        const [back, ink] = item.danger ? x.danger : x.tints[i % 5];
        return <Pressable key={i} accessibilityRole={item.clickable ? 'button' : undefined} disabled={!item.clickable} onPress={() => actions.row(item.row!)} style={[s.row, line, item.soon && { opacity: 0.6 }]}>
          <View style={[s.icon, { backgroundColor: back }]}><MaterialCommunityIcons name={lucide(item.icon)} size={20} color={ink} /></View>
          <View style={s.body}>
            <Text style={[s.label, { color: x.title }]}>{item.label}</Text>
            {!!item.caption && <Text style={[s.caption, { color: x.small }]}>{item.caption}</Text>}
          </View>
          {!!item.value && <Text numberOfLines={1} style={[s.value, { color: x.tints[0][1], backgroundColor: x.tints[0][0] }]}>{item.value}</Text>}
          {!!item.count && <Text style={[s.count, { backgroundImage: x.grad, backgroundColor: c.violet }]}>{item.count}</Text>}
          {item.toggle && <Pressable accessibilityRole="switch" accessibilityLabel={item.label} accessibilityState={{ checked: item.toggle.on, disabled: item.toggle.disabled }} disabled={item.toggle.disabled} hitSlop={8} onPress={() => actions.toggle(item.toggle!.index)}
            style={[s.switch, item.toggle.on ? (x.on ? { backgroundColor: x.on } : { backgroundImage: x.grad, backgroundColor: c.violet }) : { backgroundColor: x.off }, item.toggle.disabled && { opacity: 0.45 }]}><View style={[s.knob, item.toggle.on && { left: 23, backgroundColor: x.knob }]} /></Pressable>}
          {item.clickable && <Feather name="chevron-right" size={18} color={c.violet} style={s.chevron} />}
        </Pressable>;
      })}</View>
    </View>)}

    <Pressable accessibilityRole="button" onPress={actions.signOut} style={[s.logout, { backgroundImage: x.out, backgroundColor: '#B3261E' }]}>
      <Feather name="log-out" size={19} color="#FFFFFF" /><Text style={s.logoutText}>{settings.signOut}</Text>
    </Pressable>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 20, paddingBottom: 100 },
  heading: { marginBottom: -20 },
  profile: { overflow: 'hidden', borderRadius: 26, padding: 20, gap: 16, boxShadow: '0 18px 38px -18px rgba(101,52,220,0.65)' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { alignItems: 'center', gap: 4 },
  avatar: { width: 66, height: 66, borderRadius: 33, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center' },
  image: { width: 60, height: 60, borderRadius: 30 },
  initial: { fontFamily: font, fontSize: 24, fontWeight: '600' },
  camera: { position: 'absolute', right: -5, bottom: -3, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: '#6534DC', alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontFamily: font, fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  role: { fontFamily: font, fontSize: 11, fontWeight: '700', color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.22)', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden' },
  meta: { fontFamily: font, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.86)' },
  edit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 999, backgroundColor: '#FFFFFF' },
  editText: { fontFamily: font, fontSize: 15, fontWeight: '700', color: '#6534DC' },
  section: { gap: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  sectionDot: { width: 8, height: 8, borderRadius: 4 },
  sectionText: { fontFamily: font, fontSize: 12.48, fontWeight: '700', letterSpacing: 0.5 },
  card: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: font, fontSize: 15, fontWeight: '600' },
  caption: { fontFamily: font, fontSize: 12, lineHeight: 17 },
  value: { maxWidth: '45%', fontFamily: font, fontSize: 12.8, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  count: { minWidth: 22, textAlign: 'center', fontFamily: font, fontSize: 12, fontWeight: '700', color: '#FFFFFF', paddingVertical: 2, paddingHorizontal: 7, borderRadius: 999, overflow: 'hidden' },
  switch: { width: 48, height: 28, borderRadius: 999 },
  knob: { position: 'absolute', top: 3, left: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', boxShadow: '0 2px 6px rgba(60,20,120,0.3)' },
  chevron: { opacity: 0.55 },
  note: { fontFamily: font, fontSize: 13, lineHeight: 19, paddingVertical: 12, paddingHorizontal: 14 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 999 },
  logoutText: { fontFamily: font, fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
});
