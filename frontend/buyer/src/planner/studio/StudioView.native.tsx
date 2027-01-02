import { useMemo, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { normalizeDoc } from '../model';
import { studioDocument } from './document';
import { load3d, type StudioViewProps } from './StudioView.web';

// The 2D editor in a WebView (Android and iOS). It loads no web pages: only its own HTML.
export default function StudioView({ doc, channel, mode = '2d', vastu, onChange, onError }: StudioViewProps) {
  const browser = useRef<WebView<object>>(null);
  const html = useMemo(() => studioDocument(channel), [channel]);
  const first = useRef({ doc, mode, vastu });
  return <WebView<object> ref={browser} source={{ html }} style={{ flex: 1, backgroundColor: '#F4F2FA' }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled={false} allowFileAccess={false} mixedContentMode="never" setSupportMultipleWindows={false}
    scrollEnabled={false} bounces={false} overScrollMode="never" textZoom={100} setBuiltInZoomControls={false} setDisplayZoomControls={false} scalesPageToFit={false}
    onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url.startsWith('about:blank#')}
    onError={() => onError('The plan editor could not load. Go back and try again.')}
    onMessage={event => {
      try {
        const message = JSON.parse(event.nativeEvent.data);
        if (message.channel !== channel) return;
        if (message.type === 'ready') browser.current?.injectJavaScript(`window.studioReceive(${JSON.stringify({ channel, type: 'load', doc: first.current.doc, mode: first.current.mode, vastu: first.current.vastu }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')});true;`);
        else if (message.type === 'need3d') load3d().then(code => browser.current?.injectJavaScript(`${code}\n;true;`), () => onError('The 3D view could not load.'));
        else if (message.type === 'change') { const d = normalizeDoc(message.doc); if (d) onChange(d); }
      } catch { /* Ignore malformed messages. */ }
    }} />;
}
