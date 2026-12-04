import { createElement } from 'react';

// Web: Google's map embed as an iframe filling the map box. Clicks pass through to the pins and ring laid over it.
export default function GoogleFrame({ url }: { url: string }) {
  return createElement('iframe' as never, { title: 'Google Map of the property', src: url, style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', border: 0, pointerEvents: 'none' }, referrerPolicy: 'no-referrer-when-downgrade' } as never);
}
