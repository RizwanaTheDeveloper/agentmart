// The Properties page's "More filters" panel in React Native (seller/app/property-filters-panel.tsx).
// The web panel underneath keeps the choices until "Show results"; the controls here operate its controls.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { filterLists } from '../lib/filter-lists';
import Select from './Select';
import type { FilterActions } from '../lib/property-actions';
import type { Filters } from '../lib/slot';
import { font, palettes } from '../lib/theme';

type Props = { panel: Filters; properties: any[]; theme: 'light' | 'dark'; t: (text: string) => string; actions: FilterActions };
type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const colours = {
  light: { panel: 'linear-gradient(160deg, rgba(255,255,255,0.96), rgba(246,238,253,0.96))', line: 'rgba(101,52,220,0.10)', title: '#2E2945', small: '#8B79AA', soft: '#F1E8FC', softText: '#6534DC', group: '#FFFFFF', groupLine: '#F1E8FA',
    field: '#F8F2FE', fieldLine: '#EFE4FA', fieldText: '#2E2945', hint: '#A99BC4', chipText: '#5124BC', on: 'linear-gradient(135deg, #7B4BEA, #C923C3)', clear: '#FFFFFF', clearLine: '#E4D3F8', clearText: '#5124BC' },
  dark: { panel: 'linear-gradient(160deg, #251D2D, #2C2036)', line: '#3E2F4A', title: '#F5EFFA', small: '#BCACC8', soft: '#3A2B48', softText: '#D7C1F2', group: '#1E1726', groupLine: '#3A2B48',
    field: '#2A2133', fieldLine: '#46364F', fieldText: '#EEE6F7', hint: '#8F7FA8', chipText: '#D7C1F2', on: 'linear-gradient(135deg, #7445BA, #A83CA4)', clear: '#251D2D', clearLine: '#46364F', clearText: '#F5EFFA' },
};
// The groups and drop-downs in the order the web panel has them.
const groupIcons: Icon[] = ['map-marker-outline', 'office-building-outline', 'bed-double-outline', 'currency-inr', 'calendar-clock-outline', 'hard-hat', 'creation-outline', 'map-marker-radius-outline', 'ruler', 'tag-outline'];

function Input({ label, value, numeric, onChange, theme }: { label: string; value: string; numeric: boolean; onChange: (value: string) => void; theme: 'light' | 'dark' }) {
  const x = colours[theme];
  const [typed, setTyped] = useState<string | null>(null);
  return <View style={s.field}>
    <Text style={[s.label, { color: x.small }]}>{label}</Text>
    <TextInput value={typed ?? value} placeholder={label} placeholderTextColor={x.hint} accessibilityLabel={label} keyboardType={numeric ? 'numeric' : 'default'}
      onFocus={() => setTyped(value)} onBlur={() => setTyped(null)} onChangeText={next => { const clean = numeric ? next.replace(/[^\d.]/g, '') : next; setTyped(clean); onChange(clean); }}
      style={[s.input, { backgroundColor: x.field, borderColor: x.fieldLine, color: x.fieldText }]} />
  </View>;
}

export default function FilterPanel({ panel, properties, theme, t, actions }: Props) {
  const x = colours[theme], c = palettes[theme];
  const lists = filterLists(properties);

  return <View style={[s.panel, { backgroundImage: x.panel, backgroundColor: c.card, borderColor: x.line, boxShadow: c.shadow }]}>
    <View style={s.head}>
      <View style={[s.headIcon, { backgroundImage: x.on, backgroundColor: c.violet }]}><MaterialCommunityIcons name="tune-variant" size={20} color="#FFFFFF" /></View>
      <View style={s.headText}><Text style={[s.title, { color: x.title }]}>{panel.title}</Text><Text style={[s.summary, { color: x.small }]}>{panel.summary}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel={panel.close} onPress={actions.close} style={[s.close, { backgroundColor: x.soft }]}><Feather name="x" size={18} color={x.softText} /></Pressable>
    </View>
    {panel.groups.map((group, i) => <View key={group.title} style={[s.group, { backgroundColor: x.group, borderColor: x.groupLine }]}>
      <View style={s.groupHead}><View style={[s.groupIcon, { backgroundColor: x.soft }]}><MaterialCommunityIcons name={groupIcons[i] || 'circle-outline'} size={17} color={x.softText} /></View><Text style={[s.groupTitle, { color: x.title }]}>{group.title}</Text></View>
      {group.chips.length > 0 && <View style={s.chips}>{group.chips.map(chip => <Pressable key={chip.index} accessibilityRole="button" accessibilityState={{ selected: chip.on }} onPress={() => actions.chip(chip.index)}
        style={[s.chip, chip.on ? { backgroundImage: x.on, backgroundColor: c.violet, borderColor: 'transparent' } : { backgroundColor: x.field, borderColor: x.fieldLine }]}>
        {chip.on && <Feather name="check" size={14} color="#FFFFFF" />}<Text style={[s.chipText, { color: chip.on ? '#FFFFFF' : x.chipText }]}>{chip.label}</Text></Pressable>)}</View>}
      {group.fields.length > 0 && <View style={group.pair ? s.pair : s.grid}>{group.fields.map(item => <View key={item.label} style={group.pair && s.half}>
        {item.kind === 'input' ? <Input label={item.label} value={item.value} numeric={item.numeric} theme={theme} onChange={value => actions.type(item.index, value)} />
          : <Select label={item.label} theme={theme} radius={999} value={item.value} look={{ label: x.small, field: x.field, line: x.fieldLine, text: x.chipText }}
            options={['Any', ...(lists[item.index] || [])].map(name => ({ value: t(name), label: t(name) }))}
            onChange={value => actions.choose(item.index, Math.max(0, ['Any', ...lists[item.index]].findIndex(name => t(name) === value)))} />}
      </View>)}</View>}
    </View>)}
    <View style={s.actions}>
      <Pressable accessibilityRole="button" onPress={actions.clear} style={[s.clear, { backgroundColor: x.clear, borderColor: x.clearLine }]}><Feather name="rotate-ccw" size={16} color={x.clearText} /><Text style={[s.clearText, { color: x.clearText }]}>{panel.clear}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={actions.apply} style={[s.apply, { backgroundImage: x.on, backgroundColor: c.violet }]}><Text style={s.applyText}>{panel.apply}</Text></Pressable>
    </View>
  </View>;
}

const s = StyleSheet.create({
  panel: { marginTop: -8, marginBottom: 12, padding: 14, gap: 12, borderWidth: 1, borderRadius: 24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 2, paddingBottom: 4 },
  headIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  headText: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontFamily: font, fontSize: 16.8, fontWeight: '800' },
  summary: { fontFamily: font, fontSize: 12 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  group: { padding: 13, gap: 11, borderWidth: 1, borderRadius: 18 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  groupIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontFamily: font, fontSize: 14.4, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 14, borderWidth: 1.5, borderRadius: 999 },
  chipText: { fontFamily: font, fontSize: 12.8, fontWeight: '600' },
  grid: { gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minWidth: 0 },
  field: { gap: 5 },
  label: { fontFamily: font, fontSize: 11.5, fontWeight: '600' },
  input: { minHeight: 42, paddingVertical: 0, paddingHorizontal: 15, borderWidth: 1.5, borderRadius: 999, fontFamily: font, fontSize: 13.6 },
  actions: { flexDirection: 'row', gap: 10 },
  clear: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 48, borderWidth: 1.5, borderRadius: 999 },
  clearText: { fontFamily: font, fontSize: 14, fontWeight: '700' },
  apply: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 999 },
  applyText: { fontFamily: font, fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
