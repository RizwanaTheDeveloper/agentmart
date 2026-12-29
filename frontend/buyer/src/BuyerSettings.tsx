import { gradients, isDarkTheme } from './palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { KeyboardAwareScrollView, KeyboardProvider } from 'react-native-keyboard-controller';
import { Children, cloneElement, isValidElement, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { useAuth } from './auth/AuthProvider';
import { useNotificationPrefs, type NotificationPrefs } from './buyer-settings';
import { faqs } from './help-faqs';
import { legalUpdated, privacy, terms } from './legal';
import { currencies } from './currency';
import { languages, setAppPref, useAppPrefs, type AppPrefs } from './app-preferences';
import { t } from './i18n';
import { preloadTranslations } from './runtime-translate';
import MobileNumberForm from './MobileNumberForm';
import ChangePasswordForm from './ChangePasswordForm';
import { ProfileAvatar } from './ProfileAvatar';
import { useBuyer } from './state';
import { colors, themed } from './theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

// Buyer settings: account, notifications, enquiries, security and help.
// Rows marked "Soon" are features the account service does not support yet; they are shown but cannot be tapped.
// Labels are written in English and translated where they are drawn (Section, Row, Note, Field, Sheet).
export default function BuyerSettings() {
  const auth = useAuth(), buyer = useBuyer();
  const user = auth.session?.user || buyer.session?.user;
  const phone = auth.session?.user.phone || '';
  // Notifications are built from the buyer workspace session (see notifications.ts), so their switches use the same id.
  const noticeUserId = buyer.session?.user.id || '';
  const notify = useNotificationPrefs(noticeUserId);
  const [sheet, setSheet] = useState<'' | 'profile' | 'about' | 'help' | 'legal' | 'password'>('');
  const [openFaq, setOpenFaq] = useState(-1);
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy'>('terms');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const version = Constants.expoConfig?.version || '';
  // App preferences: language, theme and distance unit. Choosing one redraws the app and comes back here.
  const { prefs } = useAppPrefs();
  const [picker, setPicker] = useState<'' | keyof AppPrefs>('');
  const [prefError, setPrefError] = useState('');
  const choices: { [K in keyof AppPrefs]: { title: string; options: { value: AppPrefs[K]; label: string; caption?: string }[] } } = {
    language: { title: 'Language', options: languages.map(item => ({ value: item.value, label: item.native, caption: item.value === 'en' ? undefined : item.label })) },
    theme: { title: 'Theme', options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System default', caption: 'Follows your phone setting' }] },
    currency: { title: 'Currency', options: currencies.map(item => ({ value: item.code, label: item.symbol ? `${item.code} (${item.symbol})` : item.code, caption: item.name })) },
    distance: { title: 'Distance unit', options: [{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }] },
  };
  const chosen = <K extends keyof AppPrefs>(name: K) => choices[name].options.find(option => option.value === prefs[name])?.label || '';
  async function choose<K extends keyof AppPrefs>(name: K, value: AppPrefs[K]) {
    setPrefError('');
    if (value === prefs[name]) { setPicker(''); return; }
    setPicker('');
    try { await setAppPref(name, value, '/tools?view=home'); }
    catch { setPrefError(t('Could not save this setting on your device. Please try again.')); }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      // Account first: while the account is still signed in, the buyer workspace would link itself back to it (state.tsx).
      await auth.signOut();
      await buyer.signOut();
      buyer.browse(false);
      router.replace({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); // straight to the sign-in screen
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  // Sign out asks first in a dialog centred on the screen, the same as Seller Studio's.
  const [confirmOut, setConfirmOut] = useState(false);
  const confirmSignOut = () => setConfirmOut(true);

  // Delete account: the buyer data on the listings server first (it needs the account to link), then the account itself.
  async function deleteAccount() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await buyer.deleteData();
      await auth.deleteAccount();
      router.replace({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } });
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const confirmDelete = () => setConfirmDeleteOpen(true);

  const toggle = (name: keyof NotificationPrefs, label: string, caption: string, icon: IconName) => <Row icon={icon} label={label} caption={caption}
    right={<Switch style={!noticeUserId || !notify.ready ? { opacity: 0.45 } : undefined} accessibilityLabel={t(label)} value={notify.prefs[name]} disabled={!noticeUserId || !notify.ready} onValueChange={on => notify.set(name, on)} trackColor={{ true: colors.green, false: colors.line }} thumbColor="white" ios_backgroundColor={colors.line}
      /* On the web the "on" knob has its own colour (teal by default), so it is set to white like on phones. */
      {...(Platform.OS === 'web' ? { activeThumbColor: 'white', activeTrackColor: colors.green } : {})} />} />;

  return <ScrollView style={st.screen} contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
    <Text accessibilityRole="header" style={st.title}>{t('Settings')}</Text>

    {/* Profile */}
    <View style={st.profile}>
      {/* Soft bubbles on the gradient card */}
      <View pointerEvents="none" style={[st.bubble, { width: 150, height: 150, right: -40, top: -60 }]} />
      <View pointerEvents="none" style={[st.bubble, { width: 90, height: 90, right: 70, bottom: -50, opacity: 0.7 }]} />
      {auth.restoring || !user ? <ActivityIndicator color="white" accessibilityLabel={t('Loading your account')} /> : <>
        <View style={st.identity}>
          <View style={st.avatarRing}><ProfileAvatar userId={user.id} name={user.name || user.email} size={60} backgroundColor="#EFE7FB" textColor="#6534DC" /></View>
          <View style={st.details}>
            <View style={st.nameRow}><Text numberOfLines={1} style={st.name}>{user.name}</Text><View style={st.badge}><Text style={st.badgeText}>{t('Buyer')}</Text></View></View>
            <Text numberOfLines={1} style={st.heroMeta}>{user.email}</Text>
            {!!phone && <Text numberOfLines={1} style={st.heroMeta}>{`+91 ${phone}`}</Text>}
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setSheet('profile')} style={({ pressed }) => [st.outline, pressed && st.pressed]}><Ionicons name="create-outline" size={18} color="#6534DC" /><Text style={st.outlineText}>{t('Edit profile')}</Text></Pressable>
      </>}
    </View>

    <Section tight title="Notifications">
      <Row icon="notifications-outline" label="All notifications" caption={Object.values(notify.prefs).every(Boolean) ? 'On. Turn off to stop every notification.' : Object.values(notify.prefs).some(Boolean) ? 'Some are on. Turn on to get all of them.' : 'Off. Turn on to get notifications.'}
        right={<Switch style={!noticeUserId || !notify.ready ? { opacity: 0.45 } : undefined} accessibilityLabel={t('All notifications')} value={Object.values(notify.prefs).every(Boolean)} disabled={!noticeUserId || !notify.ready} onValueChange={on => notify.setAll(on)} trackColor={{ true: colors.green, false: colors.line }} thumbColor="white" ios_backgroundColor={colors.line} {...(Platform.OS === 'web' ? { activeThumbColor: 'white', activeTrackColor: colors.green } : {})} />} />
      {toggle('replies', 'Seller responses', 'When a seller replies to your enquiry', 'chatbubble-ellipses-outline')}
      {toggle('status', 'Enquiry updates', 'When an enquiry is accepted or declined', 'checkmark-done-outline')}
      {toggle('followUps', 'Site visit and follow-up reminders', 'When a seller plans a follow-up with you', 'calendar-outline')}
      {toggle('listings', 'New property recommendations', 'New listings matching properties you viewed and your preferred location', 'sparkles-outline')}
      {toggle('savedSearches', 'Saved search alerts', 'New listings that match a search you saved', 'bookmark-outline')}
      {toggle('priceDrops', 'Price drops', 'When a property you saved gets cheaper', 'trending-down-outline')}
      {toggle('visits', 'Site visit reminders', 'A day before and two hours before a confirmed visit', 'alarm-outline')}
      {toggle('promotions', 'Promotional notifications', 'Every new property listed on the app, wherever it is', 'megaphone-outline')}
      {!noticeUserId ? <Note text="Sign in to choose which notifications you get." /> : notify.error ? <Note text={notify.error} error /> : null}
    </Section>

    <Section tight title="AI agent & enquiries">
      <Row icon="chatbubbles-outline" label="Enquiries" caption="Your enquiries and seller replies" onPress={() => router.navigate('/enquiries')} />
      <Row icon="wallet-outline" label="Wallet" caption="Your balance and coin packs" onPress={() => router.navigate('/coins')} />
    </Section>

    <Section tight title="App preferences">
      <Row icon="globe-outline" label="Language" value={chosen('language')} onPress={() => { preloadTranslations(languages.map(item => item.value)); setPicker('language'); }} />
      <Row icon="contrast-outline" label="Theme" value={t(chosen('theme'))} onPress={() => setPicker('theme')} />
      <Row icon="cash-outline" label="Currency" value={chosen('currency')} onPress={() => setPicker('currency')} />
      <Row icon="speedometer-outline" label="Distance unit" value={t(chosen('distance'))} onPress={() => setPicker('distance')} />
      {!!prefError && <Note text={prefError} error />}
    </Section>

    <Section tight title="Privacy & security">
      {auth.session ? <Row icon="key-outline" label="Change password" onPress={() => setSheet('password')} /> : <Row icon="key-outline" label="Change password" caption="Sign in to change your password" onPress={() => router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } })} />}
      {auth.session && <Row icon="trash-outline" label="Delete account" caption={busy ? 'Deleting your account…' : undefined} danger onPress={busy ? undefined : confirmDelete} />}
    </Section>

    <Section tight title="Help & support">
      <Row icon="help-circle-outline" label="Help centre & FAQs" caption="Frequently asked questions" onPress={() => { setOpenFaq(-1); setSheet('help'); }} />
      <Row icon="document-lock-outline" label="Terms & privacy policy" onPress={() => { setLegalTab('terms'); setSheet('legal'); }} />
      <Row icon="information-circle-outline" label="About iSmart Realty" onPress={() => setSheet('about')} />
      {!!version && <Row icon="phone-portrait-outline" label="App version" value={version} />}
    </Section>

    {!!user && <>
      {/* Sign out, last on the page as in Seller Studio: asks first, then opens the login / sign-up screen. */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('Sign out')} disabled={busy} onPress={confirmSignOut} style={({ pressed }) => [st.logout, (pressed || busy) && st.pressed]}>
        {busy ? <ActivityIndicator color="white" /> : <Ionicons name="log-out-outline" size={22} color="white" />}
        <Text style={st.logoutText}>{busy ? t('Signing out…') : t('Sign out')}</Text>
      </Pressable>
    </>}

    {!!error && <Text accessibilityRole="alert" style={st.errorText}>{error}</Text>}

    <Modal visible={confirmOut} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setConfirmOut(false)}>
      <View style={st.dialogScrim}>
        <Pressable accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={() => setConfirmOut(false)} />
        <View accessibilityViewIsModal style={st.dialog}>
          <View style={st.dialogRing}><View style={st.dialogIcon}><Ionicons name="log-out-outline" size={26} color={colors.danger} /></View></View>
          <Text accessibilityRole="header" style={st.dialogTitle}>{t('Sign out of iSmart Realty?')}</Text>
          <Text style={st.dialogText}>{t('You will need to sign in again to see your saved properties and enquiries.')}</Text>
          <View style={st.dialogActions}>
            <Pressable accessibilityRole="button" onPress={() => { setConfirmOut(false); void signOut(); }} style={({ pressed }) => [st.dialogDanger, pressed && st.dialogPressed]}><Text style={st.dialogDangerText}>{t('Sign out')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmOut(false)} style={({ pressed }) => [st.dialogCancel, pressed && st.dialogPressed]}><Text style={st.dialogCancelText}>{t('Cancel')}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
    <Modal visible={confirmDeleteOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setConfirmDeleteOpen(false)}>
      <View style={st.dialogScrim}>
        <Pressable accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={() => setConfirmDeleteOpen(false)} />
        <View accessibilityViewIsModal style={st.dialog}>
          <View style={st.dialogRing}><View style={st.dialogIcon}><Ionicons name="trash-outline" size={26} color={colors.danger} /></View></View>
          <Text accessibilityRole="header" style={st.dialogTitle}>{t('Delete your iSmart Realty account?')}</Text>
          <Text style={st.dialogText}>{t('This permanently deletes your account, saved properties, comparisons and drafts. Sellers keep enquiries you already sent, without your name, email or mobile number. This cannot be undone.')}</Text>
          <View style={st.dialogActions}>
            <Pressable accessibilityRole="button" onPress={() => { setConfirmDeleteOpen(false); void deleteAccount(); }} style={({ pressed }) => [st.dialogDanger, pressed && st.dialogPressed]}><Text style={st.dialogDangerText}>{t('Delete account')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmDeleteOpen(false)} style={({ pressed }) => [st.dialogCancel, pressed && st.dialogPressed]}><Text style={st.dialogCancelText}>{t('Cancel')}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>

    <Sheet visible={sheet === 'profile'} title="Edit profile" onClose={() => setSheet('')}>
      {user && <View style={{ gap: 5, marginTop: -8 }}>
        <View style={st.epPhoto}><View style={st.epRing}><ProfileAvatar userId={user.id} name={user.name || user.email} size={92} backgroundColor="#EBB28C" textColor="#2E2945" /></View></View>
        <ProfileField label="Name" value={user.name} />
        <ProfileField label="Email" value={user.email} />
        <ProfileField label="Account type" value={t('Buyer')} />
        {auth.session ? <MobileNumberForm /> : <Note text="Sign in with your iSmart Realty account to add a mobile number." />}
        {!!auth.session && <ProfileLink icon="key-outline" label="Change password" onPress={() => setSheet('password')} />}
      </View>}
    </Sheet>
    <Sheet instant visible={sheet === 'password'} title="Change password" onClose={() => setSheet('')}>
      {sheet === 'password' && <ChangePasswordForm onDone={() => setSheet('')} />}
    </Sheet>
    <Sheet instant visible={sheet === 'help'} title="Help centre & FAQs" onClose={() => setSheet('')}>
      <View style={st.card}>{faqs.map((item, index) => {
        const open = openFaq === index;
        return <View key={item.question} style={st.faq}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenFaq(open ? -1 : index)} style={({ pressed }) => [st.faqQuestion, pressed && { backgroundColor: colors.soft }]}>
            <Text style={[st.rowLabel, { flex: 1 }, open && { color: colors.green, fontWeight: '700' }]}>{t(item.question)}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={open ? colors.green : colors.muted} />
          </Pressable>
          {open && <Text style={st.faqAnswer}>{t(item.answer)}</Text>}
        </View>;
      })}</View>
    </Sheet>
    <Sheet instant visible={sheet === 'legal'} title="Terms & privacy policy" onClose={() => setSheet('')}>
      <View accessibilityRole="tablist" style={st.tabs}>{([['terms', 'Terms of use'], ['privacy', 'Privacy policy']] as const).map(([tab, label]) => {
        const active = legalTab === tab;
        return <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setLegalTab(tab)} style={[st.tab, active && st.tabActive]}><Text style={[st.tabText, active && st.tabTextActive]}>{t(label)}</Text></Pressable>;
      })}</View>
      <Text style={st.meta}>{t('Last updated {date}', { date: legalUpdated })}{prefs.language !== 'en' ? `\n${t('This document is available in English.')}` : ''}</Text>
      {(legalTab === 'terms' ? terms() : privacy()).map(section => <View key={section.heading} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={st.legalHeading}>{section.heading}</Text>
        {section.body.map((line, index) => <Text key={index} style={st.legalBody}>{line}</Text>)}
      </View>)}
    </Sheet>
    <Sheet instant visible={sheet === 'about'} title="About iSmart Realty" onClose={() => setSheet('')}>
      <Text style={st.body}>{t('iSmart Realty helps you discover plots, homes and rentals, research them with maps and CRDA records, and send enquiries to sellers.')}</Text>
      {!!version && <Text style={st.meta}>{t('Version {version}', { version })}</Text>}
    </Sheet>
    {picker !== '' && <Sheet instant visible title={choices[picker].title} onClose={() => setPicker('')}>
      <View style={st.card}>{(choices[picker].options as { value: string; label: string; caption?: string }[]).map(option => {
        const selected = prefs[picker] === option.value;
        return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => void choose(picker, option.value as never)} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.soft }]}>
          <View style={st.rowBody}><Text style={[st.rowLabel, selected && { color: colors.green, fontWeight: '700' }]}>{picker === 'language' || picker === 'currency' ? option.label : t(option.label)}</Text>{!!option.caption && <Text style={st.rowCaption}>{t(option.caption)}</Text>}</View>
          <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.green : colors.muted} />
        </Pressable>;
      })}</View>
      {picker !== 'language' && <Text style={st.meta}>{t('The app redraws to apply your choice.')}</Text>}
    </Sheet>}
  </ScrollView>;
}


