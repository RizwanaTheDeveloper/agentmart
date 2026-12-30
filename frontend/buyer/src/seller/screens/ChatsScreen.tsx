// Seller Studio's chat list in React Native (seller/app/studio.tsx, page === 'Enquiries').
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import PageHeading from '../components/PageHeading';
import type { ListActions } from '../lib/chat-actions';
import { scrollMemory } from '../lib/kept';
import type { ChatList } from '../lib/slot';
import { font, palettes } from '../lib/theme';

type Props = { list: ChatList; userId: string; theme: 'light' | 'dark'; actions: ListActions };

const colours = {
  light: { field: '#FFFFFF', hint: '#94A3B8', sub: '#716B82', property: '#6534DC', count: '#F1EBFE', countText: '#6534DC', avatar: 'linear-gradient(135deg, #EFE7FE, #FDE8F6)', avatarText: '#6534DC', ring: '#FFFFFF' },
  dark: { field: '#2A202F', hint: '#958FA3', sub: '#BCACC8', property: '#C9B5FF', count: '#3A2853', countText: '#C9B5FF', avatar: 'linear-gradient(135deg, #3B2B58, #4C2649)', avatarText: '#E0B5E9', ring: '#46364F' },
};

export default function ChatsScreen({ list, userId, theme, actions }: Props) {
  const c = palettes[theme], x = colours[theme];
  const scroll = scrollMemory(`${userId}:chats`);
  const [typed, setTyped] = useState<string | null>(null);
  const search = typed ?? list.search;

  return <ScrollView contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100} keyboardShouldPersistTaps="handled"
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.pageContent}>
    <View>
      <PageHeading title={list.title} theme={theme} />
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh chats" disabled={list.refreshing} onPress={actions.refresh} style={[s.refresh, list.refreshing && { opacity: 0.5 }]}><Feather name="refresh-cw" size={21} color={c.violet} /></Pressable>
    </View>

    <View style={[s.search, { backgroundColor: x.field, borderColor: c.line, boxShadow: c.shadow }]}>
      <Feather name="search" size={18} color={c.violet} />
      <TextInput value={search} placeholder={list.placeholder} placeholderTextColor={x.hint} accessibilityLabel={list.placeholder} returnKeyType="search"
        onFocus={() => setTyped(list.search)} onBlur={() => setTyped(null)} onChangeText={value => { setTyped(value); actions.search(value); }} style={[s.input, { color: c.ink }]} />
    </View>

    <View style={s.filters}>{list.filters.map((filter, i) => {
      const on = i === list.filter;
      return <Pressable key={filter.label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => actions.filter(i)}
        style={[s.filter, on ? { backgroundImage: c.fill, backgroundColor: c.violet, borderColor: 'transparent' } : { backgroundColor: c.card, borderColor: c.line }]}>
        <Text style={[s.filterText, { color: on ? '#FFFFFF' : c.ink }]}>{filter.label}</Text>
        <Text style={[s.filterCount, on ? { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.25)' } : { color: x.countText, backgroundColor: x.count }]}>{filter.count}</Text>
      </Pressable>;
    })}</View>

    {list.rows.length > 0 && <View style={[s.list, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>{list.rows.map((row, i) => <Pressable key={i} accessibilityRole="button" onPress={() => actions.open(i)} style={[s.row, i > 0 && { borderTopWidth: 1, borderColor: c.line }]}>
      <View style={[s.avatar, { backgroundImage: x.avatar, borderColor: x.ring }]}><Text style={[s.avatarText, { color: x.avatarText }]}>{row.initial}</Text></View>
      <View style={s.copy}>
        <View style={s.top}>
          <Text numberOfLines={1} style={[s.name, { color: c.ink }]}>{row.name}</Text>
          <Text style={[s.time, { color: x.sub }]}>{row.time}</Text>
          {!!row.unreadCount && <Text style={s.badge}>{row.unreadCount}</Text>}
        </View>
        <Text numberOfLines={1} style={[s.property, { color: x.property }]}>{row.property}</Text>
        <Text numberOfLines={1} style={[s.preview, row.unread ? { color: c.ink, fontWeight: '700' } : { color: x.sub }]}>{row.preview}</Text>
      </View>
    </Pressable>)}</View>}

    {!!list.empty && <View style={[s.list, s.empty, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.emptyIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Ionicons name="business-outline" size={28} color="#FFFFFF" /></View>
      <Text style={[s.emptyTitle, { color: c.ink }]}>{list.empty.title}</Text>
      <Text style={[s.emptyText, { color: c.muted }]}>{list.empty.text}</Text>
    </View>}
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  refresh: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 15, borderWidth: 1, borderRadius: 999, marginBottom: 10 },
  input: { flex: 1, height: 46, paddingVertical: 0, paddingHorizontal: 12, fontFamily: font, fontSize: 14.4 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 10 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999 },
  filterText: { fontFamily: font, fontSize: 14, fontWeight: '700' },
  filterCount: { fontFamily: font, fontSize: 14, fontWeight: '700', borderRadius: 999, overflow: 'hidden' },
  list: { borderWidth: 1, borderRadius: 26, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: font, fontSize: 20.8, fontWeight: '800' },
  copy: { flex: 1, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontFamily: font, fontSize: 16, fontWeight: '700' },
  time: { fontFamily: font, fontSize: 11 },
  badge: { minWidth: 20, textAlign: 'center', fontFamily: font, fontSize: 11, fontWeight: '700', lineHeight: 20, color: '#FFFFFF', backgroundColor: '#25D366', paddingHorizontal: 6, borderRadius: 10, overflow: 'hidden' },
  property: { fontFamily: font, fontSize: 12 },
  preview: { fontFamily: font, fontSize: 14 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: font, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyText: { fontFamily: font, fontSize: 13, lineHeight: 20.8, textAlign: 'center' },
});
