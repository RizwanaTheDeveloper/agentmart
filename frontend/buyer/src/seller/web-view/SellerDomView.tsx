import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, LogBox, Platform, ToastAndroid, View } from 'react-native';
import type WebView from 'react-native-webview';
import { fetch as nativeFetch } from 'expo/fetch';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODULE_PREFIX, type View as PageView } from '../lib/slot';
import ChromeBars from '../components/ChromeBars';
import AiraaScreen from '../screens/AiraaScreen';
import CalculatorScreen from '../screens/CalculatorScreen';
import DocumentsScreen from '../screens/DocumentsScreen';
import OverviewScreen from '../screens/OverviewScreen';
import WebPropertiesScreen from '../screens/WebPropertiesScreen';
import { WebChatScreen, WebChatsScreen } from '../screens/WebChatScreens';
import { WebMapScreen } from '../screens/MapScreen';
import { WebSettingsScreen } from '../screens/SettingsScreen';
import { WebWalletScreen } from '../screens/WalletScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ResearchScreen from '../screens/ResearchScreen';
import ReportsScreen from '../screens/ReportsScreen';
import { AppText as Text } from '../../AppText';
import { useAuth } from '../../auth/AuthProvider';
import { authClient } from '../../auth/client';
import { beginRoleSwitch, useRoleSwitch } from '../../role-switch';
import { speakAvailable } from '../../speak';
import { showMessage } from '../../dialogs';
import { t } from '../../i18n';
import { useSellerCoins } from './SellerCoins.native';
import { useSellerAudio } from './useSellerAudio';
import { colors } from '../../palette';
import { openPropertyId, sellerAddress } from '../config';
import SellerDomApp, { type SellerDomHandle } from './SellerDomApp';
import type { BridgeRequest, BridgeResponse } from './seller-dom-env';
import SellerUnavailable from './SellerUnavailable';
import { styles as s } from '../theme';

function fromBase64(text: string) { return Uint8Array.from(atob(text), c => c.charCodeAt(0)); }
function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

// When the screen opens, Expo sends the web view its props before the native view is attached, which Android reports as an
// error. Expo sends them again once the page is ready (DOM_READY), so only this startup message is hidden.
LogBox.ignoreLogs([/DomWebView\.injectJavaScript/]);

type Props = { onTheme?: (dark: boolean) => void };

// Each account gets a screen of its own: nothing of one seller's is kept for the next, and commands to the web layer
// always reach the one on screen (Expo keeps a command handle tied to the first web view it was given).
export default function SellerDomView(props: Props) {
  const auth = useAuth();
  const switching = useRoleSwitch();
  const seller = !!auth.session && (auth.session.user.role === 'SELLER' || switching === 'SELLER');
  return <SellerDomScreen key={seller ? auth.session!.user.id : 'guest'} {...props} />;
}

