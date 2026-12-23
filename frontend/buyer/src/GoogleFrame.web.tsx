import { createElement } from 'react';

// Web: Google's map embed as an iframe filling the map box. Clicks pass through to the pins and ring laid over it.
// onReady: called once the map has loaded (plus a moment for its tiles to paint), so a previous map can be removed without a blank flash.
export default function GoogleFrame({ url, onReady }: { url: string; onReady?: () => void }) {
  return createElement('iframe' as never, { title: 'Google Map of the property', src: url, onLoad: () => setTimeout(() => onReady?.(), 400), style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', border: 0, pointerEvents: 'none' }, referrerPolicy: 'no-referrer-when-downgrade' } as never);
}
