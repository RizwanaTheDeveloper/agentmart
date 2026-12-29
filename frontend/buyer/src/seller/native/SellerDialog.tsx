// Seller Studio's pop-up sheet (the Modal of seller/app/ui.tsx): a gradient title bar over the content.
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { font } from '../modules/theme';

export const dialogColours = {
  light: { sheet: '#FBF8FF', head: 'linear-gradient(105deg, #6534DC, #C923C3)', text: '#758290', quiet: '#EFE7FB', quietLine: '#EDE3F1', quietText: '#6534DC', danger: '#A0473A' },
  dark: { sheet: '#251D2D', head: 'linear-gradient(105deg, #7445BA, #A83CA4)', text: '#BCACC8', quiet: '#37264B', quietLine: '#46364F', quietText: '#D7C1F2', danger: '#A0473A' },
};

export default function SellerDialog({ title, theme, onClose, children }: { title: string; theme: 'light' | 'dark'; onClose: () => void; children: ReactNode }) {
  const x = dialogColours[theme];
  const insets = useSafeAreaInsets();
  return <Modal visible transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={s.scrim}>
      <Pressable accessibilityLabel="Close dialog" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[s.sheet, { backgroundColor: x.sheet, maxHeight: '92%' }]}>
        <View style={[s.head, { backgroundImage: x.head, backgroundColor: '#6534DC' }]}>
          <View style={s.titles}><Text style={s.kicker}>SELLER STUDIO</Text><Text accessibilityRole="header" style={s.title}>{title}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={onClose} style={s.close}><Feather name="x" size={22} color="#FFFFFF" /></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, { paddingBottom: insets.bottom }]}>{children}</ScrollView>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(19,30,42,0.48)' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 22, paddingHorizontal: 28 },
  titles: { flex: 1, gap: 2 },
  kicker: { fontFamily: font, fontSize: 10.4, color: 'rgba(255,255,255,0.8)', letterSpacing: 1 },
  title: { fontFamily: font, fontSize: 21.6, lineHeight: 30, fontWeight: '700', color: '#FFFFFF' },
  close: { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingTop: 16, paddingHorizontal: 16 },
});
