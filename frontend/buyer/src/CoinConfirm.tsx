// Asks the buyer before a paid feature spends coins from the wallet. The message comes from the server and names the cost.
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, gradients, themed } from './theme';

export default function CoinConfirm({ message, onConfirm, onCancel }: { message: string | null; onConfirm: () => void; onCancel: () => void }) {
  return <Modal transparent animationType="fade" visible={!!message} onRequestClose={onCancel}>
    <View style={s.backdrop}>
      <View style={s.box} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={s.title}>Use coins?</Text>
        <Text style={s.text}>{message}</Text>
        <View style={s.row}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={s.cancel}><Text style={s.cancelText}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={onConfirm} style={s.ok}><Text style={s.okText}>Yes, spend coins</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

const s = themed(() => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  box: { width: '100%', maxWidth: 420, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 22, gap: 14 },
  title: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  row: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' },
  cancel: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  cancelText: { color: colors.green, fontSize: 15, fontWeight: '500' },
  ok: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderRadius: 10, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  okText: { color: 'white', fontSize: 15, fontWeight: '600' },
}));
