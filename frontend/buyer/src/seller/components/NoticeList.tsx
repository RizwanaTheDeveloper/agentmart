// Seller Studio's notifications in the app: a banner, day headings and a soft card per notice.
// The web page has the same look (seller/app/seller-settings.tsx and cute-pages.css), and so does the buyer's Notifications tab.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { groupByDay, noticeTime } from '../../../../shared/notice-days';
import { dateLocale } from '../../i18n';
import { lucide } from '../lib/lucide';
import { font, palettes } from '../lib/theme';
import type { Theme } from './SettingsPage';

export type NoticeKind = 'new' | 'due' | 'view' | 'save';
export type NoticeItem = { id: string; kind: NoticeKind; title: string; about: string; at: string; fresh: boolean; onPress: () => void };

const icons: Record<NoticeKind, string> = { new: 'messages-square', due: 'clock', view: 'eye', save: 'bookmark' };
const looks: Record<Theme, Record<NoticeKind, { tone: string; tint: string }>> = {
  light: { new: { tone: '#6534DC', tint: '#F1EBFE' }, due: { tone: '#C96F14', tint: '#FFF1E0' }, view: { tone: '#2F7FD6', tint: '#E6F1FD' }, save: { tone: '#D63ABD', tint: '#FDEAF6' } },
  dark: { new: { tone: '#A88BFF', tint: '#302145' }, due: { tone: '#F0A458', tint: '#3A2A1C' }, view: { tone: '#7DB8F5', tint: '#1D2F44' }, save: { tone: '#F07BD6', tint: '#411F37' } },
};

export default function NoticeList({ items, now, theme, t }: { items: NoticeItem[]; now: number; theme: Theme; t: (text: string) => string }) {
  const c = palettes[theme], dark = theme === 'dark', fresh = items.filter(item => item.fresh).length;
  return <>
    <View style={[s.hero, { backgroundImage: c.fill }]}>
      <View style={s.glow} /><View style={s.glowSmall} />
      <View style={s.bell}><MaterialCommunityIcons name="bell-ring" size={26} color="#FFFFFF" /></View>
      <Text style={s.heroText}>{fresh ? `${fresh} ${t('New')}` : t(items.length ? 'Notifications' : 'You are all caught up')}</Text>
    </View>
    {!items.length && <Text style={[s.none, { color: c.muted }]}>{t('New buyer enquiries, follow-ups that are due, and buyers opening or saving your properties will appear here.')}</Text>}
    {groupByDay(items, now).map(group => <View key={group.day} style={s.group}>
      <Text accessibilityRole="header" style={[s.day, { color: c.muted }]}>{t(group.day)}</Text>
      {group.items.map(item => {
        const look = looks[theme][item.kind], time = noticeTime(item.at, now, dateLocale());
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={[item.fresh && t('NEW'), t(item.title), item.about, time].filter(Boolean).join('. ')} onPress={item.onPress}
          style={({ pressed }) => [s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }, item.fresh && { borderColor: dark ? '#5D437F' : '#DCC8FA', backgroundImage: dark ? 'linear-gradient(105deg, #3B2B58, #4C2649)' : 'linear-gradient(105deg, #F1E9FF, #FFEAF6)' }, pressed && s.pressed]}>
          <View style={[s.bubble, { backgroundColor: look.tint }]}><MaterialCommunityIcons name={lucide(icons[item.kind])} size={22} color={look.tone} /></View>
          <View style={s.body}>
            <View style={s.titleRow}><Text numberOfLines={2} style={[s.title, { color: c.ink }]}>{t(item.title)}</Text>{item.fresh && <View style={[s.pill, { backgroundImage: c.fill }]}><Text style={s.pillText}>{t('NEW')}</Text></View>}</View>
            <Text numberOfLines={1} style={[s.about, { color: c.violet }]}>{item.about}</Text>
            {!!time && <View style={s.timeRow}><MaterialCommunityIcons name="clock-outline" size={13} color={dark ? '#BCACC8' : c.muted} /><Text style={[s.time, { color: dark ? '#BCACC8' : c.muted }]}>{time}</Text></View>}
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={c.muted} />
        </Pressable>;
      })}
    </View>)}
  </>;
}

const s = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 26, overflow: 'hidden', backgroundColor: '#6534DC' },
  glow: { position: 'absolute', right: -34, top: -46, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.13)' },
  glowSmall: { position: 'absolute', right: 74, bottom: -34, width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.1)' },
  bell: { width: 50, height: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  heroText: { flex: 1, fontFamily: font, fontSize: 18, lineHeight: 25, fontWeight: '800', color: '#FFFFFF' },
  none: { fontFamily: font, fontSize: 14, lineHeight: 21, textAlign: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  group: { gap: 10 },
  day: { fontFamily: font, fontSize: 14, fontWeight: '700', paddingHorizontal: 4 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, borderRadius: 22, borderWidth: 1 },
  pressed: { opacity: 0.85 },
  bubble: { width: 48, height: 48, borderRadius: 17, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flexShrink: 1, fontFamily: font, fontSize: 15, fontWeight: '700' },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: '#6534DC' },
  pillText: { fontFamily: font, fontSize: 10.5, lineHeight: 15, fontWeight: '800', color: '#FFFFFF' },
  about: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  time: { fontFamily: font, fontSize: 12 },
});
