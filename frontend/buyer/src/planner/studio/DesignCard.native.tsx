import { useMemo, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { studioDocument } from './document';
import type { DesignCardProps } from './DesignCard.web';
import { load3d } from './StudioView.web';

export type { CardInfo, DesignCardProps } from './DesignCard.web';

// The share picture made in a tiny, almost invisible WebView (Android and iOS). See DesignCard.web.tsx.
export default function DesignCard({ doc, info, channel, onImage, onError }: DesignCardProps) {
  const browser = useRef<WebView<object>>(null);
  const html = useMemo(() => studioDocument(channel), [channel]);
  const first = useRef({ doc, info });
  const json = (m: object) => JSON.stringify({ channel, ...m }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return <WebView<object> ref={browser} source={{ html }} style={{ position: 'absolute', left: 0, bottom: 0, width: 4, height: 4, opacity: 0.01 }} pointerEvents="none"
    originWhitelist={['*']} javaScriptEnabled domStorageEnabled={false} allowFileAccess={false} mixedContentMode="never" setSupportMultipleWindows={false}
    onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url.startsWith('about:blank#')}
    onError={() => onError('The picture could not be made.')}
    onMessage={event => {
      try {
        const m = JSON.parse(event.nativeEvent.data);
        if (m.channel !== channel) return;
        if (m.type === 'ready') browser.current?.injectJavaScript(`window.studioReceive(${json({ type: 'card', doc: first.current.doc, info: first.current.info })});true;`);
        else if (m.type === 'need3d') load3d().then(code => browser.current?.injectJavaScript(`${code}\n;true;`), () => onError('The picture could not be made.'));
        else if (m.type === 'card' && typeof m.image === 'string') onImage(m.image);
        else if (m.type === 'cardError') onError(String(m.message || 'The picture could not be made.'));
      } catch { /* Ignore malformed messages. */ }
    }} />;
}