function Section({ title, action, children, tight }: { tight?: boolean; title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  return <View style={{ gap: 8, marginTop: tight ? -10 : 0 }}>
    <View style={st.sectionHead}><View style={st.sectionTitleRow}><View style={st.sectionDot} /><Text accessibilityRole="header" style={st.sectionTitle}>{t(title)}</Text></View>{action && <Pressable accessibilityRole="button" accessibilityLabel={`${t(action.label)}: ${t(title)}`} onPress={action.onPress} hitSlop={8}><Text style={st.sectionAction}>{action.label}</Text></Pressable>}</View>
    <View style={st.card}>{withTones(children)}</View>
  </View>;
}

// Each row in a section gets the next pastel colour for its icon (lavender, pink, sky, mint, peach).
function withTones(children: ReactNode) {
  let index = 0;
  return Children.map(children, child => isValidElement(child) && child.type === Row ? cloneElement(child as ReactElement<{ tone?: number }>, { tone: index++ }) : child);
}
const tones = () => isDarkTheme()
  ? [['#3A2C5C', '#C3AEFF'], ['#4A2443', '#F3A3E1'], ['#21354D', '#9CC8F7'], ['#1D3B30', '#86DDB5'], ['#45301E', '#F4B77E']]
  : [['#EFE7FF', '#6534DC'], ['#FDE7F5', '#C02B9E'], ['#E4F0FE', '#2F7BD6'], ['#E3F7EE', '#1E9467'], ['#FFF0E0', '#D2731E']];

function Row({ icon, label, caption, value, count, onPress, right, soon, danger: red, tone = 0 }: { tone?: number; icon: IconName; label: string; caption?: string; value?: string; count?: number; onPress?: () => void; right?: ReactNode; soon?: boolean; danger?: boolean }) {
  const [tint, ink] = tones()[tone % 5];
  const body = <>
    <View style={[st.rowIcon, { backgroundColor: red ? colors.dangerSoft : tint }]}><Ionicons name={icon} size={20} color={red ? colors.danger : ink} /></View>
    <View style={st.rowBody}><Text style={[st.rowLabel, red && { color: colors.danger }]}>{t(label)}</Text>{!!caption && <Text style={st.rowCaption}>{t(caption)}</Text>}</View>
    {soon ? <View style={st.soon}><Text style={st.soonText}>{t('Soon')}</Text></View>
      : right ?? <>
        {!!value && <Text numberOfLines={1} style={st.rowValue}>{value}</Text>}
        {!!count && <View style={st.count}><Text style={st.countText}>{count}</Text></View>}
        {onPress && <Ionicons name="chevron-forward" size={18} color={colors.green} style={{ opacity: 0.55 }} />}
      </>}
  </>;
  if (onPress && !soon) return <Pressable accessibilityRole="button" accessibilityLabel={value ? `${t(label)}: ${value}` : t(label)} onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.soft }]}>{body}</Pressable>;
  return <View accessible accessibilityLabel={soon ? `${t(label)}, ${t('Soon')}` : [t(label), value, caption && t(caption)].filter(Boolean).join(', ')} style={[st.row, soon && { opacity: 0.6 }]}>{body}</View>;
}

