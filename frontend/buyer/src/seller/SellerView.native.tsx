import { colors } from '../palette';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, ToastAndroid, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { authClient } from '../auth/client';
import { hostedSellerUrl, openPropertyId, sellerPreviewAddress } from './config';
import { styles as s } from './theme';
import { startVoice, voiceAvailable, voiceRequest, type VoiceSession } from '../voice-input';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';
import { speakAvailable, speakRequest, startSpeaking, type SpeakSession } from '../speak';
import SellerUnavailable from './SellerUnavailable';
import { beginRoleSwitch, useRoleSwitch } from '../role-switch';
import { showMessage } from '../dialogs';
import { t } from '../i18n';
import { useSellerCoins } from './SellerCoins.native';

const originOf = (url: string) => { try { return new URL(url).origin; } catch { return ''; } };

export default function SellerView({ demo = false, onTheme }: { demo?: boolean; onTheme?: (dark: boolean) => void }) {
  const auth = useAuth();
  const switching = useRoleSwitch();
  const insets = useSafeAreaInsets();
  // While a switch to Seller is still finishing on the server, load Seller Studio at once with the same account token (it does not change
  // with the role); the page waits for the role change, then is told to retry (see the effect below).
  const account = auth.session && (auth.session.user.role === 'SELLER' || switching === 'SELLER') ? auth.session : null;
  const stored = account?.accessToken || '';
  // Login tokens last 15 minutes: hand Seller Studio a freshly renewed one, not the stored copy, which may have expired.
  const [fresh, setFresh] = useState({ stored: '', token: '' });
  useEffect(() => {
    if (!stored) return;
    let active = true;
    authClient.freshToken().then(next => { if (active) setFresh({ stored, token: next || stored }); }).catch(() => { if (active) setFresh({ stored, token: stored }); });
    return () => { active = false; };
  }, [stored]);
  // A stored token that is still valid is used at once, so the page starts loading without waiting for the renewal check; only an expired one waits for the fresh copy.
  const [openedAt] = useState(() => Date.now());
  const usable = !!account && !!stored && account.expiresAt > openedAt + 60000;
  const token = stored && fresh.stored === stored ? fresh.token : usable ? stored : '';
  const initial = sellerPreviewAddress(demo);
  const [address, setAddress] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [canGoBack, setCanGoBack] = useState(false);
  const browser = useRef<WebView<object>>(null);
  const coins = useSellerCoins(browser, account?.user.id || '');
  // Only Seller Studio's own pages get the sign-in token or may send messages to the app. Any other website opens in the phone's browser.
  const origin = originOf(address.url);
  // The token is renewed about every 15 minutes: hand the new one to the open page instead of loading the page again, which lost unsaved work.
  function handOver(next: string, retry = false) {
    browser.current?.injectJavaScript(`if(location.origin===${JSON.stringify(origin)}){window.__AGENTMART_TOKEN__=${JSON.stringify(next)};window.dispatchEvent(new Event('agentmart:token'));${retry ? 'if(window.__am_retry)window.__am_retry();' : ''}}true;`);
  }
  useEffect(() => { if (token) handOver(token); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  // Seller Studio's pages and dialogs are not browser history, so the phone's back gesture asks the page to go back
  // first (it closes a dialog or returns to Overview). The page answers 'agentmart:back-handled', or 'agentmart:back'
  // when it has nothing left to close. If it does not answer (still loading, or an older page), the app goes back itself.
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leave = useRef(() => {});
  const exitAsked = useRef(0);
  // The page may have tried to sign in a moment before the server finished the role change: when it has, hand over the token again and retry.
  const wasSwitching = useRef(false);
  useEffect(() => {
    if (switching === 'SELLER') { wasSwitching.current = true; return; }
    if (!wasSwitching.current || !stored) return;
    wasSwitching.current = false;
    handOver(stored, true);
  }, [switching, stored]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (backTimer.current) clearTimeout(backTimer.current); }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!browser.current || error) {
        if (canGoBack) { browser.current?.goBack(); return true; }
        return false;
      }
      if (backTimer.current) clearTimeout(backTimer.current);
      backTimer.current = setTimeout(() => { backTimer.current = null; leave.current(); }, 1200);
      browser.current.injectJavaScript(`(function(){var handled=false;try{handled=!!(window.__agentmartBack&&window.__agentmartBack())}catch(e){}if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(handled?'agentmart:back-handled':'agentmart:back')})();true;`);
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack, error]);
  function backAnswered(handled: boolean) {
    if (backTimer.current) { clearTimeout(backTimer.current); backTimer.current = null; }
    if (!handled) leaveBack();
  }
  // Nothing left to close inside Seller Studio: go back in the app, or leave it as Android normally does.
  function leaveBack() {
    if (canGoBack) browser.current?.goBack();
    else if (router.canGoBack()) router.back();
    // On Overview a single swipe would close the app by accident: ask for a second one within 2 seconds.
    else if (Platform.OS === 'android' && Date.now() - exitAsked.current > 2000) { exitAsked.current = Date.now(); ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT); }
    else BackHandler.exitApp();
  }
  useEffect(() => { leave.current = leaveBack; });
  // Signing out of Seller Studio returns to the seller sign-in screen, not the buyer app. The account is signed out
  // first, or the sign-in screen would see the old session and send the user straight back here.
  async function signedOut() {
    await auth.signOut().catch(() => undefined);
    router.replace({ pathname: '/login', params: { workspace: 'seller', mode: 'login' } });
  }
  // Switching workspace: the same account becomes a Buyer; no new sign-in.
  // The buyer screen opens at once; the account's role changes on the server in the background. If that fails, come back here and say why.
  function switchToBuyer() {
    router.replace('/discover');
    void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER')).then(message => {
      if (!message) return;
      router.replace('/seller');
      showMessage(t('Could not switch accounts'), t(message));
    });
  }
  // Seller Studio asks for a fresh sign-in token before an account change (such as Change password), since tokens last 15 minutes.
  function sendFreshToken() {
    if (!stored) return;
    void authClient.freshToken().then(next => {
      if (next) handOver(next);
    }).catch(() => undefined);
  }
  // Voice typing in the Seller Studio assistant: the page asks, the app listens and sends the words back.
  const voice = useRef<{ id: number; session: VoiceSession } | null>(null);
  function cancelVoice() { voice.current?.session.cancel(); voice.current = null; }
  useEffect(() => () => { voice.current?.session.cancel(); voice.current = null; }, []);
  // Phones without built-in speech recognition (Expo Go): the app records, and the page sends the recording to the server.
  const recordingOptions: RecordingOptions = Platform.OS === 'android' ? { ...RecordingPresets.HIGH_QUALITY, android: { ...RecordingPresets.HIGH_QUALITY.android, extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' } } : RecordingPresets.HIGH_QUALITY;
  const recorder = useAudioRecorder(recordingOptions);
  const recordingId = useRef<number | null>(null);
  function replyVoice(id: number, detail: { text?: string; end?: boolean; error?: string; audio?: string; mime?: string }) {
    browser.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:voice',{detail:${JSON.stringify({ id, ...detail })}}));true;`);
  }
  function cancelRecording() {
    if (recordingId.current === null) return;
    recordingId.current = null;
    void recorder.stop().catch(() => undefined);
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  }
  useEffect(() => () => { cancelRecording(); }, []);
  async function beginRecording(id: number) {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) return replyVoice(id, { end: true, error: 'permission' });
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordingId.current = id;
    } catch { replyVoice(id, { end: true, error: 'failed' }); }
  }
  async function finishRecording(id: number) {
    if (recordingId.current !== id) return;
    recordingId.current = null;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) return replyVoice(id, { end: true, error: 'no-speech' });
      const audio = await new File(uri).base64();
      replyVoice(id, { audio, mime: Platform.OS === 'android' ? 'audio/aac' : 'audio/mp4' });
    } catch { replyVoice(id, { end: true, error: 'failed' }); }
  }
  // Returns true when the message was about voice.
  function voiceMessage(message: string) {
    const request = voiceRequest(message);
    if (!request) return false;
    const { id, action, lang } = request;
    if (action === 'start' && lang) {
      cancelVoice(); cancelRecording();
      if (voiceAvailable()) {
        voice.current = { id, session: startVoice(lang, { onText: text => replyVoice(id, { text }), onEnd: error => { if (voice.current?.id === id) voice.current = null; replyVoice(id, { end: true, error }); } }) };
      } else {
        void beginRecording(id);
      }
    } else if (recordingId.current === id) {
      if (action === 'stop') void finishRecording(id); else cancelRecording();
    } else if (voice.current?.id === id) {
      if (action === 'stop') voice.current.session.stop(); else cancelVoice();
    }
    return true;
  }
  // The speaker buttons in the Seller Studio assistant: the page sends the text and the app reads it aloud.
  const speaker = useRef<{ id: number; session: SpeakSession } | null>(null);
  function stopSpeaking() { speaker.current?.session.cancel(); speaker.current = null; }
  useEffect(() => () => { speaker.current?.session.cancel(); speaker.current = null; }, []);
  function speakMessage(message: string) {
    const request = speakRequest(message);
    if (!request) return false;
    const { id, text } = request;
    if (text) {
      stopSpeaking();
      speaker.current = { id, session: startSpeaking(text, error => {
        if (speaker.current?.id === id) speaker.current = null;
        browser.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:speak',{detail:${JSON.stringify({ id, error })}}));true;`);
      }) };
    } else if (speaker.current?.id === id) stopSpeaking();
    return true;
  }
  function reload() { setError(''); setLoading(true); browser.current?.reload(); }
  if (!address.url) return <SellerUnavailable />;
  // No token yet: it is being renewed, or the account service cannot be reached and the app keeps trying (see AuthProvider).
  if (account && !token) return <View style={[s.screen, s.loading]}><ActivityIndicator color="#273749" size="large" /><Text style={s.text}>Opening Seller Studio…</Text>{!!auth.connectionError && <Text accessibilityRole="alert" style={s.text}>Check your internet connection. We will keep trying.</Text>}</View>;
  // The status bar area is iSmart Realty green, above Seller Studio's green iSmart Realty band, as on the Buyer screens.
  return <View style={[s.screen, { paddingTop: insets.top, backgroundColor: colors.fill }]}><StatusBar style="light" />{canGoBack && <View style={s.toolbar}><Pressable accessibilityRole="button" onPress={() => browser.current?.goBack()} style={s.button}><Text style={s.buttonText}>Back</Text></Pressable></View>}<View style={s.content}><WebView<object> key={account?.user.id || 'guest'} ref={browser} source={{ uri: address.url }} injectedJavaScriptBeforeContentLoaded={`window.__AGENTMART_VOICE__=true;window.__AGENTMART_SPEAK__=${speakAvailable()};${token ? `if(location.origin===${JSON.stringify(origin)})window.__AGENTMART_TOKEN__=${JSON.stringify(token)};` : ''}true;`} style={{ flex: 1 }} originWhitelist={['http://*', 'https://*']} sharedCookiesEnabled geolocationEnabled onMessage={event => { if (originOf(event.nativeEvent.url) !== origin) return; if (event.nativeEvent.data.startsWith('agentmart:theme:')) { onTheme?.(event.nativeEvent.data === 'agentmart:theme:dark'); return; } if (coins.handle(event.nativeEvent.data) || voiceMessage(event.nativeEvent.data) || speakMessage(event.nativeEvent.data)) return; const listing = openPropertyId(event.nativeEvent.data); if (listing) router.push({ pathname: '/property/[id]', params: { id: listing } }); else if (event.nativeEvent.data === 'agentmart:signout') void signedOut(); else if (event.nativeEvent.data === 'agentmart:switch-buyer') void switchToBuyer(); else if (event.nativeEvent.data === 'agentmart:back') backAnswered(false); else if (event.nativeEvent.data === 'agentmart:back-handled') backAnswered(true); else if (event.nativeEvent.data === 'agentmart:token-request') sendFreshToken(); }} cacheEnabled cacheMode="LOAD_DEFAULT" domStorageEnabled javaScriptEnabled androidLayerType="hardware" setSupportMultipleWindows={false} textZoom={100} setBuiltInZoomControls={false} setDisplayZoomControls={false} scalesPageToFit={false} overScrollMode="never" onNavigationStateChange={state => setCanGoBack(state.canGoBack)} onLoadStart={event => { if (!event.nativeEvent.loading) return; cancelVoice(); stopSpeaking(); setLoading(true); setError(''); }} onLoadProgress={event => { if (event.nativeEvent.progress >= 0.7) setLoading(false); }} onLoadEnd={() => setLoading(false)} onError={event => { setLoading(false); setError(event.nativeEvent.description || 'Could not load Seller Studio.'); }} onHttpError={event => { if (event.nativeEvent.statusCode >= 400) { setLoading(false); setError(`Seller Studio returned HTTP ${event.nativeEvent.statusCode}. Check the connection or sign-in.`); } }} onShouldStartLoadWithRequest={request => {
      // Google Maps links leave the app: the phone's Maps app (or browser) opens them, not this embedded page.
      if (/^https?:\/\/((www|maps)\.)?google\.[a-z.]+\/maps|^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(request.url)) {
        void Linking.openURL(request.url).catch(() => setError('No application could open this map link.'));
        return false;
      }
      // Seller Studio itself, and frames inside it, load here. Links to other websites (such as the advertisements) open in the phone's browser.
      if (request.url === 'about:blank' || originOf(request.url) === origin) return true;
      if (/^https?:\/\//i.test(request.url) && request.isTopFrame === false) return true;
      if (/^(https?:\/\/|tel:|mailto:)/i.test(request.url)) void Linking.openURL(request.url).catch(() => setError('No application could open this link.'));
      return false;
    }} />{(loading || switching === 'SELLER') && !error && <View style={s.loading}><ActivityIndicator color="#273749" size="large" /><Text style={s.text}>Opening Seller Studio…</Text></View>}{error && switching !== 'SELLER' && <View style={[s.loading, s.error]}><Text style={s.title}>Seller Studio couldn’t load</Text><Text style={s.text}>{error}</Text><Text style={s.text}>{address.local ? 'Keep your phone and computer on the same Wi-Fi.' : 'Check your internet connection and try again.'}</Text><Pressable accessibilityRole="button" onPress={reload} style={s.button}><Text style={s.buttonText}>Try again</Text></Pressable>{!!hostedSellerUrl && hostedSellerUrl !== address.url && <Pressable accessibilityRole="button" onPress={() => { setError(''); setLoading(true); setAddress({ url: hostedSellerUrl, local: false }); }} style={s.button}><Text style={s.buttonText}>Use hosted workspace</Text></Pressable>}</View>}</View></View>;
}
