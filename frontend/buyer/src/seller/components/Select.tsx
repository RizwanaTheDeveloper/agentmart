// A dropdown in place of the web pages' <select>: the field, and a list in a popup.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { font, palettes } from '../lib/theme';

export const inputColors = {
  light: { field: '#616E7D', input: '#FFFFFF', text: '#2E2945', line: '#EDE3F1', icon: '#716B82' },
  dark: { field: '#939EAB', input: '#201826', text: '#F5EFFA', line: '#46364F', icon: '#828C97' },
};
type Props = { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; theme: 'light' | 'dark'; radius?: number; look?: { label: string; field: string; line: string; text: string } };

export default function Select({ label, value, options, onChange, theme, radius = 10, look }: Props) {
  const c = palettes[theme], x = inputColors[theme];
  const [open, setOpen] = useState(false);
  return <View style={[s.field, look && { gap: 5 }]}>
    <Text style={[s.label, { color: x.field }, look && [s.smallLabel, { color: look.label }]]}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={[s.box, { backgroundColor: x.input, borderColor: x.line, borderRadius: radius }, look && [s.smallBox, { backgroundColor: look.field, borderColor: look.line }]]}>
      <Text style={[s.text, { color: x.text }, look && [s.smallText, { color: look.text }]]}>{options.find(o => o.value === value)?.label ?? value}</Text><Feather name="chevron-down" size={look ? 15 : 16} color={look?.text ?? x.icon} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityLabel="Close" style={s.scrim} onPress={() => setOpen(false)}>
        <View style={[s.sheet, { backgroundColor: c.card }]}><ScrollView>{options.map(o => <Pressable key={o.value} accessibilityRole="button" onPress={() => { onChange(o.value); setOpen(false); }} style={s.option}>
          <Text style={[s.text, { color: o.value === value ? c.violet : c.ink, fontWeight: o.value === value ? '700' : '400' }]}>{o.label}</Text>
        </Pressable>)}</ScrollView></View>
      </Pressable>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  field: { gap: 6 },
  smallLabel: { fontSize: 11.5, fontWeight: '600' },
  smallBox: { minHeight: 42, paddingVertical: 8, paddingHorizontal: 15, borderWidth: 1.5 },
  smallText: { fontSize: 13.6, fontWeight: '600' },
  label: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1 },
  text: { fontFamily: font, fontSize: 16, flexShrink: 1 },
  scrim: { flex: 1, justifyContent: 'center', padding: 32, backgroundColor: 'rgba(19,30,42,0.48)' },
  sheet: { maxHeight: '75%', borderRadius: 15, paddingVertical: 8 },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
});
