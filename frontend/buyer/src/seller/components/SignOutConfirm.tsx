// The "Sign out of Seller Studio?" box (SignOutDialog in seller/app/seller-settings.tsx).
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { font, palettes } from '../lib/theme';

type Props = { theme: 'light' | 'dark'; t: (text: string) => string; onCancel: () => void; onConfirm: () => void };

const colours = {
  light: { card: '#FFFFFF', icon: '#FBEAEA', iconInk: '#B3261E', danger: '#B3261E', cancel: '#EFF4F5' },
  dark: { card: '#251D2D', icon: '#3A2326', iconInk: '#F2867D', danger: '#D9534A', cancel: '#33243D' },
};

export default function SignOutConfirm({ theme, t, onCancel, onConfirm }: Props) {
  const c = palettes[theme], x = colours[theme];
  return <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
    <View style={s.scrim}>
      <Pressable accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={onCancel} />
      <View style={[s.card, { backgroundColor: x.card }]}>
        <View style={[s.icon, { backgroundColor: x.icon }]}><Feather name="log-out" size={26} color={x.iconInk} /></View>
        <Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>{t('Sign out of Seller Studio?')}</Text>
        <Text style={[s.text, { color: c.muted }]}>{t('You will need to sign in again to manage your properties and enquiries.')}</Text>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" onPress={onConfirm} style={[s.button, { backgroundColor: x.danger }]}><Text style={[s.buttonText, { color: '#FFFFFF' }]}>{t('Sign out')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={onCancel} style={[s.button, { backgroundColor: x.cancel }]}><Text style={[s.buttonText, { color: c.ink }]}>{t('Cancel')}</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(16,27,32,0.5)' },
  card: { width: '100%', maxWidth: 360, alignItems: 'center', paddingTop: 28, paddingHorizontal: 22, paddingBottom: 20, borderRadius: 24, boxShadow: '0 24px 60px rgba(12,28,33,0.28)' },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title: { fontFamily: font, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  text: { fontFamily: font, fontSize: 15, lineHeight: 22.5, textAlign: 'center', marginTop: 8, marginHorizontal: 4 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
  button: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: font, fontSize: 16, fontWeight: '600' },
});
