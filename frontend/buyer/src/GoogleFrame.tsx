import { t } from './i18n';
import { colors } from './palette';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

// Android and iOS (the web uses GoogleFrame.web.tsx). The embed is opened inside a small page, as an iframe, the same way a browser shows it;
// opened on its own inside a WebView it stays blank. Touches pass through to the pins and ring laid over it.
// onReady: called once Google's map inside has loaded (plus a moment for its tiles to paint), so a previous map can be removed without a blank flash.
export default function GoogleFrame({ url, onReady }: { url: string; onReady?: () => void }) {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#EDE3F1}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${url}" allowfullscreen referrerpolicy="no-referrer-when-downgrade" onload="setTimeout(function(){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('ready')},400)"></iframe></body></html>`;
  return <WebView source={{ html, baseUrl: 'https://localhost/' }} pointerEvents="none" scrollEnabled={false} javaScriptEnabled domStorageEnabled
    originWhitelist={['*']} setSupportMultipleWindows={false} accessibilityLabel={t('Google Map of the property')} style={[StyleSheet.absoluteFill, { backgroundColor: colors.soft }]}
    onMessage={event => { if (event.nativeEvent.data === 'ready') onReady?.(); }} />;
}
