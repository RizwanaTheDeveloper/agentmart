// Seller Studio in the native app: the seller's workspace as native screens (no WebView). Holds the loaded workspace, the section
// navigation and the sheets (property, chat, enquiry form, editor, document upload). Each section lives in ./studio.
// Wallet, Calculator and Research reuse the buyer's seller screens; they load their own data.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { useAuth } from '../auth/AuthProvider';
import { beginRoleSwitch } from '../role-switch';
import Coins from '../app/coins';
import { Button, Toast } from './studio/common';
import { StudioHeader, StudioTabs } from './studio/Navigation';
import { Overview } from './studio/Overview';
import Properties from './studio/Properties';
import MapPage from './studio/MapPage';
import Enquiries from './studio/Enquiries';
import { Chat } from './studio/Chat';
import { EnquiryForm } from './studio/EnquiryForm';
import { Documents } from './studio/Documents';
import { DocumentUpload } from './studio/DocumentUpload';
import { Reports } from './studio/Reports';
import { Notifications } from './studio/Notifications';
import { Profile } from './studio/Profile';
import { PropertyDetail } from './studio/PropertyDetail';
import { hasUnseen, isDue, recordsOf, type Item, type StudioPage } from './studio/model';
import { useSellerWorkspace, type Perform } from './workspace';
import SellerCalculators from './SellerCalculators';
import SellerResearch from './SellerResearch';
import SellerEditor from './SellerEditor';
import SellerAssistant from './SellerAssistant';
import SellerSettings from './SellerSettings';
import { st } from './studio/styles';

// Sections that size themselves (their own lists or forms); the others sit in a scroll view.
const selfScrolling: StudioPage[] = ['Wallet', 'Calculator', 'Research', 'Settings'];
// How often the workspace is re-checked: quickly while chats are open, otherwise now and then.
const pollMs = (page: StudioPage) => (page === 'Chats' ? 10000 : 60000);

type Form = { enquiry?: Item; propertyId?: string } | null;

export default function SellerStudio({ onSignOut }: { onSignOut: () => void }) {
  const { token, data, error, loading, reload, perform: sendWrite } = useSellerWorkspace();
  const auth = useAuth();
  const [page, setPage] = useState<StudioPage>('Overview');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(null);
  const [editor, setEditor] = useState<{ property?: Item } | null>(null);
  const [uploading, setUploading] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => { busyRef.current = busy; }, [busy]);

  // Every write goes through here: it marks the screen busy, and the workspace is reloaded by the hook afterwards.
  const perform: Perform = useCallback(async (action, body) => {
    setBusy(true);
    try { return await sendWrite(action, body); } finally { setBusy(false); }
  }, [sendWrite]);
  const notify = useCallback((message: string) => setToast(message), []);
  const hideToast = useCallback(() => setToast(''), []);

  // New buyer messages and follow-ups arrive while the page is open, so the workspace is checked again on a timer.
  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => { if (!busyRef.current) void reload(); }, pollMs(page));
    return () => clearInterval(timer);
  }, [token, page, reload]);

  const records = useMemo(() => data?.records ?? [], [data]);
  const detail = detailId ? recordsOf(records, 'property').find(p => p.id === detailId) : undefined;
  const chat = chatId ? recordsOf(records, 'enquiry').find(e => e.id === chatId) : undefined;
  const enquiries = recordsOf(records, 'enquiry');
  const chatsUnread = enquiries.filter(hasUnseen).length;
  const dueCount = enquiries.filter(e => isDue(e)).length;
  const alerts = dueCount + chatsUnread;

  function go(next: StudioPage) { setPage(next); }
  // Switching to the Buyer account keeps the same sign-in: the Buyer screen opens at once, and the role changes in the background (as in SellerView).
  function switchToBuyer() {
    router.replace('/discover');
    void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER'));
  }
  function openEnquiry(enquiry: Item) { setChatId(enquiry.id); }

  let content: ReactNode;
  if (page === 'Calculator') content = <SellerCalculators />;
  else if (page === 'Research') content = <SellerResearch />;
  else if (page === 'Wallet') content = <Coins seller />;
  else if (!data) {
    content = <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>
      {loading ? <><ActivityIndicator size="large" /><Text style={st.muted}>Opening your seller workspace…</Text></>
        : <><Text style={st.subheading}>{error || 'Sign in to open Seller Studio.'}</Text><Button label="Retry connection" variant="ghost" icon="refresh-outline" onPress={() => void reload()} /></>}
    </View>;
  } else if (page === 'Overview') content = <Overview workspace={data} onNavigate={go} onOpenProperty={p => setDetailId(p.id)} onOpenChat={openEnquiry} onAdd={() => setEditor({})} />;
  else if (page === 'Properties') content = <Properties workspace={data} onOpen={p => setDetailId(p.id)} onAdd={() => setEditor({})} />;
  else if (page === 'Map') content = <MapPage workspace={data} onOpen={p => setDetailId(p.id)} onEdit={p => setEditor({ property: p })} />;
  else if (page === 'Chats') content = <Enquiries workspace={data} onOpen={openEnquiry} onAdd={() => setForm({})} />;
  else if (page === 'Documents') content = <Documents workspace={data} perform={perform} notify={notify} onUpload={() => setUploading(true)} />;
  else if (page === 'Reports') content = <Reports workspace={data} notify={notify} />;
  else if (page === 'Notifications') content = <Notifications workspace={data} onOpenChat={openEnquiry} onOpenProperty={id => setDetailId(id)} />;
  else if (page === 'Profile') content = <Profile workspace={data} onSwitchBuyer={switchToBuyer} onSignOut={onSignOut} />;
  else content = <SellerSettings token={token} workspace={data} perform={perform} onSignOut={onSignOut} />;

  const body = selfScrolling.includes(page) ? <View style={st.grow}>{content}</View>
    : <ScrollView style={st.grow} contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">{content}</ScrollView>;

  return <SafeAreaView style={st.screen} edges={['top', 'left', 'right', 'bottom']}>
    <StudioHeader workspaceName={data?.workspace.name || ''} userName={data?.user.name || ''} alerts={alerts} onOpen={open} />
    <StudioTabs page={page} onChange={go} chatsUnread={chatsUnread} alerts={alerts} />
    {body}

    {data && detail && <PropertyDetail property={detail} workspace={data} perform={perform} notify={notify}
      onClose={() => setDetailId(null)}
      onEdit={p => { setDetailId(null); setEditor({ property: p }); }}
      onAddEnquiry={p => { setDetailId(null); setForm({ propertyId: p.id }); }} />}
    {data && chat && <Chat enquiry={chat} workspace={data} perform={perform} notify={notify} onClose={() => setChatId(null)} />}
    {data && form && <EnquiryForm enquiry={form.enquiry} propertyId={form.propertyId} workspace={data} perform={perform} notify={notify} onClose={() => setForm(null)} />}
    {data && editor && <SellerEditor property={editor.property} workspace={data} perform={perform} onClose={() => setEditor(null)} />}
    {data && uploading && <DocumentUpload workspace={data} perform={perform} notify={notify} onClose={() => setUploading(false)} />}

    {data && token && !['Chats', 'Settings'].includes(page) && <SellerAssistant token={token} workspace={data} onOpenProperty={id => setDetailId(id)} />}
    {!!toast && <Toast message={toast} onHide={hideToast} />}
  </SafeAreaView>;
}
