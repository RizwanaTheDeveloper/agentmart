// Seller Studio's shared state: the loaded workspace, the writes, the toast, the menu, and the sheets that open over a page
// (property, chat, enquiry form, editor, document upload). The pages are routes under app/seller/, and they all read this state.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router, type Href } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { beginRoleSwitch } from '../role-switch';
import { hasUnseen, isDue, recordsOf, type Item, type StudioPage } from './studio/model';
import { useSellerWorkspace, type Perform, type SellerRecord, type SellerWorkspace } from './workspace';

export type EnquiryFormState = { enquiry?: Item; propertyId?: string } | null;
export type EditorState = { property?: Item } | null;

// The route of each Studio page. The bottom bar shows the first five; the rest open from the menu.
export const studioHrefs: Record<StudioPage, Href> = {
  Overview: '/seller', Properties: '/seller/properties', Map: '/seller/map', Chats: '/seller/chats', Settings: '/seller/settings',
  Wallet: '/seller/wallet', Calculator: '/seller/calculator', Research: '/seller/research', Reports: '/seller/reports',
  Documents: '/seller/documents', Notifications: '/seller/notifications', Profile: '/seller/profile',
};

// The page that a route path shows, so the bottom bar and the assistant know where the person is.
export function pageForPath(pathname: string): StudioPage {
  const entry = (Object.entries(studioHrefs) as [StudioPage, string][]).find(([, href]) => href === pathname);
  return entry ? entry[0] : 'Overview';
}

// How often the workspace is re-checked: quickly while chats are open, otherwise now and then.
const pollMs = (page: StudioPage) => (page === 'Chats' ? 10000 : 60000);

type Studio = {
  page: StudioPage;
  go: (page: StudioPage) => void;
  token: string;
  data: SellerWorkspace | null;
  error: string;
  loading: boolean;
  reload: () => Promise<void>;
  perform: Perform;
  busy: boolean;
  notify: (message: string) => void;
  toast: string;
  hideToast: () => void;
  records: SellerRecord[];
  chatsUnread: number;
  alerts: number;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  detailId: string | null;
  setDetailId: (id: string | null) => void;
  chatId: string | null;
  setChatId: (id: string | null) => void;
  form: EnquiryFormState;
  setForm: (form: EnquiryFormState) => void;
  editor: EditorState;
  setEditor: (editor: EditorState) => void;
  uploading: boolean;
  setUploading: (open: boolean) => void;
  openChat: (enquiry: Item) => void;
  switchToBuyer: () => void;
  signOut: () => void;
};

const StudioContext = createContext<Studio | null>(null);

export function SellerStudioProvider({ page, children }: { page: StudioPage; children: ReactNode }) {
  const { token, data, error, loading, reload, perform: sendWrite } = useSellerWorkspace();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [form, setForm] = useState<EnquiryFormState>(null);
  const [editor, setEditor] = useState<EditorState>(null);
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
  const enquiries = useMemo(() => recordsOf(records, 'enquiry'), [records]);
  const chatsUnread = enquiries.filter(hasUnseen).length;
  const dueCount = enquiries.filter(e => isDue(e)).length;
  const alerts = dueCount + chatsUnread;

  // Opening a page is a navigation: the bottom bar, the menu and the header all use it, so Back and deep links work.
  const go = useCallback((next: StudioPage) => { setMenuOpen(false); router.navigate(studioHrefs[next]); }, []);
  const openChat = useCallback((enquiry: Item) => setChatId(enquiry.id), []);
  // Switching to the Buyer account keeps the same sign-in: the Buyer screen opens at once, and the role changes in the background.
  const switchToBuyer = useCallback(() => {
    router.replace('/discover');
    void beginRoleSwitch('BUYER', () => auth.switchRole('BUYER'));
  }, [auth]);
  // Signing out clears the session; the layout then sends the seller to the sign-in screen for Seller Studio.
  const signOut = useCallback(() => { void auth.signOut().catch(() => undefined); }, [auth]);

  const value: Studio = {
    page, go, token, data, error, loading, reload, perform, busy, notify, toast, hideToast,
    records, chatsUnread, alerts,
    menuOpen, setMenuOpen, detailId, setDetailId, chatId, setChatId, form, setForm, editor, setEditor, uploading, setUploading,
    openChat, switchToBuyer, signOut,
  };
  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useSellerStudio(): Studio {
  const value = useContext(StudioContext);
  if (!value) throw Error('useSellerStudio must be used inside SellerStudioProvider.');
  return value;
}
