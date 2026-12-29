import { t } from './i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { AppText as Text } from './AppText';

// Plays a property video full screen. Phones play it through the built-in HTML5 player inside a WebView (no extra native module).
export default function VideoPlayerModal({ url, title, onClose }: { url: string | null; title: string; onClose: () => void }) {
  const html = url ? `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%;object-fit:contain}</style></head><body><video src="${url.replace(/"/g, '')}" controls autoplay playsinline></video></body></html>` : '';
  return <Modal visible={!!url} animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
    <View style={st.screen}>
      <View style={st.bar}><Text numberOfLines={1} style={st.title}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Close video')} onPress={onClose} style={{ padding: 8 }}><Ionicons name="close" size={28} color="#fff" /></Pressable></View>
      {url ? <WebView source={{ html }} originWhitelist={['*']} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} style={{ flex: 1, backgroundColor: '#000' }} /> : null}
    </View>
  </Modal>;
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 36, paddingBottom: 8 },
  title: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
});
