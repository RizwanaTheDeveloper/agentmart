import { useEffect, useMemo, useRef } from 'react';
import { normalizeDoc, type PlanDoc } from '../model';
import { studioDocument } from './document';

export type StudioViewProps = { doc: PlanDoc; channel: string; mode?: '2d' | '3d'; vastu?: boolean; onChange: (doc: PlanDoc) => void; onError: (message: string) => void };
// three.js and the models (about 1.5 MB) are fetched only when the person first opens 3D.
export const load3d = () => import('./studio3d.json').then(m => (m.default ?? m).js as string);

// The 2D editor in a sandboxed iframe (web). The document is sent once the editor says it is ready.
export default function StudioView({ doc, channel, mode = '2d', vastu, onChange, onError }: StudioViewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => studioDocument(channel), [channel]);
  const first = useRef({ doc, mode, vastu }), latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; }, [onChange]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.channel !== channel) return;
      if (event.data.type === 'ready') frame.current?.contentWindow?.postMessage({ channel, type: 'load', doc: first.current.doc, mode: first.current.mode, vastu: first.current.vastu }, '*');
      else if (event.data.type === 'need3d') load3d().then(code => frame.current?.contentWindow?.postMessage({ channel, type: 'code3d', code }, '*'), () => onError('The 3D view could not load.'));
      else if (event.data.type === 'change') { const d = normalizeDoc(event.data.doc); if (d) latest.current(d); else onError('The editor sent a plan that could not be read.'); }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [channel, onError]);
  return <iframe ref={frame} title="House plan editor" srcDoc={html} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%', flex: 1, minHeight: 0, background: '#F4F2FA' }} />;
}
