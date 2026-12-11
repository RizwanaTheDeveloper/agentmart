import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { authClient } from '../auth/client';
import { hostedSellerUrl, sellerPreviewAddress } from './config';
import { styles as s } from './theme';
import SellerUnavailable from './SellerUnavailable';

export default function SellerView({ demo = false }: { demo?: boolean }) {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const stored = auth.session?.user.role === 'SELLER' ? auth.session.accessToken : '';
  // Login tokens last 15 minutes: hand Seller Studio a freshly renewed one, not the stored copy, which may have expired.
  const [fresh, setFresh] = useState({ stored: '', token: '' });
  useEffect(() => {
    if (!stored) return;
    let active = true;
    authClient.freshToken().then(next => { if (active) setFresh({ stored, token: next || stored }); }).catch(() => { if (active) setFresh({ stored, token: stored }); });
    return () => { active = false; };
  }, [stored]);
  const token = stored && fresh.stored === stored ? fresh.token : '';
  const initial = sellerPreviewAddress(demo);
  const [address, setAddress] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [canGoBack, setCanGoBack] = useState(false);
  const browser = useRef<WebView<object>>(null);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) { browser.current?.goBack(); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [canGoBack]);
  function reload() { setError(''); setLoading(true); browser.current?.reload(); }
  if (!address.url) return <SellerUnavailable />;
  if (stored && !token) return <View style={[s.screen, s.loading]}><ActivityIndicator color="#273749" size="large" /><Text style={s.text}>Opening Seller Studio…</Text></View>;
  return <View style={[s.screen, { paddingTop: insets.top }]}>{canGoBack && <View style={s.toolbar}><Pressable accessibilityRole="button" onPress={() => browser.current?.goBack()} style={s.button}><Text style={s.buttonText}>Back</Text></Pressable></View>}<View style={s.content}><WebView<object> key={token || 'guest'} ref={browser} source={{ uri: address.url }} injectedJavaScriptBeforeContentLoaded={token ? `window.__AGENTMART_TOKEN__=${JSON.stringify(token)};true;` : undefined} style={{ flex: 1 }} originWhitelist={['http://*', 'https://*']} sharedCookiesEnabled geolocationEnabled onMessage={event => { if (event.nativeEvent.data === 'agentmart:signout') void auth.signOut().catch(() => undefined).finally(() => router.replace('/')); }} cacheEnabled cacheMode="LOAD_DEFAULT" domStorageEnabled javaScriptEnabled androidLayerType="hardware" setSupportMultipleWindows={false} textZoom={100} setBuiltInZoomControls={false} setDisplayZoomControls={false} scalesPageToFit={false} overScrollMode="never" onNavigationStateChange={state => setCanGoBack(state.canGoBack)} onLoadStart={() => { setLoading(true); setError(''); }} onLoadEnd={() => setLoading(false)} onError={event => { setLoading(false); setError(event.nativeEvent.description || 'Could not load Seller Studio.'); }} onHttpError={event => { if (event.nativeEvent.statusCode >= 400) { setLoading(false); setError(`Seller Studio returned HTTP ${event.nativeEvent.statusCode}. Check the connection or sign-in.`); } }} onShouldStartLoadWithRequest={request => {
      // Google Maps links leave the app: the phone's Maps app (or browser) opens them, not this embedded page.
      if (/^https?:\/\/((www|maps)\.)?google\.[a-z.]+\/maps|^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(request.url)) {
        void Linking.openURL(request.url).catch(() => setError('No application could open this map link.'));
        return false;
      }
      if (/^https?:\/\//i.test(request.url) || request.url === 'about:blank') return true;
      if (/^(tel:|mailto:)/i.test(request.url)) void Linking.openURL(request.url).catch(() => setError('No application could open this link.'));
      return false;
    }} />{loading && !error && <View style={s.loading}><ActivityIndicator color="#273749" size="large" /><Text style={s.text}>Opening Seller Studio…</Text></View>}{error && <View style={[s.loading, s.error]}><Text style={s.title}>Seller Studio couldn’t load</Text><Text style={s.text}>{error}</Text><Text style={s.text}>{address.local ? 'Keep your phone and computer on the same Wi-Fi.' : 'Check your internet connection and try again.'}</Text><Pressable accessibilityRole="button" onPress={reload} style={s.button}><Text style={s.buttonText}>Try again</Text></Pressable>{!!hostedSellerUrl && hostedSellerUrl !== address.url && <Pressable accessibilityRole="button" onPress={() => { setError(''); setLoading(true); setAddress({ url: hostedSellerUrl, local: false }); }} style={s.button}><Text style={s.buttonText}>Use hosted workspace</Text></Pressable>}</View>}</View></View>;
}
