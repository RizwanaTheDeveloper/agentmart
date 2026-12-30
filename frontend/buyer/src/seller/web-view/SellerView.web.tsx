import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { authClient } from '../../auth/client';
import { View } from 'react-native';
import { openPropertyId, sellerPreviewAddress } from '../config';
import { styles as s } from '../theme';
import SellerUnavailable from './SellerUnavailable';
import { showMessage } from '../../dialogs';
import { t } from '../../i18n';

export default function SellerWebView({ demo = false, onTheme }: { demo?: boolean; onTheme?: (dark: boolean) => void }) {
  const address = sellerPreviewAddress(demo);
  const auth = useAuth();
  const frame = useRef<HTMLIFrameElement>(null);
  const token = auth.session?.user.role === 'SELLER' ? auth.session.accessToken : '';
  useEffect(() => {
    if (!address.url) return;
    const origin = new URL(address.url).origin;
    // Login tokens last 15 minutes, so send a freshly renewed one rather than the stored copy, which may have expired.
    const send = () => { if (token) void authClient.freshToken().then(fresh => { if (fresh) frame.current?.contentWindow?.postMessage({ type: 'agentmart:token', token: fresh }, origin); }).catch(() => undefined); };
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return;
      if (event.data === 'agentmart:theme:dark' || event.data === 'agentmart:theme:light') onTheme?.(event.data === 'agentmart:theme:dark');
      if (event.data === 'agentmart:ready') send();
      // Signing out returns to the seller sign-in screen, not the buyer app.
      if (event.data === 'agentmart:switch-buyer') void auth.switchRole('BUYER').then(() => router.replace('/discover'), error => showMessage(t('Could not switch accounts'), t((error as Error).message)));
      // The Seller Studio assistant opens another seller's listing on the buyer property page.
      const listing = typeof event.data === 'string' ? openPropertyId(event.data) : undefined;
      if (listing) router.push({ pathname: '/property/[id]', params: { id: listing } });
      if (event.data === 'agentmart:signout') void auth.signOut().catch(() => undefined).finally(() => router.replace({ pathname: '/login', params: { workspace: 'seller', mode: 'login' } }));
    };
    send();
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [token, address.url, auth, onTheme]);
  if (!address.url) return <SellerUnavailable />;
  return <View style={s.screen}><View style={s.content}><iframe ref={frame} key={address.url} title="iSmart Realty Seller Studio" src={address.url} allow="geolocation; clipboard-write; microphone" style={{ width: '100%', height: '100%', border: 0, display: 'block' }} /></View></View>;
}
