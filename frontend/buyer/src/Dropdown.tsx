import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, styles as s } from './theme';

export type Option = { label: string; value: string };

// A labelled drop-down: tap the field, choose one option from the list. Works the same on web, Android and iOS.
export default function Dropdown({ title, options, value, onChange, inline }: { title: string; options: Option[]; value: string; onChange: (next: string) => void; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const current = options.find(option => option.value === value);
  const choose = (next: string) => { setOpen(false); if (next !== value) onChange(next); };
  return <View style={[st.wrap, inline && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '24%', minWidth: 0, overflow: 'hidden' }]}>
    <Text numberOfLines={1} style={[s.filterLabel, { fontSize: inline ? 11 : 12, marginBottom: 3 }]}>{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${current?.label ?? value}. Change`} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={st.field}>
      <Text numberOfLines={1} style={st.value}>{current?.label ?? value}</Text>
      <Ionicons name="chevron-down" size={18} color={colors.muted} />
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityLabel="Close list" style={st.backdrop} onPress={() => setOpen(false)}>
        <Pressable accessible={false} style={st.sheet}>
          <Text style={st.sheetTitle}>{title}</Text>
          <ScrollView>
            {options.map(option => {
              const selected = option.value === value;
              return <Pressable key={option.value} accessibilityRole="menuitem" accessibilityState={{ selected }} onPress={() => choose(option.value)} style={[st.option, selected && st.optionOn]}>
                <Text style={[st.optionText, selected && st.optionTextOn]}>{option.label}</Text>
                {selected && <Ionicons name="checkmark" size={20} color={colors.green} />}
              </Pressable>;
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  </View>;
}

const st = StyleSheet.create({
  wrap: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 38, paddingHorizontal: 10, backgroundColor: 'white', borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  value: { flex: 1, fontSize: 14, color: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(7,23,71,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 420, maxHeight: '70%', backgroundColor: 'white', borderRadius: 16, paddingVertical: 8, overflow: 'hidden' },
  sheetTitle: { color: colors.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.5, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, paddingHorizontal: 18 },
  optionOn: { backgroundColor: colors.soft },
  optionText: { flex: 1, fontSize: 16, color: colors.ink },
  optionTextOn: { color: colors.green, fontWeight: '700' },
});
