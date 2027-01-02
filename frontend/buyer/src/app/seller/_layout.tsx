// Seller Studio's own section of the app: the pages are tabs (the bottom bar) and the other pages are hidden tabs that open from
// the menu, so Back and deep links work like the buyer's. The header and the bottom bar are the Studio's own.
// Wide screens (tablets, landscape) keep the left panel beside the pages, top to bottom, as the web does; phones use the bottom bar
// and slide the same panel in from the left.
import { Redirect, Tabs, usePathname } from 'expo-router';
import { ActivityIndicator, Platform, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../../AppText';
import { useAuth } from '../../auth/AuthProvider';
import { colors, gradients } from '../../theme';
import { Button, Toast } from '../../seller/studio/common';
import { DocumentUpload } from '../../seller/studio/DocumentUpload';
import { EnquiryForm } from '../../seller/studio/EnquiryForm';
import { Chat } from '../../seller/studio/Chat';
import { PropertyDetail } from '../../seller/studio/PropertyDetail';
import { StudioBottomBar, StudioHeader, StudioMenu } from '../../seller/studio/Navigation';
import { StudioSidebar } from '../../seller/studio/Sidebar';
import { st } from '../../seller/studio/styles';
import { pageForPath, SellerStudioProvider, useSellerStudio } from '../../seller/SellerStudioContext';
import SellerAssistant from '../../seller/SellerAssistant';
import SellerEditor from '../../seller/SellerEditor';
import SellerWebStudio from '../../seller/SellerWebStudio';

// The pages that are not on the bottom bar: they open from the menu, the bell and the profile button.
const hiddenPages = ['wallet', 'calculator', 'research', 'reports', 'documents', 'notifications', 'profile'] as const;
// From this width the left panel stays on screen beside the page.
const WIDE_FROM = 760;
const PANEL_WIDTH = 240;

export default function SellerLayout() {
  const auth = useAuth();
  const pathname = usePathname();
  if (auth.restoring) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.green} /></View>;
  // Seller Studio needs a signed-in account. A signed-out seller goes to the seller sign-in screen.
  if (!auth.session) return <Redirect href={{ pathname: '/login', params: { workspace: 'seller' } }} />;
  // Android shows the seller web app (the Next.js UI) exactly as it is, in a WebView; the browser shows it in a frame (SellerWebStudio.web.tsx). iOS uses the native Studio.
  // EXPO_PUBLIC_SELLER_UI=native in frontend/.env shows the native Studio on Android and the web too (restart Expo after changing it).
  const showNextApp = (Platform.OS === 'android' || Platform.OS === 'web') && process.env.EXPO_PUBLIC_SELLER_UI !== 'native';
  if (showNextApp) return <SellerWebStudio />;
  return <SellerStudioProvider page={pageForPath(pathname)}><SellerShell /></SellerStudioProvider>;
}

function SellerShell() {
  const s = useSellerStudio();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_FROM;
  const user = s.data?.user;

  const tabs = <Tabs
    screenOptions={{ header: () => <SellerHeader menu={!wide} />, sceneStyle: { backgroundColor: colors.background, backgroundImage: gradients.page } }}
    tabBar={() => wide ? null : <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.surface }}><StudioBottomBar page={s.page} onChange={s.go} chatsUnread={s.chatsUnread} /></SafeAreaView>}>
    <Tabs.Screen name="index" />
    <Tabs.Screen name="properties" />
    <Tabs.Screen name="map" />
    <Tabs.Screen name="chats" />
    <Tabs.Screen name="settings" />
    {hiddenPages.map(name => <Tabs.Screen key={name} name={name} options={{ href: null }} />)}
  </Tabs>;

  return <SafeAreaView style={st.screen} edges={['left', 'right']}>
    {s.data ? <>
      {wide
        ? <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ width: PANEL_WIDTH }}>
            <StudioSidebar page={s.page} alerts={s.alerts} chatsUnread={s.chatsUnread} name={user?.name} email={user?.email} onChange={s.go} />
          </View>
          <View style={{ flex: 1 }}>{tabs}</View>
        </View>
        : tabs}
      <Sheets />
    </> : <>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.surface }}><StudioHeader alerts={0} onMenu={() => s.setMenuOpen(true)} onOpen={s.go} /></SafeAreaView>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>
        {s.loading ? <><ActivityIndicator size="large" /><Text style={st.muted}>Opening your seller workspace…</Text></>
          : <><Text style={st.subheading}>{s.error || 'Sign in to open Seller Studio.'}</Text><Button label="Retry connection" variant="ghost" icon="refresh-outline" onPress={() => void s.reload()} /></>}
      </View>
    </>}
    {!wide && <StudioMenu visible={s.menuOpen} alerts={s.alerts} chatsUnread={s.chatsUnread} page={s.page} name={user?.name} email={user?.email}
      onClose={() => s.setMenuOpen(false)} onChange={s.go} />}
    {!!s.toast && <Toast message={s.toast} onHide={s.hideToast} />}
  </SafeAreaView>;
}

// The header above every Studio page: the menu (phones only), the bell and the profile button.
function SellerHeader({ menu }: { menu: boolean }) {
  const s = useSellerStudio();
  return <SafeAreaView edges={['top']} style={{ backgroundColor: colors.surface }}>
    <StudioHeader alerts={s.alerts} onMenu={menu ? () => s.setMenuOpen(true) : undefined} onOpen={s.go} />
  </SafeAreaView>;
}

// The sheets that open over a page: a property, a chat, an enquiry form, the editor, and a document upload.
function Sheets() {
  const s = useSellerStudio();
  const data = s.data;
  if (!data) return null;
  const detail = s.detailId ? (s.records.find(r => r.kind === 'property' && r.id === s.detailId) as any) : undefined;
  const chat = s.chatId ? (s.records.find(r => r.kind === 'enquiry' && r.id === s.chatId) as any) : undefined;
  // The assistant is not shown on Chats or Settings, as before.
  const assistantHidden = s.page === 'Chats' || s.page === 'Settings';
  return <>
    {detail && <PropertyDetail property={detail} workspace={data} perform={s.perform} notify={s.notify}
      onClose={() => s.setDetailId(null)}
      onEdit={p => { s.setDetailId(null); s.setEditor({ property: p }); }}
      onAddEnquiry={p => { s.setDetailId(null); s.setForm({ propertyId: p.id }); }} />}
    {chat && <Chat enquiry={chat} workspace={data} perform={s.perform} notify={s.notify} onClose={() => s.setChatId(null)} />}
    {s.form && <EnquiryForm enquiry={s.form.enquiry} propertyId={s.form.propertyId} workspace={data} perform={s.perform} notify={s.notify} onClose={() => s.setForm(null)} />}
    {s.editor && <SellerEditor property={s.editor.property} workspace={data} perform={s.perform} onClose={() => s.setEditor(null)} />}
    {s.uploading && <DocumentUpload workspace={data} perform={s.perform} notify={s.notify} onClose={() => s.setUploading(false)} />}
    {!assistantHidden && s.token && <SellerAssistant token={s.token} workspace={data} onOpenProperty={id => s.setDetailId(id)} />}
  </>;
}