function Note({ text, action, error }: { text: string; action?: { label: string; onPress: () => void }; error?: boolean }) {
  return <View style={st.note}><Text accessibilityRole={error ? 'alert' : undefined} style={[st.noteText, error && { color: colors.danger }]}>{t(text)}</Text>{action && <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8}><Text style={st.sectionAction}>{action.label}</Text></Pressable>}</View>;
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return <View style={{ gap: 4 }}><Text style={st.epLabel}>{t(label)}</Text><View style={st.epField}><Text style={st.body}>{value || '—'}</Text><Ionicons name="lock-closed-outline" size={16} color={isDarkTheme() ? '#F09AD9' : '#C02B9E'} /></View></View>;
}
function ProfileLink({ icon, label, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.epLink, pressed && { transform: [{ scale: 0.985 }] }]}><Ionicons name={icon} size={20} color="white" /><Text style={st.epLinkText}>{t(label)}</Text><Ionicons name="chevron-forward" size={18} color="white" /></Pressable>;
}

// Each Settings item opens as its own full page: a header with a back arrow, then the content. Android's back button closes it too.
// instant: opens at once with no slide, like Seller Studio's settings pages.
function Sheet({ visible, title, onClose, children, instant }: { visible: boolean; title: string; onClose: () => void; children: ReactNode; instant?: boolean }) {
  // Translucent bars so the modal covers the status bar: otherwise Android starts it below the bar and the top inset is added twice.
  return <Modal visible={visible} animationType={instant ? 'none' : 'slide'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <SafeAreaProvider><KeyboardProvider><View style={st.pageRoot}>
      <SafeAreaView edges={['top', 'left', 'right']} style={st.pageTop}>
        <View style={st.pageHead}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onClose} hitSlop={10} style={({ pressed }) => [st.back, pressed && st.pressed]}><Ionicons name="arrow-back" size={22} color="white" /></Pressable>
          <Text accessibilityRole="header" numberOfLines={1} style={st.pageTitle}>{t(title)}</Text>
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={st.page}>
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={st.pageContent}>{children}</KeyboardAwareScrollView>
      </SafeAreaView>
    </View></KeyboardProvider></SafeAreaProvider>
  </Modal>;
}

