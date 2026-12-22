import { useEffect, useMemo, useRef } from 'react';
import type { PlanDoc } from '../model';
import { studioDocument } from './document';
import { load3d } from './StudioView.web';

// The information printed on the share picture, beside the plan drawings.
export type CardInfo = { title: string; subtitle: string; facts: [string, string][]; note?: string };
export type DesignCardProps = { doc: PlanDoc; info: CardInfo; channel: string; onImage: (dataUrl: string) => void; onError: (message: string) => void };

// Makes the share picture (logo, 3D view, 2D plans) in a hidden studio page (web: a sandboxed iframe, kept 4 px on screen so
// the browser does not pause it). It answers once, with a JPEG data URL.
export default function DesignCard({ doc, info, channel, onImage, onError }: DesignCardProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => studioDocument(channel), [channel]);
  const first = useRef({ doc, info }), done = useRef({ onImage, onError });
  useEffect(() => { done.current = { onImage, onError }; }, [onImage, onError]);
  useEffect(() => {
    const post = (m: object) => frame.current?.contentWindow?.postMessage({ channel, ...m }, '*');
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.channel !== channel) return;
      const t = event.data.type;
      if (t === 'ready') post({ type: 'card', doc: first.current.doc, info: first.current.info });
      else if (t === 'need3d') load3d().then(code => post({ type: 'code3d', code }), () => done.current.onError('The picture could not be made.'));
      else if (t === 'card' && typeof event.data.image === 'string') done.current.onImage(event.data.image);
      else if (t === 'cardError') done.current.onError(String(event.data.message || 'The picture could not be made.'));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [channel]);
  return <iframe ref={frame} title="Preparing the share picture" aria-hidden srcDoc={html} sandbox="allow-scripts" style={{ position: 'fixed', right: 0, bottom: 0, width: 4, height: 4, border: 0, opacity: 0.01, pointerEvents: 'none' }} />;
}
