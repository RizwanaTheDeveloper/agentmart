// Seller Studio's Profile page in React Native. It follows seller/app/studio.tsx (page === 'Profile').
// Sign out, account switching and saving the photo are still done by Seller Studio, so they behave as before.
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { pickPhoto } from '../lib/pick-photo';
import { font, palettes } from '../lib/theme';

type Props = {
  name: string; email: string; photo: string; photoError: string; theme: 'light' | 'dark'; language: string;
  onPhoto: (dataUrl: string) => void; onRemovePhoto: () => void; onSwitch: () => void; onSignOut: () => void;
};

// Colours only this page uses.
const extra = {
  light: { avatar: '#EDE2FF', avatarText: '#6534DC', ring: '#FFFFFF', chip: '#EFE7FB', chipText: '#716B82', chipIcon: '#6534DC', out: '#FCE8EE', outText: '#AA354D' },
  dark: { avatar: '#3B2B58', avatarText: '#B894F6', ring: '#251D2D', chip: '#37264B', chipText: '#BCACC8', chipIcon: '#B894F6', out: '#452432', outText: '#EF9BAE' },
};

export default function ProfileScreen({ name, email, photo, photoError, theme, language, onPhoto, onRemovePhoto, onSwitch, onSignOut }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [error, setError] = useState('');

  async function choose() {
    try {
      setError('');
      const photo = await pickPhoto();
      if (photo) onPhoto(photo);
    } catch { setError(t('Could not use that photo. Try another one.')); }
  }

  return <ScrollView style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.cover, { backgroundImage: c.fill, backgroundColor: c.violet }]}>
        <View style={s.bubbleLarge} /><View style={s.bubbleSmall} />
        <Ionicons name="sparkles" size={20} color="#FFE98A" style={s.sparkle} />
        <Ionicons name="heart" size={16} color="#FFC4E1" style={s.heart} />
        <Text style={s.title}>{t('Your profile')}</Text>
      </View>
      <View style={s.body}>
        <View style={s.photo}>
          <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Change profile photo' : 'Add a profile photo'} onPress={() => void choose()} style={[s.avatar, { backgroundColor: x.avatar, boxShadow: `0 0 0 5px ${x.ring}, 0 14px 22px -8px rgba(101,52,220,0.6)` }]}>
            {photo ? <Image source={{ uri: photo }} style={s.image} /> : <Text style={[s.initial, { color: x.avatarText }]}>{(name || 'S').slice(0, 1).toUpperCase()}</Text>}
            <View style={s.camera}><Feather name="camera" size={13} color="#FFFFFF" /></View>
          </Pressable>
          {!!photo && <Pressable accessibilityRole="button" onPress={onRemovePhoto}><Text style={[s.remove, { color: c.muted }]}>{t('Remove')}</Text></Pressable>}
          {!!(error || photoError) && <Text style={[s.remove, { color: x.outText }]}>{error || photoError}</Text>}
        </View>
        <View style={s.details}>
          <Text style={[s.name, { color: c.ink }]}>{name}</Text>
          <View style={[s.chip, { backgroundColor: x.chip }]}><Feather name="mail" size={15} color={x.chipIcon} /><Text numberOfLines={1} style={[s.email, { color: x.chipText }]}>{email}</Text></View>
        </View>
        <Pressable accessibilityRole="button" onPress={onSwitch} style={[s.button, { backgroundImage: c.fill, backgroundColor: c.violet, boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' }]}>
          <Feather name="repeat" size={19} color="#FFFFFF" /><Text style={[s.buttonText, { color: '#FFFFFF' }]}>{t('Switch to Buyer account')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSignOut} style={[s.button, { backgroundColor: x.out }]}>
          <Feather name="log-out" size={19} color={x.outText} /><Text style={[s.buttonText, { color: x.outText }]}>{t('Sign out')}</Text>
        </Pressable>
      </View>
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  card: { borderWidth: 1, borderRadius: 30, overflow: 'hidden' },
  cover: { height: 132, overflow: 'hidden' },
  bubbleLarge: { position: 'absolute', top: -60, right: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.14)' },
  bubbleSmall: { position: 'absolute', bottom: -40, left: 70, width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.14)' },
  sparkle: { position: 'absolute', right: 34, top: 82 },
  heart: { position: 'absolute', left: 34, top: 90 },
  title: { fontFamily: font, color: '#FFFFFF', fontSize: 20, fontWeight: '700', lineHeight: 28, textAlign: 'center', paddingTop: 20, paddingHorizontal: 60 },
  body: { paddingTop: 18, paddingHorizontal: 18, paddingBottom: 20, gap: 14 },
  photo: { marginTop: -66, alignItems: 'center', gap: 4 },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
  image: { width: 92, height: 92, borderRadius: 46 },
  initial: { fontFamily: font, fontSize: 40, fontWeight: '700' },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: '#6534DC', alignItems: 'center', justifyContent: 'center' },
  remove: { fontFamily: font, fontSize: 12 },
  details: { alignItems: 'center', gap: 8, marginBottom: 8 },
  name: { fontFamily: font, fontSize: 21, fontWeight: '700', lineHeight: 28, textAlign: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, maxWidth: '100%' },
  email: { fontFamily: font, fontSize: 14, lineHeight: 19, flexShrink: 1 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999 },
  buttonText: { fontFamily: font, fontSize: 15, fontWeight: '700' },
});
