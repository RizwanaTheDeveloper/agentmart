// Seller Studio in the browser: the seller web app (the Next.js UI on port 5173) shown full screen in a frame, so the page keeps its
// address (for example localhost:8081/seller) and looks exactly like the Next.js app. The account token is passed to the frame.
import { createElement, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { useAuth } from '../auth/AuthProvider';
import { authClient } from '../auth/client';
import { colors } from '../theme';
import { sellerAddress } from './config';

export default function SellerWebStudio() {
  const auth = useAuth();
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState('');
  const address = (() => { try { return sellerAddress().url; } catch { return ''; } })();
  const origin = address ? new URL(address).origin : '';

  // A fresh sign-in token (they last 15 minutes) is sent to the frame once it has loaded.
  useEffect(() => {
    let active = true;
    void authClient.freshToken().then(next => { if (active) setToken(next || auth.session?.accessToken || ''); }).catch(() => { if (active && auth.session) setToken(auth.session.accessToken); });
    return () => { active = false; };
  }, [auth.session?.accessToken]);

  useEffect(() => {
    if (!token || !loaded || !frame.current?.contentWindow || !origin) return;
    frame.current.contentWindow.postMessage({ type: 'agentmart:token', token }, origin);
  }, [token, loaded, origin]);

  if (!address) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background }}>
    <Text style={{ color: colors.ink, textAlign: 'center' }}>Seller Studio is not configured for this build (EXPO_PUBLIC_SELLER_URL).</Text>
  </View>;

  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    {createElement('iframe', {
      ref: frame,
      src: address,
      title: 'Seller Studio',
      onLoad: () => setLoaded(true),
      style: { border: 0, width: '100%', height: '100%', display: 'block' },
    } as any)}
    {!loaded && <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color={colors.green} />
    </View>}
  </View>;
}
