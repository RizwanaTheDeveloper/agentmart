// Asks the buyer before a paid feature spends coins from the wallet. The message comes from the server and names the cost.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { colors, gradients, themed } from './theme';

export default function CoinConfirm({ message, onConfirm, onCancel }: { message: string | null; onConfirm: () => void; onCancel: () => void }) {
  return <Modal transparent animationType="fade" visible={!!message} onRequestClose={onCancel}>
    <View style={s.backdrop}>
      <View style={s.box} accessibilityViewIsModal>
        <View style={s.badge}><Ionicons name="wallet-outline" size={26} color={colors.green} /></View>
        <Text accessibilityRole="header" style={s.title}>Use coins?</Text>
        <Text style={s.text}>{message}</Text>
        <Pressable accessibilityRole="button" onPress={onConfirm} style={({ pressed }) => [s.ok, pressed && s.pressed]}>
          <Text style={s.okText}>Yes, spend coins</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={s.cancel}>
          <Text style={s.cancelText}>Not now</Text>
        </Pressable>
      </View>
    </View>
  </Modal>;
}

const s = themed(() => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  // A soft, rounded card with the wallet badge on top and centred text.
  box: { width: '100%', maxWidth: 340, borderRadius: 24, backgroundColor: colors.surface, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 16, alignItems: 'center', gap: 8, boxShadow: '0 18px 40px -14px rgba(15,23,42,0.35)' },
  badge: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  text: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 10 },
  // Full-width gradient button, with a secondary text button beneath it.
  ok: { alignSelf: 'stretch', backgroundColor: colors.green, backgroundImage: gradients.primary, borderRadius: 14, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
  okText: { color: 'white', fontSize: 15, fontWeight: '700' },
  cancel: { alignSelf: 'stretch', minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
}));
