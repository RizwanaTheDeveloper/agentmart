'use dom';
// Seller Studio's own React screens and CSS, built by the same Expo project as the Buyer app.
import { setBridge, type BridgeRequest, type BridgeResponse } from './seller-dom-env';
import { useEffect, useRef, useState, type Ref } from 'react';
import { reportSlot } from './slot-reporter';
import { useDOMImperativeHandle, type DOMImperativeFactory } from 'expo/dom';
// Same order as seller/app/layout.tsx.
import '../../../../seller/app/seller.css';
import '../../../../seller/app/redesign.css';
import '../../../../seller/app/seller-settings.css';
import '../../../../seller/app/property-toolbar.css';
import '../../../../seller/app/dark-theme.generated.css';
import '../../../../seller/app/dark-theme.css';
import '../../../../seller/app/reference-theme.css';
import '../../../../seller/app/seller-assistant.css';
import '../../../../seller/app/editor-modern.css';
import '../../../../seller/app/calculators.css';
import '../../../../seller/app/seller-ad.css';
import '../../../../seller/app/cute-pages.css';
import Appearance from '../../../../seller/app/appearance';
import Studio from '../../../../seller/app/studio';

// The app draws the side menu and its shade itself, so the page's copy stays unseen (it still takes the app's presses).
// Where the page covers the app's bars (a dialog, Airaa, a chat), the app draws nothing and the page's own show.
const hideWebMenu = 'body:not(:has(dialog[open], .sa-panel, .chat-page)) :is(.sidebar, .scrim) { opacity: 0 !important; box-shadow: none !important; transition: none !important; } body:not(:has(dialog[open], .sa-panel, .chat-page)) .sa-fab { opacity: 0 !important; pointer-events: none !important; }'
  // The page's own "Opening your seller workspace…" is never seen: the app shows Overview until the records are there.
  + ' .workspace-page > .loading { visibility: hidden !important; }';

export interface SellerDomHandle extends DOMImperativeFactory {
  run: (...args: any[]) => void;
}

type Props = {
  ref?: Ref<SellerDomHandle>;
  voice: boolean;
  speak: boolean;
  openLink: (url: string) => Promise<void>;
  token: string;
  origin: string;
  request: (request: BridgeRequest) => Promise<BridgeResponse>;
  onSellerMessage: (message: string) => Promise<void>;
  dom?: import('expo/dom').DOMProps;
};

export default function SellerDomApp({ ref, token, origin, voice, speak, request, onSellerMessage, openLink }: Props) {
  const [ready, setReady] = useState(false);
  // The app answers the page (voice, coins, back gesture) by running a short script here, as it does in the WebView.
  useDOMImperativeHandle(ref!, () => ({ run: (script: any) => { (0, eval)(String(script)); } }), []);
  // Maps, adverts, portals, phone and mail links open in the phone's own apps, not over Seller Studio.
  useEffect(() => {
    const external = (url: string) => /^(https?:|tel:|mailto:)/i.test(url);
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      const url = link?.getAttribute('href') || '';
      if (!external(url)) return;
      event.preventDefault();
      void openLink(url);
    };
    const open = window.open;
    window.open = (url, ...rest) => {
      if (!url || !external(String(url))) return open.call(window, url, ...rest);
      void openLink(String(url));
      return null;
    };
    document.addEventListener('click', click, true);
    return () => { document.removeEventListener('click', click, true); window.open = open; };
  }, [openLink]);
  useEffect(() => {
    const page = window as any;
    setBridge(request);
    page.__AGENTMART_TOKEN__ = token;
    page.__AGENTMART_VOICE__ = voice;
    page.__AGENTMART_SPEAK__ = speak;
    page.dispatchEvent(new Event('agentmart:token'));
    // Seller Studio reports to the app with window.ReactNativeWebView.postMessage; pass its messages on
    // and leave Expo's own messages alone.
    const host = page.ReactNativeWebView;
    if (host && !host.sellerWrapped) {
      const original = host.postMessage.bind(host);
      page.ReactNativeWebView = { sellerWrapped: true, injectedObjectJson: () => host.injectedObjectJson?.(), postMessage: (message: string) => message.startsWith('agentmart:') ? void onSellerMessage(message) : original(message) };
    }
    // Seller Studio must mount only after the bridge above exists, since it loads its data on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
  }, [token, voice, speak, request, onSellerMessage]);
  // Pages that have a React Native screen: tell the app where to draw it.
  const send = useRef(onSellerMessage);
  useEffect(() => { send.current = onSellerMessage; });
  useEffect(() => ready ? reportSlot(message => void send.current(message)) : undefined, [ready]);
  // Files in seller/public ("/brand-logo.png", "/ads/...") are served by the seller server.
  useEffect(() => {
    const fix = () => document.querySelectorAll('img[src^="/"]:not([src^="//"])').forEach(img => img.setAttribute('src', origin + img.getAttribute('src')));
    const observer = new MutationObserver(fix);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
    fix();
    return () => observer.disconnect();
  }, [origin]);
  // The DOM component's root is a flex row, which would shrink Seller Studio to its content; the website gives it the full width.
  return ready ? <div className="antialiased" style={{ flex: 1, minWidth: 0 }}><style>{hideWebMenu}</style><Appearance /><Studio /></div> : null;
}
