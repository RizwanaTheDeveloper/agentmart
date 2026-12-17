import { gradients } from './palette';
import { BrandLockup } from './BrandLogo';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { Image, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { unreadCount, useChatRead } from './chat-read';
import { useNotifications } from './notifications';
import { useBuyer } from './state';
import { useAuth } from './auth/AuthProvider';
import { colors, themed } from './theme';
import { t } from './i18n';
import { registerEnabled } from './register';
import AssistantChat from './AssistantChat';

const destinations = [
  { path: '/discover', label: 'Discover', icon: 'search-outline' },
  { path: '/tools?view=map', label: 'Map', icon: 'map-outline' },
  { path: '/legal', label: 'Legal', icon: 'shield-checkmark-outline' },
  { path: '/master-plan', label: 'CRDA master plan', icon: 'layers-outline' },
  { path: '/planner', label: 'Planner', icon: 'home-outline' },
  { path: '/saved', label: 'Saved', icon: 'heart-outline' },
  { path: '/compare', label: 'Compare', icon: 'git-compare-outline' },
  { path: '/calculators', label: 'Calculator', icon: 'calculator-outline' },
  { path: '/auctions', label: 'Bank auctions', icon: 'hammer-outline' },
  { path: '/notifications', label: 'Notifications', icon: 'notifications-outline' },
  { path: '/chats', label: 'Chats', icon: 'chatbubbles-outline' },
  { path: '/drafts', label: 'Drafts', icon: 'document-text-outline' },
  { path: '/tools?view=home', label: 'Settings', icon: 'settings-outline' },
  { path: '/profile', label: 'Profile', icon: 'person-circle-outline' },
] as const;

export default function BuyerNavigation({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const activePath = pathname === '/tools' && view === 'legal' ? '/legal' : pathname === '/tools' ? `/tools?view=${['map', 'crda'].includes(view || '') ? view : 'home'}` : pathname;
  const { width, fontScale } = useWindowDimensions();
  const desktop = width / Math.max(fontScale, 1) >= 1000;
  const [open, setOpen] = useState(false);
  // Bank auctions come from India Property Register, so the menu shows them only when the server has its key.
  const [auctions, setAuctions] = useState(false);
  useEffect(() => { let active = true; void registerEnabled().then(on => { if (active) setAuctions(on); }); return () => { active = false; }; }, []);
  // The bottom bar must not ride up above the keyboard while typing.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const store = useBuyer(), auth = useAuth(), { unread } = useNotifications({ poll: true });
  const chatReadState = useChatRead();
  const unreadChats = chatReadState.loaded ? store.enquiries.reduce((total, e) => total + unreadCount(e, chatReadState.read), 0) : 0;
  const user = auth.session?.user;
  useEffect(() => {
    if (Platform.OS !== 'web' || !open || desktop) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
    };
    document.addEventListener('keydown', closeOnEscape, true);
    return () => document.removeEventListener('keydown', closeOnEscape, true);
  }, [open, desktop]);

  function navigation(drawer: boolean) {
    return <SafeAreaView edges={drawer ? ['top', 'left', 'bottom'] : ['left', 'bottom']} style={[s.sidebar, drawer && { width: Math.min(Math.round(width * 0.78), 340) }]}>
      <View style={s.profile}>
        <View style={s.profileTop}>
          <View style={s.logoPlate}><BrandLockup width={170} /></View>
          {drawer && <Pressable accessibilityRole="button" accessibilityLabel="Close buyer navigation" onPress={() => setOpen(false)} style={s.iconButton}><Ionicons name="close-outline" color="#FFFFFF" size={26} /></Pressable>}
        </View>
        <Text numberOfLines={1} style={s.profileName}>{user?.name || t('Welcome to iSmart Realty')}</Text>
        {!!user?.email && <Text numberOfLines={1} style={s.profileEmail}>{user.email}</Text>}
        {!user && <Pressable accessibilityRole="button" accessibilityLabel={t('Sign in')} onPress={() => { setOpen(false); router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); }}><Text style={s.profileLink}>{t('Sign in')}</Text></Pressable>}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={s.sidebarScroll} contentContainerStyle={s.sidebarContent}>
        {destinations.filter(item => item.path !== '/auctions' || auctions).map(item => {
          const selected = item.path === activePath || (item.path === '/discover' && pathname.startsWith('/property/'));
          const count = item.path === '/saved' ? store.saved.length : item.path === '/compare' ? store.compared.length : item.path === '/drafts' ? store.drafts.length : item.path === '/notifications' ? unread : 0;
          return <Pressable key={item.path} accessibilityRole="button" accessibilityLabel={`Buyer ${item.label}`} accessibilityState={{ selected }} aria-pressed={selected} onPress={() => { setOpen(false); router.navigate(item.path); }} style={({ pressed }) => [s.item, selected && s.selected, pressed && s.pressed]}>
            <Ionicons name={item.icon} size={22} color={selected ? '#FFFFFF' : 'rgba(255,255,255,0.88)'} />
            <Text style={[s.itemText, selected && s.selectedText]}>{t(item.label)}</Text>
            {count > 0 && <View style={s.badge}><Text style={s.badgeText}>{count}</Text></View>}
            {item.path === '/chats' && unreadChats > 0 && <View accessibilityLabel={`${unreadChats} new messages`} style={s.unreadBadge}><Text style={s.unreadBadgeText}>{unreadChats > 99 ? '99+' : unreadChats}</Text></View>}
          </Pressable>;
        })}
      </ScrollView>
    </SafeAreaView>;
  }

  return <View style={s.layout}>
    {desktop && navigation(false)}
    <View style={s.main}>
      {!desktop && <SafeAreaView edges={['left', 'right']} style={s.mobileBar}><Pressable accessibilityRole="button" accessibilityLabel="Open buyer navigation" aria-expanded={open} onPress={() => setOpen(true)} style={s.menuButton}><Ionicons name="menu-outline" size={26} color={colors.green} /><Text style={s.menuText}>{t('Menu')}</Text></Pressable><View style={{ flex: 1 }} /><Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'} onPress={() => router.navigate('/notifications')} style={s.iconButton}><Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={25} color={colors.green} />{unread > 0 && <View style={s.bellBadge}><Text style={s.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text></View>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="Buyer profile" onPress={() => router.navigate('/profile')} style={s.iconButton}><Ionicons name="person-circle-outline" size={29} color={colors.green} /></Pressable></SafeAreaView>}
      {/* Dock the assistant so the page and navigation remain usable during a conversation. */}
      <AssistantChat hideButton={keyboardOpen}>{children}</AssistantChat>
      {!desktop && !keyboardOpen && <SafeAreaView edges={['bottom', 'left', 'right']} style={s.bottomBar}><View style={s.bottomItems}>{['/discover', '/saved', '/planner', '/chats', '/tools?view=home'].map(path => destinations.find(d => d.path === path)!).map(item => {
        const selected = item.path === activePath;
        return <Pressable key={item.path} accessibilityRole="button" accessibilityLabel={`Quick ${item.label}`} accessibilityState={{ selected }} onPress={() => router.navigate(item.path)} style={({ pressed }) => [s.bottomItem, pressed && s.pressed]}><View style={[s.bottomHalo, selected && { backgroundColor: colors.soft }]}><View style={[s.bottomIcon, selected && { backgroundColor: colors.green }]}><Ionicons name={item.icon} size={21} color={selected ? 'white' : colors.muted} /></View></View><Text style={[s.bottomLabel, selected && { color: colors.green, fontWeight: '700' }]}>{t(item.label)}</Text></Pressable>;
      })}</View></SafeAreaView>}
    </View>
    <Modal visible={!desktop && open} transparent animationType="fade" onRequestClose={() => setOpen(false)} supportedOrientations={['portrait', 'landscape']}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss buyer navigation" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        {navigation(true)}
      </View>
    </Modal>
  </View>;
}

const s = themed(() => StyleSheet.create({
  bottomBar: { userSelect: 'none', borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line },
  bottomItems: { flexDirection: 'row', paddingVertical: 5 },
  bottomItem: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
  // The selected tab: a small purple circle inside a pale ring. A solid colour is used because a gradient background ignores the rounded corners on some phones.
  bottomHalo: { padding: 2, borderRadius: 17, overflow: 'hidden' },
  bottomIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bottomLabel: { fontSize: 11, color: colors.muted },
  layout: { flex: 1, flexDirection: 'row', backgroundColor: colors.background, backgroundImage: gradients.page },
  main: { flex: 1, minWidth: 0 },
  sidebar: { width: 260, backgroundColor: colors.green, backgroundImage: gradients.primary, flexShrink: 0, height: '100%' },
  profile: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18, gap: 4, marginBottom: 8 },
  profileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 },
  logoPlate: { backgroundColor: '#FFFFFF', borderRadius: 18, paddingHorizontal: 6, overflow: 'hidden' },
  avatar: { width: 64, height: 64, borderRadius: 18, backgroundColor: '#E1F0FA', overflow: 'hidden' },
  profileName: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  profileEmail: { color: 'rgba(255,255,255,0.82)', fontSize: 13 },
  profileLink: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 4 },
  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, gap: 10 },
  brand: { color: colors.ink, fontSize: 19, fontWeight: '800', letterSpacing: -1 },
  eyebrow: { color: '#c6cdd5', fontSize: 8, letterSpacing: 1.5, marginTop: 4 },
  sidebarContent: { paddingBottom: 16 },
  sidebarScroll: { ...({ scrollbarWidth: 'none' } as object) },
  section: { color: '#a8b2be', fontSize: 9, fontWeight: '600', letterSpacing: 1, padding: 6, marginTop: 6, marginBottom: 2 },
  item: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 18, paddingVertical: 12, paddingHorizontal: 20 },
  selected: { backgroundColor: 'rgba(255,255,255,0.24)' },
  pressed: { opacity: 0.75 },
  itemText: { color: 'rgba(255,255,255,0.88)', fontSize: 15, flex: 1 },
  selectedText: { color: '#FFFFFF', fontWeight: '600' },
  unreadBadge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#25D366', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  unreadBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  badge: { borderRadius: 8, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', minWidth: 28, paddingHorizontal: 8, paddingVertical: 2, alignItems: 'center' },
  badgeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  bellBadgeText: { color: colors.deep, fontWeight: '700', fontSize: 12 },
  sidebarFooter: { padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' },
  footerText: { color: '#bac2cc', fontSize: 11, lineHeight: 16, flex: 1 },
  mobileBar: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  menuButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  bellBadge: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  menuText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  current: { color: colors.muted, fontSize: 14, flexShrink: 1 },
  iconButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: '#0F172Ab3', flexDirection: 'row' },
}));
