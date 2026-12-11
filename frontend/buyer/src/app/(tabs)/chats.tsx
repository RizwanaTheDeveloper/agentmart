import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '../../AppText';
import { buyerApi, type BuyerEnquiry } from '../../api';
import type { BuyerListing } from '../../data/listings';
import { useAuth } from '../../auth/AuthProvider';
import { chatRead, type ReadMap } from '../../chat-read';
import { useBuyer } from '../../state';
import { colors, fonts, themed } from '../../theme';
import { t } from '../../i18n';

export default function Chats() {
  const store = useBuyer();
  const account = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const desktop = width / Math.max(fontScale, 1) >= 1100;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Unread' | 'Read'>('All');
  const { id, propertyId } = useLocalSearchParams<{ id?: string; propertyId?: string }>();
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
  const active = enquiries.find(e => e.id === id);
  // Opened from a property's Chat button: show that property's conversation, or a new one to start.
  const forProperty = propertyId && !id ? enquiries.find(e => e.propertyId === propertyId) : undefined;
  const newChatProperty = propertyId && !id && !forProperty ? store.listings.find(p => p.id === propertyId) : undefined;
  const title = (e: BuyerEnquiry) => store.listings.find(p => p.id === e.propertyId)?.title || t('Property conversation');
  const seller = (e: BuyerEnquiry) => store.listings.find(p => p.id === e.propertyId)?.seller || title(e);
  const connecting = account.restoring || (!!account.session && account.session.user.role === 'BUYER' && !token);
  useEffect(() => { if (forProperty) router.replace({ pathname: '/chats', params: { id: forProperty.id } }); }, [forProperty?.id]);
  // Unread = the latest message is from the seller and arrived after the buyer last opened that chat.
  const [read, setRead] = useState<ReadMap>({});
  const [readLoaded, setReadLoaded] = useState(false);
  useEffect(() => { void chatRead.load().then(map => { setReadLoaded(true); setRead(prev => ({ ...map, ...prev })); }); }, []);
  const lastAt = (e: BuyerEnquiry) => { const last = e.messages?.at(-1); return last ? Date.parse(last.at) || 0 : 0; };
  const isUnread = (e: BuyerEnquiry) => e.messages?.at(-1)?.from === 'seller' && lastAt(e) > (read[e.id] || 0);
  useEffect(() => {
    if (!id || !readLoaded) return;
    const open = enquiries.find(e => e.id === id);
    if (!open) return;
    const at = lastAt(open);
    if (at <= (read[id] || 0)) return;
    const timer = setTimeout(() => { const next = { ...read, [id]: at }; setRead(next); void chatRead.save(next); }, 0);
    return () => clearTimeout(timer);
  }, [id, enquiries, read, readLoaded]);
  const counts = { All: enquiries.length, Unread: enquiries.filter(isUnread).length, Read: enquiries.filter(e => !isUnread(e)).length };
  const filtered = [...enquiries].sort((a, b) => Date.parse(b.updated || b.created) - Date.parse(a.updated || a.created)).filter(e => {
    return (filter === 'All' || (filter === 'Unread' ? isUnread(e) : filter === 'Read' ? !isUnread(e) : true)) && `${title(e)} ${seller(e)} ${e.messages?.at(-1)?.body || e.message}`.toLowerCase().includes(search.trim().toLowerCase());
  });
  return <KeyboardAvoidingView style={c.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><View style={c.workspace}>
    {(desktop || (!id && !propertyId)) && <View style={[c.inbox, desktop ? c.desktopInbox : c.mobileInbox]}>
      <View style={c.toolbar}><Text accessibilityRole="header" style={c.title}>{t('Enquiries')}</Text><View style={c.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Refresh enquiries')} disabled={loading || !token} onPress={() => void refresh()} style={c.iconButton}><Ionicons name="refresh-outline" size={22} color={colors.green} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('New enquiry')} onPress={() => router.navigate('/discover')} style={c.iconButton}><Ionicons name="create-outline" size={24} color={colors.green} /></Pressable>
      </View></View>
      <View style={c.search}><Ionicons name="search-outline" size={19} color={colors.muted} /><TextInput accessibilityLabel={t('Search enquiries')} placeholder={t('Search enquiries')} placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={c.searchInput} /></View>
      <View style={c.filters}>{(['All', 'Unread', 'Read'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityLabel={t(`${item} enquiries`)} accessibilityState={{ selected: filter === item }} onPress={() => setFilter(item)} style={[c.filter, item === filter && c.filterActive]}><Text style={[c.filterText, item === filter && c.filterTextActive]}>{t(item)}<Text style={{ marginLeft: 10 }}>{"   "}{counts[item]}</Text></Text></Pressable>)}</View>
      {!!error && <View style={c.error}><Text accessibilityRole="alert" style={c.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void refresh()}><Text style={c.link}>{t('Retry')}</Text></Pressable></View>}
      <ScrollView keyboardShouldPersistTaps="handled" style={c.list} contentContainerStyle={!filtered.length ? c.emptyList : undefined}>
        {filtered.length ? filtered.map(e => {
          const last = e.messages?.at(-1);
          return <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Open enquiry about ${title(e)}`} accessibilityState={{ selected: e.id === id }} onPress={() => router.push({ pathname: '/chats', params: { id: e.id } })} style={({ pressed }) => [c.chatRow, (e.id === id || pressed) && c.selectedRow]}>
            <Avatar name={seller(e)} />
            <View style={c.chatSummary}><View style={c.row}><Text numberOfLines={1} style={c.chatName}>{seller(e)}</Text><Text style={c.time}>{chatDate(e.updated || e.created)}</Text></View>
              <Text numberOfLines={1} style={c.property}>{title(e)}</Text><Text numberOfLines={1} style={[c.preview, isUnread(e) && { color: colors.ink, fontWeight: '700' }]}>{last?.from === 'buyer' ? `${t('You')}: ` : ''}{last?.body || e.message}</Text>
            </View>
          </Pressable>;
        }) : <View style={c.empty}>
          {connecting || loading ? <><ActivityIndicator color={colors.green} /><Text style={c.emptyTitle}>{t('Loading your enquiries…')}</Text></> : <><Ionicons name={search ? 'search-outline' : 'chatbubbles-outline'} size={48} color={colors.green} /><Text style={c.emptyTitle}>{search || filter !== 'All' ? t('No matching enquiries') : t('No enquiries yet')}</Text><Text style={c.emptyText}>{search || filter !== 'All' ? t('Try another search or filter.') : t('Start a conversation from a property. Your messages will appear here.')}</Text>{!search && filter === 'All' && <Pressable accessibilityRole="button" onPress={() => router.navigate('/discover')} style={c.browse}><Text style={c.browseText}>{t('Explore properties')}</Text></Pressable>}</>}
        </View>}
      </ScrollView>
      <View style={c.inboxFooter}><Ionicons name="chatbubble-outline" size={14} color={colors.muted} /><Text style={c.footerText}>{t('Conversations stay inside AgentMart')}</Text></View>
    </View>}
    {(desktop || !!id || !!propertyId) && <View style={c.threadPane}>{active ? <ChatThread key={`${token}:${active.id}`} enquiry={active} title={title(active)} seller={seller(active)} token={token} refresh={refresh} /> : newChatProperty && !connecting && !loading ? <NewChat key={newChatProperty.id} property={newChatProperty} refresh={refresh} /> : <View style={c.empty}>
      {(id || propertyId) && (connecting || loading) ? <ActivityIndicator color={colors.green} /> : <Ionicons name="chatbubbles-outline" size={68} color={colors.green} />}
      <Text style={c.emptyTitle}>{id || propertyId ? connecting || loading ? t('Loading conversation…') : t('Conversation unavailable') : t('AgentMart enquiries')}</Text>
      <Text style={c.emptyText}>{id || propertyId ? t('Your conversations will appear when they finish syncing.') : t('Choose an enquiry to read and reply. No mobile numbers are shared.')}</Text>
      {(!!id || !!propertyId) && <Pressable accessibilityRole="button" onPress={() => router.replace('/chats')} style={c.browse}><Text style={c.browseText}>{t('All enquiries')}</Text></Pressable>}
    </View>}</View>}
  </View></KeyboardAvoidingView>;
}

function Avatar({ name }: { name: string }) {
  return <View style={c.avatar}><Text style={c.avatarText}>{name.trim().slice(0, 1).toUpperCase() || 'S'}</Text></View>;
}

function chatDate(at: string) {
  const date = new Date(at);
  return date.toDateString() === new Date().toDateString() ? date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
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
    <View style={c.threadHeader}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to enquiries')} onPress={() => router.replace('/chats')} style={c.iconButton}><Ionicons name="arrow-back" size={23} color={colors.green} /></Pressable><Avatar name={seller} /><View style={c.headerText}><Text numberOfLines={1} style={c.chatName}>{seller}</Text><Text numberOfLines={1} style={c.preview}>{title}</Text></View></View>
    <ScrollView ref={scroll} style={c.messageScroll} contentContainerStyle={c.messageContent} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
    <Text style={c.conversationNote}>{t('Chat inside AgentMart · No mobile numbers shared')}</Text>
    {messages.length >= 50 && <Text style={c.conversationNote}>{t('Showing the latest 50 messages.')}</Text>}
    <View accessibilityLiveRegion="polite" style={c.messages}>{messages.map((m, index) => <View key={`${m.at}:${index}`} style={[c.bubble, m.from === 'buyer' ? c.buyer : c.seller]}>
      <Text selectable style={c.messageText}>{m.body}</Text><Text style={c.messageTime}>{new Date(m.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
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
function NewChat({ property, refresh }: { property: BuyerListing; refresh: () => Promise<void> }) {
  const store = useBuyer();
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [sending, setSending] = useState(false);
  const requestId = useRef(''), pending = useRef(false);
  async function send() {
    if (pending.current || !message.trim()) return;
    pending.current = true; setSending(true); setError('');
    requestId.current ||= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const chatId = await store.sendEnquiry(property.id, message.trim(), requestId.current);
      setMessage(''); requestId.current = '';
      await refresh();
      router.replace({ pathname: '/chats', params: { id: chatId } });
    } catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setSending(false); }
  }
  const seller = property.seller || property.title;
  return <View style={c.thread}>
    <View style={c.threadHeader}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to chats')} onPress={() => router.replace('/chats')} style={c.iconButton}><Ionicons name="arrow-back" size={23} color={colors.green} /></Pressable><Avatar name={seller} /><View style={c.headerText}><Text numberOfLines={1} style={c.chatName}>{seller}</Text><Text numberOfLines={1} style={c.preview}>{property.title}</Text></View></View>
    <ScrollView style={c.messageScroll} contentContainerStyle={c.messageContent} keyboardShouldPersistTaps="handled">
      <Text style={c.conversationNote}>{t('Chat inside AgentMart · No mobile numbers shared')}</Text>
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
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14 },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  actions: { flexDirection: 'row', gap: 4 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  search: { marginHorizontal: 16, backgroundColor: colors.background, borderRadius: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 46, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  filters: { flexDirection: 'row', gap: 8, padding: 16 },
  filter: { paddingHorizontal: 16, minHeight: 36, justifyContent: 'center', borderRadius: 20, backgroundColor: colors.background },
  filterActive: { backgroundColor: '#D9F1E5' },
  filterText: { color: colors.muted, fontSize: 14 },
  filterTextActive: { color: colors.green, fontWeight: '700' },
  list: { flex: 1 },
  emptyList: { flexGrow: 1 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  selectedRow: { backgroundColor: colors.soft },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#CDE8E3', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.green, fontSize: 21, fontWeight: '700' },
  chatSummary: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatName: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontWeight: '700' },
  time: { fontSize: 11, color: colors.muted },
  property: { fontSize: 12, color: colors.green },
  preview: { fontSize: 14, color: colors.muted },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 28 },
  emptyTitle: { fontSize: 22, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 22, color: colors.muted, textAlign: 'center', maxWidth: 340 },
  browse: { backgroundColor: colors.green, paddingHorizontal: 20, paddingVertical: 13, borderRadius: 24, marginTop: 6 },
  browseText: { color: 'white', fontWeight: '700', fontSize: 14 },
  inboxFooter: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, padding: 14, borderTopWidth: 1, borderTopColor: colors.line },
  footerText: { color: colors.muted, fontSize: 11 },
  threadPane: { flex: 1, minWidth: 0, backgroundColor: '#EEF4F3' },
  thread: { flex: 1, minHeight: 0 },
  threadHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F5F8F7', paddingHorizontal: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerText: { flex: 1, minWidth: 0, gap: 4 },
  messageScroll: { flex: 1 },
  messageContent: { padding: 18, paddingBottom: 24 },
  conversationNote: { alignSelf: 'center', textAlign: 'center', fontSize: 11, color: colors.muted, backgroundColor: '#E7F3F1', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, marginBottom: 14 },
  messages: { gap: 10 },
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, gap: 5 },
  buyer: { alignSelf: 'flex-end', backgroundColor: '#CDE8E3', borderTopRightRadius: 3 },
  seller: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderTopLeftRadius: 3 },
  messageText: { fontSize: 15, lineHeight: 23, color: colors.ink },
  messageTime: { alignSelf: 'flex-end', color: colors.muted, fontSize: 10 },
  composer: { backgroundColor: '#F5F8F7', padding: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  messageInput: { flex: 1, minHeight: 46, maxHeight: 130, backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  error: { padding: 14, gap: 6 },
  errorText: { color: colors.danger, fontSize: 13, padding: 8 },
  link: { color: colors.green, fontWeight: '700' },
}));
