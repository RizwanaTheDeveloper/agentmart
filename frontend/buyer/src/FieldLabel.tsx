import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, themed } from './theme';

// A form label with a small round icon, above each box of the record search forms.
export default function FieldLabel({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return <View style={st.row}>
    <View style={st.dot}><Ionicons name={icon} size={14} color={colors.green} /></View>
    <Text style={st.text}>{text}</Text>
  </View>;
}

const st = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  text: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.ink },
}));
