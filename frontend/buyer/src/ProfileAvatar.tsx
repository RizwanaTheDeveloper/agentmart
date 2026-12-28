import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { useProfilePhoto } from './profile-photo';
import { colors, themed } from './theme';

// The buyer's picture, or their first initial. Tapping it opens the photo gallery; a small camera badge shows it can be changed.
export function ProfileAvatar({ userId, name, size = 56, backgroundColor, textColor }: { userId?: string; name: string; size?: number; backgroundColor?: string; textColor?: string }) {
  const photo = useProfilePhoto(userId);
  const radius = size / 2, badge = Math.max(20, Math.round(size * 0.36));
  return <View style={s.wrap}>
    <Pressable accessibilityRole="button" accessibilityLabel={photo.uri ? t('Change profile photo') : t('Add a profile photo')} disabled={!userId || photo.busy} onPress={() => void photo.pick()} style={{ width: size, height: size }}>
      <View style={[s.circle, { width: size, height: size, borderRadius: radius, backgroundColor: backgroundColor || colors.soft }]}>
        {photo.uri ? <Image source={{ uri: photo.uri }} accessibilityLabel={t('Your profile photo')} style={{ width: size, height: size }} resizeMode="cover" /> : <Text style={[s.initial, { fontSize: size * 0.43, color: textColor || colors.green }]}>{(name || '?').slice(0, 1).toUpperCase()}</Text>}
        {photo.busy && <View style={s.busy}><ActivityIndicator color="white" /></View>}
      </View>
      <View style={[s.camera, { width: badge, height: badge, borderRadius: badge / 2 }]}><Ionicons name="camera" size={Math.round(badge * 0.58)} color="white" /></View>
    </Pressable>
    {!!photo.uri && !photo.busy && <Pressable accessibilityRole="button" accessibilityLabel={t('Remove profile photo')} onPress={() => void photo.remove()} hitSlop={8}><Text style={s.remove}>{t('Remove')}</Text></Pressable>}
    {!!photo.error && <Text accessibilityRole="alert" style={s.error}>{photo.error}</Text>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  wrap: { alignItems: 'center', gap: 4 },
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initial: { fontWeight: '700' },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  camera: { position: 'absolute', right: -2, bottom: -2, backgroundColor: colors.fill, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  remove: { fontSize: 12, color: colors.muted, textDecorationLine: 'underline' },
  error: { fontSize: 12, color: colors.danger, maxWidth: 140, textAlign: 'center' },
}));
