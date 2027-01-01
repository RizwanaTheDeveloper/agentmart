// Seller Studio on Android: the seller web app (the Next.js UI from the backup) shown exactly as it is, in a WebView.
// The app gives the page the signed-in account's token, and the phone's back button goes back inside the page first.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import { AppText as Text } from '../AppText';
import { useAuth } from '../auth/AuthProvider';
import { authClient } from '../auth/client';
import { colors } from '../theme';
import { sellerAddress } from './config';

export default function SellerWebStudio() {
  const auth = useAuth();
  const web = useRef<WebView<object>>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [token, setToken] = useState('');
  const address = (() => { try { return sellerAddress().url; } catch { return ''; } })();

  // A fresh sign-in token (they last 15 minutes) is handed to the page once it has loaded.
  useEffect(() => {
    let active = true;
    void authClient.freshToken().then(next => { if (active) setToken(next || auth.session?.accessToken || ''); }).catch(() => { if (active && auth.session) setToken(auth.session.accessToken); });
    return () => { active = false; };
  }, [auth.session?.accessToken]);

  useEffect(() => {
    if (!token || !loaded) return;
    web.current?.injectJavaScript(`window.__AGENTMART_TOKEN__=${JSON.stringify(token)};window.dispatchEvent(new Event('agentmart:token'));true;`);
  }, [token, loaded]);

  // The back button goes back in the page first; when the page has nothing to go back to, it leaves Seller Studio.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) { web.current?.goBack(); return true; }
      if (router.canGoBack()) { router.back(); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  if (!address) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background }}>
    <Text style={{ color: colors.ink, textAlign: 'center' }}>Seller Studio is not configured for this build (EXPO_PUBLIC_SELLER_URL).</Text>
  </View>;

  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <WebView
      ref={web}
      source={{ uri: address }}
      style={{ flex: 1, backgroundColor: colors.background }}
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      javaScriptEnabled
      domStorageEnabled
      onNavigationStateChange={state => setCanGoBack(state.canGoBack)}
      onLoadEnd={() => setLoaded(true)}
      onShouldStartLoadWithRequest={request => request.url.startsWith(address.replace(/\/seller$/, '')) || request.url.startsWith('about:')}
    />
    {!loaded && <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator size="large" color={colors.green} />
    </View>}
  </View>;
}
