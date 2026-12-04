import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

// Android and iOS (the web uses GoogleFrame.web.tsx). The embed is opened inside a small page, as an iframe, the same way a browser shows it;
// opened on its own inside a WebView it stays blank. Touches pass through to the pins and ring laid over it.
export default function GoogleFrame({ url }: { url: string }) {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#e8eaed}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${url}" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe></body></html>`;
  return <WebView source={{ html, baseUrl: 'https://localhost/' }} pointerEvents="none" scrollEnabled={false} javaScriptEnabled domStorageEnabled
    originWhitelist={['*']} setSupportMultipleWindows={false} accessibilityLabel="Google Map of the property" style={[StyleSheet.absoluteFill, { backgroundColor: '#e8eaed' }]} />;
}
