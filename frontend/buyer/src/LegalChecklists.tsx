import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { checklistNote, legalChecklists } from '../../shared/legal-checklists';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { colors, themed } from './theme';

// Checklists that always show in the Legal tab: renting, buying a plot, a flat or house, and farm land. Ticks are kept while the app is open.
export default function LegalChecklists() {
  const [id, setId] = useState(legalChecklists[0].id), [done, setDone] = useState<Record<string, boolean>>({}), [open, setOpen] = useState<string>('');
  const list = legalChecklists.find(x => x.id === id)!;
  const ticked = list.items.filter((_, i) => done[`${id}:${i}`]).length;
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{t('Legal checklists')}</Text>
    <View style={s.chips}>{legalChecklists.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: x.id === id }} onPress={() => { setId(x.id); setOpen(''); }} style={[s.chip, x.id === id && s.chipOn]}><Text style={[s.chipText, x.id === id && s.chipTextOn]}>{t(x.label)}</Text></Pressable>)}</View>
    <Text style={s.muted}>{t(list.intro)} · {t('{done} of {total} checked', { done: ticked, total: list.items.length })}</Text>
    {list.items.map((item, i) => {
      const key = `${id}:${i}`, on = !!done[key], expanded = open === key;
      return <View key={key} style={s.item}>
        <View style={s.row}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t(item.title)} hitSlop={8} onPress={() => setDone(old => ({ ...old, [key]: !old[key] }))}>
            <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.green : colors.muted} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? '' : key)} style={s.itemMain}>
            <Text style={[s.itemTitle, on && s.itemDone]}>{t(item.title)}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
          </Pressable>
        </View>
        {expanded && <Text style={s.detail}>{t(item.detail)}</Text>}
      </View>;
    })}
    <Text style={s.small}>{t(checklistNote)}</Text>
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green }, chipText: { fontSize: 14, color: colors.ink }, chipTextOn: { color: 'white', fontWeight: '700' },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted },
  item: { gap: 6, paddingTop: 10, borderTopWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  itemTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink }, itemDone: { color: colors.muted, textDecorationLine: 'line-through' },
  detail: { fontSize: 13, lineHeight: 20, color: colors.muted, paddingLeft: 36 },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
}));
