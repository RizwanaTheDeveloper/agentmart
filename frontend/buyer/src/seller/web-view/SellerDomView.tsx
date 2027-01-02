import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { BackHandler, Linking, LogBox, Platform, ToastAndroid, View } from 'react-native';
import type WebView from 'react-native-webview';
import { fetch as nativeFetch } from 'expo/fetch';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODULE_PREFIX, type View as PageView } from '../lib/slot';
import ChromeBars from '../components/ChromeBars';
import SellerStart from '../components/SellerStart';
import { listed, tapsRecord } from '../lib/start-copy';
import { keepLook, keepReply, startData, useFullData, useStartView } from '../lib/start-view';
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

// `visible` is false while the page waits behind the Buyer app, ready for the next switch (see SellerHost.tsx).
type Props = { visible: boolean; onTheme?: (dark: boolean) => void };
type Page = { injectJavaScript: (script: string) => void };
type Device = (message: string) => boolean;
const waiting: PageView = { screen: null, chrome: null, loading: true, signIn: false, language: 'en', currency: 'INR' };
// Seller Studio checks for changes only while its page can be seen, so behind the Buyer app it asks the server for nothing.
const REST = `Object.defineProperty(document,'visibilityState',{configurable:true,get:function(){return 'hidden'}});`;
// Back on screen: answer that the page is alive, sign in again if that was refused before, or read the newest records.
const WAKE = `delete document.visibilityState;window.ReactNativeWebView.postMessage('agentmart:alive');window.dispatchEvent(new Event('agentmart:token'));if(window.__am_retry)window.__am_retry();else if(window.__am_loaded)document.dispatchEvent(new Event('visibilitychange'));`;
// Closes whatever is open and goes to Overview, one step at a time, as the back gesture does.
const HOME = `(function(){var n=0,timer=setInterval(function(){var more=false;try{more=!!(window.__agentmartBack&&window.__agentmartBack())}catch(e){}if(!more||++n>8)clearInterval(timer)},80)})();`;

// Google Play and the microphone belong to Seller Studio only while it is on screen: a hidden one would also answer
// for coins bought in the Buyer app.
function SellerDevice({ page, accountId, handlerRef }: { page: RefObject<Page>; accountId: string; handlerRef: RefObject<Device | null> }) {
  const coins = useSellerCoins(page as unknown as { current: WebView<object> }, accountId);
  const { voiceMessage, speakMessage } = useSellerAudio(page);
  useEffect(() => { handlerRef.current = message => coins.handle(message) || voiceMessage(message) || speakMessage(message); });
  useEffect(() => () => { handlerRef.current = null; }, [handlerRef]);
  return null;
}

// Each account gets a screen of its own: nothing of one seller's is kept for the next, and commands to the web layer
// always reach the one on screen (Expo keeps a command handle tied to the first web view it was given).
// The account's role does not matter here, so a switch never starts the page again.
export default function SellerDomView(props: Props) {
  const account = useAuth().session?.user.id;
  return account ? <SellerDomScreen key={account} {...props} /> : null;
}

