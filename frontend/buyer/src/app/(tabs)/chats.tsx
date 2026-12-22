import { gradients } from '../../palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, AppState, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '../../AppText';
import { buyerApi, type BuyerEnquiry } from '../../api';
import type { BuyerListing } from '../../data/listings';
import { useAuth } from '../../auth/AuthProvider';
import { isChatUnread, unreadCount, useChatRead } from '../../chat-read';
import { useBuyer } from '../../state';
import { colors, fonts, isDarkTheme, themed } from '../../theme';
import { dateLocale, t } from '../../i18n';

export default function Chats() {
  const store = useBuyer();
  const account = useAuth();
  const { width, height: windowHeight, fontScale } = useWindowDimensions();
  // Android draws edge to edge, so KeyboardAvoidingView cannot be trusted there: measure the keyboard and lift the page by the part that covers it.
  const rootRef = useRef<any>(null);
  const [keyboardLift, setKeyboardLift] = useState(0);
  const liftRef = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', event => {
      const keyboardHeight = event.endCoordinates.height;
      // Wait a moment: the bottom navigation hides when the keyboard opens, which changes this page's size.
      setTimeout(() => rootRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        // Padding does not move this view's own bounds, so its bottom edge is stable: lift by however far it reaches below the keyboard's top.
        const keyboardTop = windowHeight - keyboardHeight; // same frame as measureInWindow (screenY is offset by the status bar)
        const lift = Math.max(0, Math.round(y + h - keyboardTop));
        liftRef.current = lift; setKeyboardLift(lift);
        // Check the result: if the typing box is still under the keyboard, lift by the difference.
        setTimeout(() => (TextInput as any).State?.currentlyFocusedInput?.()?.measureInWindow?.((_ix: number, iy: number, _iw: number, ih: number) => {
          const hidden = Math.round(iy + ih + 8 - keyboardTop);
          if (hidden > 2) { liftRef.current += hidden; setKeyboardLift(liftRef.current); }
        }), 250);
      }), 120);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => { liftRef.current = 0; setKeyboardLift(0); });
    return () => { show.remove(); hide.remove(); };
  }, [windowHeight]);
  const desktop = width / Math.max(fontScale, 1) >= 1100;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Unread' | 'Read'>('All');
  const { id, propertyId } = useLocalSearchParams<{ id?: string; propertyId?: string }>();
  // The conversation just started from a property: shown at once, before the (slow) enquiry list includes it.
  const [sentChat, setSentChat] = useState<BuyerEnquiry | null>(null);
  const pathname = usePathname();
  const token = store.session?.token || '';
  const [inbox, setInbox] = useState<{ token: string; enquiries: BuyerEnquiry[] }>({ token: '', enquiries: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const currentToken = useRef(token);
  useEffect(() => { currentToken.current = token; }, [token]);
  const loadingToken = useRef('');
  const refresh = useCallback(async () => {
    if (!token || loadingToken.current === token) return;
    loadingToken.current = token;
    setLoading(true);
    try {
      const result = await buyerApi<{ enquiries: BuyerEnquiry[] }>('enquiries', { token });
      if (currentToken.current === token) { setInbox({ token, enquiries: result.enquiries }); setError(''); }
    } catch (e) {
      if (currentToken.current === token) setError((e as Error).message);
    } finally {
      if (loadingToken.current === token) loadingToken.current = '';
      if (currentToken.current === token) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (pathname !== '/chats' || !token) return;
    const initial = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 5000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { clearTimeout(initial); clearInterval(timer); subscription.remove(); };
  }, [pathname, token, refresh]);

  const enquiries = useMemo(() => token ? inbox.token === token ? inbox.enquiries : store.enquiries : [], [token, inbox, store.enquiries]);
  const active = enquiries.find(e => e.id === id) || (sentChat && sentChat.id === id ? sentChat : undefined);
  // Opened from a property's Chat button: show that property's conversation, or a new one to start.
  const forProperty = propertyId && !id ? enquiries.find(e => e.propertyId === propertyId) : undefined;
  const newChatProperty = propertyId && !id && !forProperty ? store.listings.find(p => p.id === propertyId) : undefined;
  const title = (e: BuyerEnquiry) => store.listings.find(p => p.id === e.propertyId)?.title || t('Property conversation');
  const seller = (e: BuyerEnquiry) => store.listings.find(p => p.id === e.propertyId)?.seller || title(e);
  const connecting = account.restoring || (!!account.session && account.session.user.role === 'BUYER' && !token);
  useEffect(() => { if (forProperty) router.replace({ pathname: '/chats', params: { id: forProperty.id } }); }, [forProperty?.id]);
  // Unread = the latest message is from the seller and arrived after the buyer last opened that chat.
  const { read, loaded: readLoaded, markRead } = useChatRead();
  const lastAt = (e: BuyerEnquiry) => { const last = e.messages?.at(-1); return last ? Date.parse(last.at) || 0 : 0; };
  const isUnread = (e: BuyerEnquiry) => isChatUnread(e, read);
  useEffect(() => {
    if (!id || !readLoaded) return;
    const open = enquiries.find(e => e.id === id);
    if (!open) return;
    const at = lastAt(open);
    if (at <= (read[id] || 0)) return;
    const timer = setTimeout(() => markRead(id, at), 0);
    return () => clearTimeout(timer);
  }, [id, enquiries, read, readLoaded]);
  // Tell the seller their messages were read: once for each new seller message, while the chat is open.
  const receiptSent = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!id || !token) return;
    const open = enquiries.find(e => e.id === id);
    const newest = open?.messages?.reduce((latest, m) => (m.from === 'seller' ? Math.max(latest, Date.parse(m.at) || 0) : latest), 0) || 0;
    if (!open || !newest || newest <= (Date.parse(open.buyerSeenAt || '') || 0) || (receiptSent.current[id] || 0) >= newest) return;
    receiptSent.current[id] = newest;
    void buyerApi(`enquiries/${encodeURIComponent(id)}/seen`, { method: 'POST', token, body: {} }).catch(() => { receiptSent.current[id] = 0; });
  }, [id, token, enquiries]);
  const counts = { All: enquiries.length, Unread: enquiries.filter(isUnread).length, Read: enquiries.filter(e => !isUnread(e)).length };
  const filtered = [...enquiries].sort((a, b) => Date.parse(b.updated || b.created) - Date.parse(a.updated || a.created)).filter(e => {
    return (filter === 'All' || (filter === 'Unread' ? isUnread(e) : filter === 'Read' ? !isUnread(e) : true)) && `${title(e)} ${seller(e)} ${e.messages?.at(-1)?.body || e.message}`.toLowerCase().includes(search.trim().toLowerCase());
  });
  const Root: any = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
  return <Root ref={rootRef} style={[c.screen, Platform.OS === 'android' && { paddingBottom: keyboardLift }]} {...(Platform.OS === 'ios' ? { behavior: 'padding' } : {})}><View style={c.workspace}>
    {(desktop || (!id && !propertyId)) && <View style={[c.inbox, desktop ? c.desktopInbox : c.mobileInbox]}>
      <View style={c.toolbar}><Text accessibilityRole="header" style={c.title}>{t('Chats')}</Text><View style={c.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Refresh chats')} disabled={loading || !token} onPress={() => void refresh()} style={c.iconButton}><Ionicons name="refresh-outline" size={22} color={colors.green} /></Pressable>
      </View></View>
      <View style={c.search}><Ionicons name="search-outline" size={19} color={colors.green} /><TextInput accessibilityLabel={t('Search chats')} placeholder={t('Search chats')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={c.searchInput} /></View>
      <View style={c.filters}>{(['All', 'Unread', 'Read'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityLabel={t(`${item} chats`)} accessibilityState={{ selected: filter === item }} onPress={() => setFilter(item)} style={[c.filter, item === filter && c.filterActive]}><Text style={[c.filterText, item === filter && c.filterTextActive]}>{t(item)}</Text><Text style={[c.filterCount, item === filter && c.filterCountActive]}>{counts[item]}</Text></Pressable>)}</View>
      {!!error && <View style={c.error}><Text accessibilityRole="alert" style={c.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void refresh()}><Text style={c.link}>{t('Retry')}</Text></Pressable></View>}
      <ScrollView keyboardShouldPersistTaps="handled" style={c.list} contentContainerStyle={!filtered.length ? c.emptyList : c.listContent}>
        {filtered.length ? filtered.map(e => {
          const last = e.messages?.at(-1);
          return <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Open chat about ${title(e)}`} accessibilityState={{ selected: e.id === id }} onPress={() => router.push({ pathname: '/chats', params: { id: e.id } })} style={({ pressed }) => [c.chatRow, (e.id === id || pressed) && c.selectedRow]}>
            <Avatar name={seller(e)} />
            <View style={c.chatSummary}><View style={c.row}><Text numberOfLines={1} style={c.chatName}>{seller(e)}</Text><Text style={[c.time, isUnread(e) && c.timeUnread]}>{chatDate(e.updated || e.created)}</Text></View>
              <View style={c.row}><Text numberOfLines={1} style={[c.preview, { flex: 1, minWidth: 0 }, isUnread(e) && c.previewUnread]}>{last?.from === 'buyer' ? `${t('You')}: ` : ''}{last?.body || e.message}</Text>{isUnread(e) && <View accessibilityLabel={`${unreadCount(e, read)} new messages`} style={c.unreadBadge}><Text style={c.unreadBadgeText}>{Math.min(unreadCount(e, read), 99)}</Text></View>}</View>
              <View style={c.propertyPill}><Text numberOfLines={1} style={c.property}>{title(e)}</Text></View>
            </View>
          </Pressable>;
        }) : <View style={c.empty}>
          {connecting || loading ? <><ActivityIndicator color={colors.green} /><Text style={c.emptyTitle}>{t('Loading your chats…')}</Text></> : <><Ionicons name={search ? 'search-outline' : 'chatbubbles-outline'} size={48} color={colors.green} /><Text style={c.emptyTitle}>{search || filter !== 'All' ? t('No matching chats') : t('No chats yet')}</Text><Text style={c.emptyText}>{search || filter !== 'All' ? t('Try another search or filter.') : t('Start a conversation from a property. Your messages will appear here.')}</Text>{!search && filter === 'All' && <Pressable accessibilityRole="button" onPress={() => router.navigate('/discover')} style={c.browse}><Text style={c.browseText}>{t('Explore properties')}</Text></Pressable>}</>}
        </View>}
      </ScrollView>
    </View>}
    {(desktop || !!id || !!propertyId) && <View style={c.threadPane}>{active ? <ChatThread key={`${token}:${active.id}`} enquiry={active} title={title(active)} seller={seller(active)} token={token} refresh={refresh} /> : newChatProperty && !connecting && !loading ? <NewChat key={newChatProperty.id} property={newChatProperty} refresh={refresh} onSent={setSentChat} /> : <View style={c.empty}>
      {(id || propertyId) && (connecting || loading) ? <ActivityIndicator color={colors.green} /> : <Ionicons name="chatbubbles-outline" size={68} color={colors.green} />}
      <Text style={c.emptyTitle}>{id || propertyId ? connecting || loading ? t('Loading conversation…') : t('Conversation unavailable') : t('iSmart Realty chats')}</Text>
      <Text style={c.emptyText}>{id || propertyId ? t('Your conversations will appear when they finish syncing.') : t('Choose a chat to read and reply. No mobile numbers are shared.')}</Text>
      {(!!id || !!propertyId) && <Pressable accessibilityRole="button" onPress={() => router.replace('/chats')} style={c.browse}><Text style={c.browseText}>{t('All chats')}</Text></Pressable>}
    </View>}</View>}
  </View></Root>;
}

function Avatar({ name }: { name: string }) {
  return <View style={c.avatar}><Text style={c.avatarText}>{name.trim().slice(0, 1).toUpperCase() || 'S'}</Text></View>;
}

function chatDate(at: string) {
  const date = new Date(at);
  return date.toDateString() === new Date().toDateString() ? date.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
}

function ChatThread({ enquiry, title, seller, token, refresh }: { enquiry: BuyerEnquiry; title: string; seller: string; token: string; refresh: () => Promise<void> }) {
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [sending, setSending] = useState(false);
  const requestId = useRef(''), pending = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const open = ['Pending', 'Accepted'].includes(enquiry.status);
  const messages = enquiry.messages?.length ? enquiry.messages : [{ from: 'buyer' as const, body: enquiry.message, at: enquiry.created }];
  async function send() {
    if (pending.current || !message.trim() || !open) return;
    pending.current = true; setSending(true); setError('');
    requestId.current ||= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      await buyerApi(`enquiries/${encodeURIComponent(enquiry.id)}/messages`, { method: 'POST', token, body: { message: message.trim(), requestId: requestId.current } });
      setMessage(''); requestId.current = '';
      await refresh();
    } catch (e) { setError((e as Error).message); await refresh(); }
    finally { pending.current = false; setSending(false); }
  }
  return <View style={c.thread}>
    <View style={c.threadHeader}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to chats')} onPress={() => router.replace('/chats')} style={c.iconButton}><Ionicons name="arrow-back" size={23} color="white" /></Pressable><Avatar name={seller} /><View style={c.headerText}><Text numberOfLines={1} style={[c.chatName, c.headerName]}>{seller}</Text><Text numberOfLines={1} style={[c.preview, c.headerSub]}>{title}</Text></View></View>
    <ScrollView ref={scroll} style={c.messageScroll} contentContainerStyle={c.messageContent} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
    <Text style={c.conversationNote}>{t('Chat inside iSmart Realty · No mobile numbers shared')}</Text>
    {messages.length >= 50 && <Text style={c.conversationNote}>{t('Showing the latest 50 messages.')}</Text>}
    <View accessibilityLiveRegion="polite" style={c.messages}>{messages.map((m, index) => <View key={`${m.at}:${index}`} style={[c.bubble, m.from === 'buyer' ? c.buyer : c.seller]}>
      <Text selectable style={c.messageText}>{m.body}</Text><View style={c.timeRow}>{m.from === 'buyer' && (() => { const read = !!enquiry.sellerSeenAt && Date.parse(m.at) <= Date.parse(enquiry.sellerSeenAt); return <Ionicons accessibilityLabel={read ? t('Read by the seller') : t('Sent')} name={read ? 'checkmark-done' : 'checkmark'} size={15} color={read ? '#2196F3' : '#667781'} />; })()}<Text style={c.messageTime}>{new Date(m.at).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' })}</Text></View>
    </View>)}</View>
    </ScrollView>
    {!!error && <Text accessibilityRole="alert" style={c.errorText}>{error}</Text>}
    {open ? <View style={c.composer}>
      <TextInput accessibilityLabel={t('Message to seller')} placeholder={t('Type a message')} placeholderTextColor={colors.muted} multiline maxLength={2000} value={message} editable={!sending} onChangeText={value => { setMessage(value); requestId.current = ''; }} style={c.messageInput} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Send message')} disabled={sending || !message.trim()} onPress={() => void send()} style={[c.send, (sending || !message.trim()) && { opacity: 0.5 }]}>{sending ? <ActivityIndicator color="white" /> : <Ionicons name="send" size={21} color="white" />}</Pressable>
    </View> : <View style={c.composer}><Text style={c.emptyText}>{t('This conversation is closed. You can still read the messages.')}</Text></View>}
  </View>;
}

// A property's Chat button with no earlier conversation: write the first message here, which sends the enquiry and opens the chat.
function NewChat({ property, refresh, onSent }: { property: BuyerListing; refresh: () => Promise<void>; onSent: (enquiry: BuyerEnquiry) => void }) {
  const store = useBuyer();
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [sending, setSending] = useState(false);
  const requestId = useRef(''), pending = useRef(false);
  async function send() {
    if (pending.current || !message.trim()) return;
    pending.current = true; setSending(true); setError('');
    requestId.current ||= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const text = message.trim();
      const chatId = await store.sendEnquiry(property.id, text, requestId.current);
      const at = new Date().toISOString();
      // Show the sent message straight away; the list catches up in the background.
      onSent({ id: chatId, propertyId: property.id, message: text, created: at, updated: at, status: 'Pending', stage: 'New interest', messages: [{ from: 'buyer', body: text, at }] });
      setMessage(''); requestId.current = '';
      router.replace({ pathname: '/chats', params: { id: chatId } });
      void refresh();
    } catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setSending(false); }
  }
  const seller = property.seller || property.title;
  return <View style={c.thread}>
    <View style={c.threadHeader}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to chats')} onPress={() => router.replace('/chats')} style={c.iconButton}><Ionicons name="arrow-back" size={23} color="white" /></Pressable><Avatar name={seller} /><View style={c.headerText}><Text numberOfLines={1} style={[c.chatName, c.headerName]}>{seller}</Text><Text numberOfLines={1} style={[c.preview, c.headerSub]}>{property.title}</Text></View></View>
    <ScrollView style={c.messageScroll} contentContainerStyle={c.messageContent} keyboardShouldPersistTaps="handled">
      <Text style={c.conversationNote}>{t('Chat inside iSmart Realty · No mobile numbers shared')}</Text>
      <Text style={c.conversationNote}>{t('Write your first message to the seller below.')}</Text>
    </ScrollView>
    {!!error && <Text accessibilityRole="alert" style={c.errorText}>{error}</Text>}
    <View style={c.composer}>
      <TextInput accessibilityLabel={t('Message to seller')} placeholder={t('Type a message')} placeholderTextColor={colors.muted} multiline maxLength={2000} value={message} editable={!sending} onChangeText={value => { setMessage(value); requestId.current = ''; }} style={c.messageInput} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Send message')} disabled={sending || !message.trim()} onPress={() => void send()} style={[c.send, (sending || !message.trim()) && { opacity: 0.5 }]}>{sending ? <ActivityIndicator color="white" /> : <Ionicons name="send" size={21} color="white" />}</Pressable>
    </View>
  </View>;
}

const c = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  workspace: { flex: 1, flexDirection: 'row', minHeight: 0 },
  inbox: { backgroundColor: colors.surface, minHeight: 0 },
  mobileInbox: { flex: 1 },
  desktopInbox: { flexShrink: 0, width: 360, borderRightWidth: 1, borderRightColor: colors.line },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 6, paddingTop: 2, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '800', color: colors.green, letterSpacing: -0.4 },
  actions: { flexDirection: 'row', gap: 4 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  // Seller Studio's Chats look: pill search and filters, rounded rows with pastel gradient avatars, gradient badges.
  search: { marginHorizontal: 16, marginBottom: 14, backgroundColor: colors.surface, borderRadius: 999, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10, boxShadow: '0 10px 22px -16px rgba(101,52,220,0.55)' },
  searchInput: { flex: 1, minWidth: 0, minHeight: 46, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 15, minHeight: 38, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 8px 18px -14px rgba(101,52,220,0.6)' },
  filterActive: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderColor: 'transparent' },
  filterText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '700' },
  filterCount: { minWidth: 22, textAlign: 'center', overflow: 'hidden', borderRadius: 11, paddingHorizontal: 6, paddingVertical: 1, fontSize: 12, fontWeight: '700', color: colors.green, backgroundColor: colors.soft },
  filterCountActive: { color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.25)' },
  list: { flex: 1 },
  listContent: { paddingTop: 4, paddingBottom: 96 },
  emptyList: { flexGrow: 1 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, marginVertical: 4, paddingHorizontal: 14, paddingVertical: 14, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 12px 26px -20px rgba(101,52,220,0.55)' },
  selectedRow: { backgroundColor: colors.soft, backgroundImage: gradients.soft },
  propertyPill: { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: colors.soft, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.soft, backgroundImage: isDarkTheme() ? 'linear-gradient(135deg, #3B2B58, #4C2649)' : 'linear-gradient(135deg, #EFE7FE, #FDE8F6)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface, boxShadow: '0 8px 16px -12px rgba(101,52,220,0.7)' },
  avatarText: { color: colors.green, fontSize: 21, fontWeight: '800' },
  chatSummary: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatName: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontWeight: '700' },
  time: { fontSize: 11, color: colors.muted },
  timeUnread: { color: colors.green, fontWeight: '700' },
  previewUnread: { color: colors.ink, fontWeight: '700' },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  unreadBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  property: { fontSize: 12, fontWeight: '600', color: colors.green },
  preview: { fontSize: 14, color: colors.muted },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 28 },
  emptyTitle: { fontSize: 22, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 22, color: colors.muted, textAlign: 'center', maxWidth: 340 },
  browse: { backgroundColor: colors.green, backgroundImage: gradients.primary, paddingHorizontal: 20, paddingVertical: 13, borderRadius: 24, marginTop: 6 },
  browseText: { color: 'white', fontWeight: '700', fontSize: 14 },
  inboxFooter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, padding: 14, borderTopWidth: 1, borderTopColor: colors.line },
  footerText: { color: colors.muted, fontSize: 11 },
  threadPane: { flex: 1, minWidth: 0, minHeight: 0, backgroundColor: colors.background },
  thread: { flex: 1, minHeight: 0 },
  threadHeader: { flexShrink: 0, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.green, backgroundImage: gradients.primary, paddingHorizontal: 8, paddingVertical: 8 },
  headerText: { flex: 1, minWidth: 0, gap: 4 },
  headerName: { color: '#FFFFFF', fontSize: 17 },
  headerSub: { color: 'rgba(255,255,255,0.78)', fontSize: 13 },
  messageScroll: { flex: 1 },
  messageContent: { padding: 12, paddingBottom: 16 },
  conversationNote: { alignSelf: 'center', textAlign: 'center', fontSize: 11.5, color: '#54656F', backgroundColor: '#FFEECD', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, marginBottom: 10 },
  messages: { gap: 10 },
  bubble: { maxWidth: '82%', paddingHorizontal: 9, paddingTop: 6, paddingBottom: 4, borderRadius: 9, gap: 2, boxShadow: '0 1px 0.5px rgba(11,20,26,0.13)' },
  buyer: { alignSelf: 'flex-end', backgroundColor: colors.sage, borderTopRightRadius: 0 },
  seller: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderTopLeftRadius: 0 },
  messageText: { fontSize: 15, lineHeight: 21, color: '#2E2945' },
  timeRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6 },
  messageTime: { alignSelf: 'flex-end', color: '#667781', fontSize: 11 },
  composer: { backgroundColor: 'transparent', paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  messageInput: { flex: 1, minHeight: 46, maxHeight: 130, backgroundColor: '#FFFFFF', borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 16, color: '#2E2945' },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  error: { padding: 14, gap: 6 },
  errorText: { color: colors.danger, fontSize: 13, padding: 8 },
  link: { color: colors.green, fontWeight: '700' },
}));
