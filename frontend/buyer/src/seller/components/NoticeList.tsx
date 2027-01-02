// Seller Studio's notifications in the app: day headings and a soft card per notice.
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

// With no notices yet: a bell with the four kinds around it.
const kinds: NoticeKind[] = ['new', 'due', 'view', 'save'];
const spots: Record<NoticeKind, { top?: number; right?: number; bottom?: number; left?: number }> = { new: { top: 8, left: 10 }, due: { top: 20, right: 6 }, view: { bottom: 16, left: 4 }, save: { right: 14, bottom: 6 } };

export default function NoticeList({ items, now, theme, t }: { items: NoticeItem[]; now: number; theme: Theme; t: (text: string) => string }) {
  const c = palettes[theme], dark = theme === 'dark';
  return <>
    {!items.length && <View style={[s.none, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={s.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.halo, { backgroundColor: looks[theme].new.tint }]} /><View style={[s.ring, { backgroundColor: looks[theme].save.tint }]} />
        <View style={[s.bell, { backgroundImage: c.fill }]}><MaterialCommunityIcons name={lucide('bell')} size={40} color="#FFFFFF" /></View>
        {kinds.map(kind => <View key={kind} style={[s.dot, spots[kind], { backgroundColor: looks[theme][kind].tint, borderColor: c.card }]}><MaterialCommunityIcons name={lucide(icons[kind])} size={20} color={looks[theme][kind].tone} /></View>)}
      </View>
      <Text accessibilityRole="header" style={[s.noneTitle, { color: c.ink }]}>{t('You are all caught up')}</Text>
      <Text style={[s.noneText, { color: dark ? '#B7AFC8' : c.muted }]}>{t('New buyer enquiries, follow-ups that are due, and buyers opening or saving your properties will appear here.')}</Text>
    </View>}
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
  none: { alignItems: 'center', marginTop: 8, paddingTop: 30, paddingHorizontal: 22, paddingBottom: 28, borderWidth: 1, borderRadius: 28 },
  art: { width: 216, height: 184, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', top: 2, left: 18, width: 180, height: 180, borderRadius: 90, opacity: 0.55 },
  ring: { position: 'absolute', top: 27, left: 43, width: 130, height: 130, borderRadius: 65 },
  bell: { width: 84, height: 84, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#6534DC', boxShadow: '0 16px 28px -12px rgba(101,52,220,0.6)' },
  dot: { position: 'absolute', width: 44, height: 44, borderRadius: 22, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  noneTitle: { fontFamily: font, fontSize: 20, fontWeight: '800', lineHeight: 27, textAlign: 'center', marginTop: 20 },
  noneText: { fontFamily: font, fontSize: 14, lineHeight: 21.5, textAlign: 'center', marginTop: 8, maxWidth: 380 },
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