function SellerDomScreen({ visible, onTheme }: Props) {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const address = sellerAddress();
  const origin = address.url ? new URL(address.url).origin : '';
  const switching = useRoleSwitch();
  const account = auth.session;
  // The server has made this a seller account, so Seller Studio will accept it.
  const roleReady = account?.user.role === 'SELLER' && switching !== 'SELLER';
  const accountId = account?.user.id || '', stored = account?.accessToken || '';
  // The token is kept with its account, so one seller's token is never used for the next.
  const [fresh, setFresh] = useState({ accountId: '', token: '' });
  const token = fresh.accountId === accountId ? fresh.token : '';
  const [{ screen, chrome, loading, signIn }, setView] = useState<PageView>(waiting);
  // Until the page is ready, the seller's last Overview is shown over it. A tap made meanwhile is carried out once it is.
  const start = useStartView(accountId);
  // The page can open from its own saved copy before the server answers. Overview can be drawn from what is kept here;
  // the other pages stay web pages until the records arrive.
  const records = useFullData(accountId), data = records ?? (screen?.page === 'overview' ? start?.data : null);
  const slot = screen && data ? { ...screen, data } : null;
  // While the server is still changing the role, and just after, the page's sign-in form only means it asked too early:
  // it tries again below. Later the form is shown, with its error and Retry button.
  const [waited, setSettled] = useState(false), settled = waited && roleReady;
  useEffect(() => {
    if (!visible || !roleReady) return;
    const timer = setTimeout(() => setSettled(true), 2000);
    return () => { clearTimeout(timer); setSettled(false); };
  }, [visible, roleReady]);
  const ready = !loading && (!signIn || settled);
  const [tap, setTap] = useState<{ selector: string; index: number; list: string } | null>(null);
  const startTheme = start?.chrome?.theme;
  useEffect(() => { if (startTheme) onTheme?.(startTheme === 'dark'); }, [startTheme, onTheme]);
  // Tokens last 15 minutes: each renewal is handed to the open page, which keeps unsaved work.
  useEffect(() => {
    if (!stored) return;
    let active = true;
    authClient.freshToken().then(next => { if (active && next) setFresh({ accountId, token: next }); }).catch(() => undefined);
    return () => { active = false; };
  }, [accountId, stored]);

  // The same handlers as the WebView screen, pointed at the DOM component.
  const dom = useRef<SellerDomHandle>(null);
  // The handle exists before the page does: `run` is missing until the page has started and registered it.
  const page = useRef<Page>({ injectJavaScript: (script: string) => { dom.current?.run?.(script); } });
  // The page's first report comes after that, so from then on it takes commands.
  const [heard, setHeard] = useState(false);
  const device = useRef<Device | null>(null);

  // Android can close a web page that is out of sight. One that does not answer when it is shown again is started anew.
  const [started, setStarted] = useState(0);
  const alive = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!heard) return;
    if (!visible) { page.current.injectJavaScript(REST); return; }
    // The page is told once the role has changed, and once it is there to be told.
    if (!roleReady) return;
    page.current.injectJavaScript(WAKE);
    alive.current = setTimeout(() => { setHeard(false); setView(waiting); setStarted(n => n + 1); }, 4000);
    return () => { if (alive.current) clearTimeout(alive.current); };
  }, [visible, roleReady, heard]);
  // The page may have asked to sign in just before the server finished changing the role: it tries once more by itself.
  const retried = useRef(false);
  useEffect(() => {
    if (!visible || !roleReady) { retried.current = false; return; }
    if (!heard || !signIn || retried.current) return;
    retried.current = true;
    page.current.injectJavaScript(`window.dispatchEvent(new Event('agentmart:token'));if(window.__am_retry)window.__am_retry();`);
  }, [visible, roleReady, heard, signIn]);

  // The back gesture first asks the page to close a dialog or return to Overview.
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitAsked = useRef(0);
  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else if (Platform.OS === 'android' && Date.now() - exitAsked.current > 2000) { exitAsked.current = Date.now(); ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT); }
    else BackHandler.exitApp();
  }, []);
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!dom.current) return false;
      if (backTimer.current) clearTimeout(backTimer.current);
      backTimer.current = setTimeout(() => { backTimer.current = null; leave(); }, 1200);
      page.current.injectJavaScript(`(function(){var handled=false;try{handled=!!(window.__agentmartBack&&window.__agentmartBack())}catch(e){}window.ReactNativeWebView.postMessage(handled?'agentmart:back-handled':'agentmart:back')})();`);
      return true;
    });
    return () => { subscription.remove(); if (backTimer.current) clearTimeout(backTimer.current); };
  }, [leave, visible]);

  const openLink = useCallback(async (url: string) => {
    if (/^(https?:|tel:|mailto:)/i.test(url)) await Linking.openURL(url).catch(() => undefined);
  }, []);

  const request = useCallback(async ({ path, method, headers, body }: BridgeRequest): Promise<BridgeResponse> => {
    // Only paths on the seller server, so the page cannot use the app's cookies anywhere else.
    const url = new URL(path, origin);
    if (url.origin !== origin) throw Error('Blocked request outside Seller Studio.');
    const reply = await nativeFetch(url.toString(), { method, headers, body: body ? fromBase64(body) : undefined, credentials: 'include' });
    const bytes = new Uint8Array(await reply.arrayBuffer());
    if (method === 'GET' && reply.ok && url.pathname === '/api/workspace') keepReply(new TextDecoder().decode(bytes), accountId);
    return { status: reply.status, headers: { 'content-type': reply.headers.get('content-type') || '' }, body: toBase64(bytes) };
  }, [origin, accountId]);

  const onSellerMessage = async (message: string) => {
    if (message.startsWith(MODULE_PREFIX)) {
      const view = JSON.parse(message.slice(MODULE_PREFIX.length)) as PageView;
      setView(view); setHeard(true);
      // Overview's bars, as they are with nothing open over them, are what the next switch starts with.
      if (accountId && !view.loading && !view.signIn && view.chrome?.top && view.chrome.nav?.items[0]?.active && !view.chrome.drawer) keepLook({ chrome: view.chrome, language: view.language, currency: view.currency }, accountId);
      return;
    }
    if (message.startsWith('agentmart:theme:')) { onTheme?.(message === 'agentmart:theme:dark'); return; }
    if (message === 'agentmart:alive') { if (alive.current) clearTimeout(alive.current); return; }
    if (message === 'agentmart:token-request') { const next = await authClient.freshToken(); if (next) setFresh({ accountId, token: next }); return; }
    // Out of sight, the page may not move the Buyer app to another screen or sign anyone out.
    if (!visible || device.current?.(message)) return;
    if (message === 'agentmart:back' || message === 'agentmart:back-handled') {
      if (backTimer.current) { clearTimeout(backTimer.current); backTimer.current = null; }
      if (message === 'agentmart:back') leave();
      return;
    }
    const listing = openPropertyId(message);
    if (listing) router.push({ pathname: '/property/[id]', params: { id: listing } });
    else if (message === 'agentmart:signout') await auth.signOut().catch(() => undefined); // SellerHost then opens the sign-in screen.
    else if (message === 'agentmart:switch-buyer') {
      router.replace('/discover');
      page.current.injectJavaScript(HOME);
      void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER')).then(failed => {
        if (!failed) return;
        router.replace('/seller');
        showMessage(t('Could not switch accounts'), t(failed));
      });
    }
  };

  // Native screens use Seller Studio's own controls for the actions, so those behave as before.
  const press = (selector: string) => page.current.injectJavaScript(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  const pressAt = (selector: string, index = 0) => page.current.injectJavaScript(`document.querySelectorAll(${JSON.stringify(selector)})[${Number(index)}]?.click()`);
  // Carries out the tap made on the instant Overview, unless the list it was made on has changed since.
  useEffect(() => {
    if (!ready || !tap) return;
    if (!signIn && (!tapsRecord(tap.selector) || tap.list === listed(startData(accountId)))) page.current.injectJavaScript(`document.querySelectorAll(${JSON.stringify(tap.selector)})[${tap.index}]?.click()`);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTap(null);
  }, [ready, tap, signIn, accountId]);
  const run = useCallback((script: string) => { page.current.injectJavaScript(script); }, []);
  const setPhoto = (dataUrl: string, holder = '.profile-photo') => page.current.injectJavaScript(`fetch(${JSON.stringify(dataUrl)}).then(function(r){return r.blob()}).then(function(b){var i=document.querySelector(${JSON.stringify(holder + ' input[type=file]')});if(!i)return;var d=new DataTransfer();d.items.add(new File([b],'photo.jpg',{type:'image/jpeg'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})`);

  if (!origin) return <SellerUnavailable />;
  return <View style={[s.screen, { paddingTop: insets.top, backgroundColor: colors.fill }]}>{visible && <><StatusBar style="light" /><SellerDevice page={page} accountId={accountId} handlerRef={device} /></>}<View style={s.content}>{!!token && <SellerDomApp key={started} ref={dom} token={token} origin={origin} voice speak={speakAvailable()} request={request} onSellerMessage={onSellerMessage} openLink={openLink} dom={{ style: { flex: 1 } }} />}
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
    {!ready && <SellerStart start={start} origin={origin} tab={tap?.selector === '.mobile-nav button' ? tap.index : 0} press={(selector, index = 0) => setTap({ selector, index, list: listed(start?.data ?? null) })} />}
    {!token && !!auth.connectionError && <Text accessibilityRole="alert" style={{ position: 'absolute', left: 20, right: 20, bottom: 96, textAlign: 'center', color: '#FFFFFF', backgroundColor: '#6534DC', fontSize: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 9, overflow: 'hidden' }}>{t('Check your internet connection. We will keep trying.')}</Text>}
  </View></View>;
}