function SellerDomScreen({ onTheme }: Props) {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const address = sellerAddress();
  const origin = address.url ? new URL(address.url).origin : '';
  const switching = useRoleSwitch();
  const account = auth.session && (auth.session.user.role === 'SELLER' || switching === 'SELLER') ? auth.session : null;
  const accountId = account?.user.id || '', stored = account?.accessToken || '';
  // The token is kept with its account, so one seller's token is never used for the next.
  const [fresh, setFresh] = useState({ accountId: '', token: '' });
  const token = fresh.accountId === accountId ? fresh.token : '';
  const [{ screen: slot, chrome }, setView] = useState<PageView>({ screen: null, chrome: null });
  // Tokens last 15 minutes: each renewal is handed to the open page, which keeps unsaved work.
  useEffect(() => {
    if (!stored) return;
    let active = true;
    authClient.freshToken().then(next => { if (active && next) setFresh({ accountId, token: next }); }).catch(() => undefined);
    return () => { active = false; };
  }, [accountId, stored]);

  // The same handlers as the WebView screen, pointed at the DOM component.
  const dom = useRef<SellerDomHandle>(null);
  const page = useRef({ injectJavaScript: (script: string) => dom.current?.run(script) });
  const coins = useSellerCoins(page as unknown as { current: WebView<object> }, accountId);
  const { voiceMessage, speakMessage } = useSellerAudio(page);

  // The page may have tried to sign in just before the server finished changing the role: retry when it has.
  const wasSwitching = useRef(false);
  useEffect(() => {
    if (switching === 'SELLER') { wasSwitching.current = true; return; }
    if (!wasSwitching.current) return;
    wasSwitching.current = false;
    page.current.injectJavaScript(`window.dispatchEvent(new Event('agentmart:token'));if(window.__am_retry)window.__am_retry();`);
  }, [switching]);

  // The back gesture first asks the page to close a dialog or return to Overview.
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitAsked = useRef(0);
  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else if (Platform.OS === 'android' && Date.now() - exitAsked.current > 2000) { exitAsked.current = Date.now(); ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT); }
    else BackHandler.exitApp();
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!dom.current) return false;
      if (backTimer.current) clearTimeout(backTimer.current);
      backTimer.current = setTimeout(() => { backTimer.current = null; leave(); }, 1200);
      page.current.injectJavaScript(`(function(){var handled=false;try{handled=!!(window.__agentmartBack&&window.__agentmartBack())}catch(e){}window.ReactNativeWebView.postMessage(handled?'agentmart:back-handled':'agentmart:back')})();`);
      return true;
    });
    return () => { subscription.remove(); if (backTimer.current) clearTimeout(backTimer.current); };
  }, [leave]);

  const openLink = useCallback(async (url: string) => {
    if (/^(https?:|tel:|mailto:)/i.test(url)) await Linking.openURL(url).catch(() => undefined);
  }, []);

  const request = useCallback(async ({ path, method, headers, body }: BridgeRequest): Promise<BridgeResponse> => {
    // Only paths on the seller server, so the page cannot use the app's cookies anywhere else.
    const url = new URL(path, origin);
    if (url.origin !== origin) throw Error('Blocked request outside Seller Studio.');
    const reply = await nativeFetch(url.toString(), { method, headers, body: body ? fromBase64(body) : undefined, credentials: 'include' });
    return { status: reply.status, headers: { 'content-type': reply.headers.get('content-type') || '' }, body: toBase64(new Uint8Array(await reply.arrayBuffer())) };
  }, [origin]);

  const onSellerMessage = async (message: string) => {
    if (message.startsWith(MODULE_PREFIX)) { setView(JSON.parse(message.slice(MODULE_PREFIX.length))); return; }
    if (message.startsWith('agentmart:theme:')) { onTheme?.(message === 'agentmart:theme:dark'); return; }
    if (coins.handle(message) || voiceMessage(message) || speakMessage(message)) return;
    if (message === 'agentmart:back' || message === 'agentmart:back-handled') {
      if (backTimer.current) { clearTimeout(backTimer.current); backTimer.current = null; }
      if (message === 'agentmart:back') leave();
      return;
    }
    const listing = openPropertyId(message);
    if (listing) router.push({ pathname: '/property/[id]', params: { id: listing } });
    else if (message === 'agentmart:signout') { await auth.signOut().catch(() => undefined); router.replace({ pathname: '/login', params: { workspace: 'seller', mode: 'login' } }); }
    else if (message === 'agentmart:switch-buyer') {
      router.replace('/discover');
      void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER')).then(failed => {
        if (!failed) return;
        router.replace('/seller');
        showMessage(t('Could not switch accounts'), t(failed));
      });
    }
    else if (message === 'agentmart:token-request') { const next = await authClient.freshToken(); if (next) setFresh({ accountId, token: next }); }
  };

  // Native screens use Seller Studio's own controls for the actions, so those behave as before.
  const press = (selector: string) => page.current.injectJavaScript(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  const pressAt = (selector: string, index = 0) => page.current.injectJavaScript(`document.querySelectorAll(${JSON.stringify(selector)})[${Number(index)}]?.click()`);
  const run = useCallback((script: string) => { page.current.injectJavaScript(script); }, []);
  const setPhoto = (dataUrl: string, holder = '.profile-photo') => page.current.injectJavaScript(`fetch(${JSON.stringify(dataUrl)}).then(function(r){return r.blob()}).then(function(b){var i=document.querySelector(${JSON.stringify(holder + ' input[type=file]')});if(!i)return;var d=new DataTransfer();d.items.add(new File([b],'photo.jpg',{type:'image/jpeg'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})`);

  if (!origin) return <SellerUnavailable />;
  if (account && !token) return <View style={[s.screen, s.loading]}><ActivityIndicator color="#273749" size="large" />{!!auth.connectionError && <Text accessibilityRole="alert" style={s.text}>Check your internet connection. We will keep trying.</Text>}</View>;
  return <View style={[s.screen, { paddingTop: insets.top, backgroundColor: colors.fill }]}><StatusBar style="light" /><View style={s.content}><SellerDomApp ref={dom} token={token} origin={origin} voice speak={speakAvailable()} request={request} onSellerMessage={onSellerMessage} openLink={openLink} dom={{ style: { flex: 1 } }} />
    {slot && <>
      <View style={{ position: 'absolute', left: slot.area.x, top: slot.area.y, width: slot.area.width, height: slot.area.height }}>{slot.page === 'airaa' && slot.airaa
        ? <AiraaScreen airaa={slot.airaa} theme={slot.theme} run={run} />
        : slot.page === 'overview'
        ? <OverviewScreen data={slot.data} origin={origin} theme={slot.theme} language={slot.language} currency={slot.currency} rates={slot.rates} newViews={slot.newViews} press={pressAt} />
        : slot.page === 'properties' && slot.list
        ? <WebPropertiesScreen data={slot.data} list={slot.list} origin={origin} theme={slot.theme} language={slot.language} currency={slot.currency} rates={slot.rates} run={run} />
        : slot.page === 'chat' && slot.chat
        ? <WebChatScreen key={slot.chat.name + slot.chat.property} chat={slot.chat} theme={slot.theme} run={run} />
        : slot.page === 'chats' && slot.chats
        ? <WebChatsScreen list={slot.chats} userId={slot.data.user.userId || ''} theme={slot.theme} run={run} />
        : slot.page === 'map' && slot.map
        ? <WebMapScreen data={slot.data} map={slot.map} theme={slot.theme} run={run} />
        : slot.page === 'wallet' && slot.wallet
        ? <WebWalletScreen wallet={slot.wallet} userId={slot.data.user.userId || ''} theme={slot.theme} run={run} />
        : slot.page === 'settings' && slot.settings
        ? <WebSettingsScreen settings={slot.settings} userId={slot.data.user.userId || ''} theme={slot.theme} run={run} onPhoto={dataUrl => setPhoto(dataUrl, '.ss-profile')} />
        : slot.page === 'calculator'
        ? <CalculatorScreen userId={slot.data.user.userId || ''} theme={slot.theme} language={slot.language} />
        : slot.page === 'research'
        ? <ResearchScreen tab={slot.tab === 2 ? 2 : 1} origin={origin} userId={slot.data.user.userId || ''} theme={slot.theme} language={slot.language} currency={slot.currency} rates={slot.rates} onTab={index => page.current.injectJavaScript(`document.querySelectorAll('.research-selector button')[${Number(index)}]?.click()`)} />
        : slot.page === 'documents'
        ? <DocumentsScreen data={slot.data} origin={origin} theme={slot.theme} language={slot.language} onUpload={() => press('.documents-page .page-heading .btn')} onDelete={row => page.current.injectJavaScript(`document.querySelectorAll('.documents-page tbody tr')[${Number(row)}]?.querySelectorAll('button')[1]?.click()`)} />
        : slot.page === 'reports'
        ? <ReportsScreen data={slot.data} theme={slot.theme} language={slot.language} currency={slot.currency} rates={slot.rates} />
        : <ProfileScreen name={slot.data.user.name || ''} email={slot.data.user.email || ''} photo={slot.photo} photoError={slot.photoError} theme={slot.theme} language={slot.language} onPhoto={dataUrl => setPhoto(dataUrl)} onRemovePhoto={() => press('.avatar-remove')} onSwitch={() => press('.ss-account-switch')} onSignOut={() => press('.ss-logout')} />}</View>
      {!!slot.toast && <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, top: slot.area.y + slot.area.height - 60, alignItems: 'center' }}><Text style={{ color: '#FFFFFF', backgroundColor: '#6534DC', fontSize: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 9, overflow: 'hidden' }}>{slot.toast}</Text></View>}
    </>}
    {chrome && <ChromeBars chrome={chrome} press={pressAt} />}
  </View></View>;
}