const lift = { boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' } as const;
const st = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  content: { padding: 16, paddingTop: 4, paddingBottom: 32, gap: 20, width: '100%', maxWidth: 720, alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: colors.green, letterSpacing: -0.6, marginBottom: -10 },
  card: { backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: isDarkTheme() ? colors.line : 'rgba(101,52,220,0.10)', overflow: 'hidden', ...lift },
  // Profile: a gradient hero card with white text
  profile: { padding: 20, gap: 16, borderRadius: 26, overflow: 'hidden', backgroundColor: '#8A2FD0', backgroundImage: gradients.primary, boxShadow: '0 18px 38px -18px rgba(101,52,220,0.65)' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  avatarRing: { borderRadius: 999, padding: 3, backgroundColor: 'rgba(255,255,255,0.85)', boxShadow: '0 10px 20px -8px rgba(40,10,90,0.5)' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '700', color: 'white' },
  details: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: 'white' },
  meta: { fontSize: 13, lineHeight: 19, color: colors.muted },
  badge: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' },
  badgeText: { fontSize: 11, fontWeight: '700', color: 'white' },
  heroMeta: { fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.86)' },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 999, backgroundColor: 'white', boxShadow: '0 8px 18px -10px rgba(40,10,90,0.55)' },
  outlineText: { fontSize: 15, fontWeight: '700', color: '#6534DC' },
  solid: { minHeight: 46, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  solidText: { fontSize: 15, fontWeight: '600', color: 'white' },
  pressed: { opacity: 0.7 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 0 0 3px rgba(101,52,220,0.14)' },
  sectionTitle: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.5, color: colors.green, textTransform: 'uppercase' },
  sectionAction: { fontSize: 14, fontWeight: '600', color: colors.green },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  rowIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowLabel: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowCaption: { fontSize: 12, lineHeight: 17, color: colors.muted },
  rowValue: { maxWidth: '45%', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden', backgroundColor: isDarkTheme() ? '#3A2C5C' : '#EFE7FF', fontSize: 13, fontWeight: '700', color: colors.green },
  count: { minWidth: 22, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center' },
  countText: { fontSize: 12, fontWeight: '700', color: 'white' },
  soon: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.line },
  soonText: { fontSize: 11, fontWeight: '600', color: colors.muted },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12, backgroundColor: colors.soft, gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  tabTextActive: { color: colors.green },
  legalBody: { fontSize: 14, lineHeight: 21, color: colors.ink },
  legalHeading: { fontSize: 16, fontWeight: '700', color: colors.ink },
  faq: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  faqQuestion: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12 },
  faqAnswer: { paddingHorizontal: 14, paddingBottom: 14, fontSize: 14, lineHeight: 21, color: colors.muted },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.muted },
  // Sign out: a bold, solid rose-to-red pill.
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, marginTop: 6, borderRadius: 999, backgroundColor: '#C8303F', backgroundImage: isDarkTheme() ? 'linear-gradient(105deg, #D9456A, #A8322A)' : 'linear-gradient(105deg, #E2466B, #B3261E)', boxShadow: isDarkTheme() ? '0 14px 26px -14px rgba(0,0,0,0.8)' : '0 14px 26px -12px rgba(179,38,30,0.75)' },
  logoutText: { fontSize: 17, fontWeight: '800', letterSpacing: 0.2, color: 'white' },
  dialogScrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(16,27,32,0.5)' },
  dialog: { width: '100%', maxWidth: 360, alignItems: 'center', paddingTop: 28, paddingHorizontal: 22, paddingBottom: 20, borderRadius: 24, backgroundColor: colors.surface, shadowColor: '#0C1C21', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  dialogRing: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(179,38,30,0.07)', marginBottom: 12 },
  dialogIcon: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerSoft },
  dialogTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  dialogText: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  dialogActions: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
  dialogDanger: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerFill },
  dialogDangerText: { fontSize: 16, fontWeight: '600', color: 'white' },
  dialogCancel: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  dialogCancelText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  dialogPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  errorText: { fontSize: 13, color: colors.danger, textAlign: 'center' },
  page: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  pageRoot: { flex: 1, backgroundColor: colors.background },
  pageTop: { backgroundColor: colors.fill, backgroundImage: gradients.primary },
  pageHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 8 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { flex: 1, fontSize: 19, fontWeight: '700', color: 'white' },
  pageContent: { gap: 14, padding: 16, paddingBottom: 32, width: '100%', maxWidth: 720, alignSelf: 'center' },
  body: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.ink },
  epPhoto: { alignItems: 'center', paddingVertical: 0 },
  epRing: { borderRadius: 60, padding: 4, backgroundColor: '#fff', borderWidth: 3, borderColor: 'rgba(201,35,195,0.28)', boxShadow: '0 12px 24px -10px rgba(101,52,220,0.55)' },
  epLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.green, paddingLeft: 6 },
  epField: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(101,52,220,0.1)', boxShadow: '0 10px 26px -18px rgba(101,52,220,0.55)' },
  epLink: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 18, borderRadius: 18, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -14px rgba(101,52,220,0.7)' },
  epLinkText: { flex: 1, color: 'white', fontSize: 15, fontWeight: '700' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
}));
