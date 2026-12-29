import { t } from './i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { createElement } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';

// Web: the browser's own video player.
export default function VideoPlayerModal({ url, title, onClose }: { url: string | null; title: string; onClose: () => void }) {
  return <Modal visible={!!url} animationType="fade" onRequestClose={onClose} transparent>
    <View style={st.screen}>
      <View style={st.bar}><Text numberOfLines={1} style={st.title}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Close video')} onPress={onClose} style={{ padding: 8 }}><Ionicons name="close" size={28} color="#fff" /></Pressable></View>
      {url ? createElement('video' as never, { src: url, controls: true, autoPlay: true, playsInline: true, style: { flex: 1, minHeight: 0, width: '100%', background: '#000', objectFit: 'contain' } } as never) : null}
    </View>
  </Modal>;
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  title: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
});
