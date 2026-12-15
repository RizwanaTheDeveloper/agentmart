import { gradients } from './palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { useAuth } from './auth/AuthProvider';
import { useNotificationPrefs, type NotificationPrefs } from './buyer-settings';
import { faqs } from './help-faqs';
import { legalUpdated, privacy, terms } from './legal';
import { currencies } from './currency';
import { languages, setAppPref, useAppPrefs, type AppPrefs } from './app-preferences';
import { t } from './i18n';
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
    right={<Switch style={!noticeUserId || !notify.ready ? { opacity: 0.45 } : undefined} accessibilityLabel={label} value={notify.prefs[name]} disabled={!noticeUserId || !notify.ready} onValueChange={on => notify.set(name, on)} trackColor={{ true: colors.green, false: colors.line }} thumbColor="white" ios_backgroundColor={colors.line} />} />;

  return <ScrollView style={st.screen} contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
    <Text accessibilityRole="header" style={st.title}>{t('Settings')}</Text>

    {/* Profile */}
    <View style={[st.card, st.profile]}>
      {auth.restoring ? <ActivityIndicator color={colors.green} accessibilityLabel={t('Loading your account')} /> : user ? <>
        <View style={st.identity}>
          <ProfileAvatar userId={user.id} name={user.name || user.email} size={60} backgroundColor={colors.green} textColor="white" />
          <View style={st.details}>
            <View style={st.nameRow}><Text numberOfLines={1} style={st.name}>{user.name}</Text><View style={st.badge}><Text style={st.badgeText}>{t('Buyer')}</Text></View></View>
            <Text numberOfLines={1} style={st.meta}>{user.email}</Text>
            {!!phone && <Text numberOfLines={1} style={st.meta}>{`+91 ${phone}`}</Text>}
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setSheet('profile')} style={({ pressed }) => [st.outline, pressed && st.pressed]}><Ionicons name="create-outline" size={18} color={colors.green} /><Text style={st.outlineText}>{t('Edit profile')}</Text></Pressable>
      </> : <>
        <View style={st.identity}>
          <View style={[st.avatar, { backgroundColor: colors.sage }]}><Ionicons name="person-outline" size={26} color={colors.green} /></View>
          <View style={st.details}><Text numberOfLines={1} style={st.name}>{t('Guest')}</Text></View>
        </View>
        {/* Sign out ends the guest session and opens the login / sign-up screen. */}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={({ pressed }) => [st.solid, (pressed || busy) && st.pressed]}><Text style={st.solidText}>{busy ? t('Logging out…') : t('Sign out')}</Text></Pressable>
      </>}
    </View>

    <Section tight title="Notifications">
      <Row icon="notifications-outline" label="Open notifications" onPress={() => router.navigate('/notifications')} />
      {toggle('replies', 'Seller responses', 'When a seller replies to your enquiry', 'chatbubble-ellipses-outline')}
      {toggle('status', 'Enquiry updates', 'When an enquiry is accepted or declined', 'checkmark-done-outline')}
      {toggle('followUps', 'Site visit and follow-up reminders', 'When a seller plans a follow-up with you', 'calendar-outline')}
      <Row icon="trending-down-outline" label="Price drop alerts" soon />
      {toggle('listings', 'New property recommendations', 'New listings matching properties you viewed and your preferred location', 'sparkles-outline')}
      <Row icon="megaphone-outline" label="Promotional notifications" soon />
      {!noticeUserId ? <Note text="Sign in to choose which notifications you get." /> : notify.error ? <Note text={notify.error} error /> : null}
    </Section>

    <Section tight title="AI agent & enquiries">
      <Row icon="chatbubbles-outline" label="Conversation history" caption="Your enquiries and replies" onPress={() => router.navigate('/chats')} />
      <Row icon="document-text-outline" label="Enquiry drafts" count={buyer.drafts.length} onPress={() => router.navigate('/drafts')} />
    </Section>

    <Section tight title="App preferences">
      <Row icon="globe-outline" label="Language" value={chosen('language')} onPress={() => setPicker('language')} />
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
        {busy ? <ActivityIndicator color={colors.danger} /> : <Ionicons name="log-out-outline" size={20} color={colors.danger} />}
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
      {user && <View style={{ gap: 14 }}>
        <Field label="Name" value={user.name} />
        <Field label="Email" value={user.email} />
        <Text style={st.meta}>{t('Your name and email come from the account you signed in with.')}</Text>
        {auth.session ? <MobileNumberForm /> : <Note text="Sign in with your iSmart Realty account to add a mobile number." />}
      </View>}
    </Sheet>
    <Sheet visible={sheet === 'password'} title="Change password" onClose={() => setSheet('')}>
      {sheet === 'password' && <ChangePasswordForm onDone={() => setSheet('')} />}
    </Sheet>
    <Sheet visible={sheet === 'help'} title="Help centre & FAQs" onClose={() => setSheet('')}>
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
    <Sheet visible={sheet === 'legal'} title="Terms & privacy policy" onClose={() => setSheet('')}>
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
    <Sheet visible={sheet === 'about'} title="About iSmart Realty" onClose={() => setSheet('')}>
      <Text style={st.body}>{t('iSmart Realty helps you discover plots, homes and rentals, research them with maps and CRDA records, and send enquiries to sellers.')}</Text>
      {!!version && <Text style={st.meta}>{t('Version {version}', { version })}</Text>}
    </Sheet>
    {picker !== '' && <Sheet visible title={choices[picker].title} onClose={() => setPicker('')}>
      <View style={st.card}>{(choices[picker].options as { value: string; label: string; caption?: string }[]).map(option => {
        const selected = prefs[picker] === option.value;
        return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => void choose(picker, option.value as never)} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.soft }]}>
          <View style={st.rowBody}><Text style={[st.rowLabel, selected && { color: colors.green, fontWeight: '700' }]}>{picker === 'language' || picker === 'currency' ? option.label : t(option.label)}</Text>{!!option.caption && <Text style={st.rowCaption}>{t(option.caption)}</Text>}</View>
          <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.green : colors.muted} />
        </Pressable>;
      })}</View>
      <Text style={st.meta}>{t('The app redraws to apply your choice.')}</Text>
    </Sheet>}
  </ScrollView>;
}


function Section({ title, action, children, tight }: { tight?: boolean; title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  return <View style={{ gap: 8, marginTop: tight ? -10 : 0 }}>
    <View style={st.sectionHead}><Text accessibilityRole="header" style={st.sectionTitle}>{t(title)}</Text>{action && <Pressable accessibilityRole="button" accessibilityLabel={`${action.label} ${title.toLowerCase()}`} onPress={action.onPress} hitSlop={8}><Text style={st.sectionAction}>{action.label}</Text></Pressable>}</View>
    <View style={st.card}>{children}</View>
  </View>;
}

function Row({ icon, label, caption, value, count, onPress, right, soon, danger: red }: { icon: IconName; label: string; caption?: string; value?: string; count?: number; onPress?: () => void; right?: ReactNode; soon?: boolean; danger?: boolean }) {
  const body = <>
    <View style={[st.rowIcon, red && { backgroundColor: colors.dangerSoft }]}><Ionicons name={icon} size={19} color={red ? colors.danger : colors.green} /></View>
    <View style={st.rowBody}><Text style={[st.rowLabel, red && { color: colors.danger }]}>{t(label)}</Text>{!!caption && <Text style={st.rowCaption}>{t(caption)}</Text>}</View>
    {soon ? <View style={st.soon}><Text style={st.soonText}>{t('Soon')}</Text></View>
      : right ?? <>
        {!!value && <Text numberOfLines={1} style={st.rowValue}>{value}</Text>}
        {!!count && <View style={st.count}><Text style={st.countText}>{count}</Text></View>}
        {onPress && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
      </>}
  </>;
  if (onPress && !soon) return <Pressable accessibilityRole="button" accessibilityLabel={value ? `${t(label)}: ${value}` : t(label)} onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.soft }]}>{body}</Pressable>;
  return <View accessible accessibilityLabel={soon ? `${t(label)}, ${t('Soon')}` : [t(label), value, caption && t(caption)].filter(Boolean).join(', ')} style={[st.row, soon && { opacity: 0.6 }]}>{body}</View>;
}

function Note({ text, action, error }: { text: string; action?: { label: string; onPress: () => void }; error?: boolean }) {
  return <View style={st.note}><Text accessibilityRole={error ? 'alert' : undefined} style={[st.noteText, error && { color: colors.danger }]}>{t(text)}</Text>{action && <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8}><Text style={st.sectionAction}>{action.label}</Text></Pressable>}</View>;
}

function Field({ label, value }: { label: string; value: string }) {
  return <View style={{ gap: 4 }}><Text style={st.fieldLabel}>{t(label)}</Text><View style={st.field}><Text style={st.body}>{value}</Text><Ionicons name="lock-closed-outline" size={16} color={colors.muted} /></View></View>;
}

// Each Settings item opens as its own full page: a header with a back arrow, then the content. Android's back button closes it too.
function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <SafeAreaProvider><View style={st.pageRoot}>
      <SafeAreaView edges={['top', 'left', 'right']} style={st.pageTop}>
        <View style={st.pageHead}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onClose} hitSlop={10} style={({ pressed }) => [st.back, pressed && st.pressed]}><Ionicons name="arrow-back" size={22} color="white" /></Pressable>
          <Text accessibilityRole="header" numberOfLines={1} style={st.pageTitle}>{t(title)}</Text>
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={st.page}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={st.pageContent}>{children}</ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View></SafeAreaProvider>
  </Modal>;
}

const lift = { boxShadow: '0 2px 10px rgba(32,50,55,0.06)' } as const;
const st = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  content: { padding: 16, paddingTop: 4, paddingBottom: 32, gap: 20, width: '100%', maxWidth: 720, alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: colors.ink, letterSpacing: -0.5, marginBottom: -10 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', ...lift },
  profile: { padding: 16, gap: 16 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '700', color: 'white' },
  details: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, lineHeight: 19, color: colors.muted },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.sage },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.green },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.green },
  outlineText: { fontSize: 15, fontWeight: '600', color: colors.green },
  solid: { minHeight: 46, borderRadius: 12, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  solidText: { fontSize: 15, fontWeight: '600', color: 'white' },
  pressed: { opacity: 0.7 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, color: colors.muted, textTransform: 'uppercase' },
  sectionAction: { fontSize: 14, fontWeight: '600', color: colors.green },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowLabel: { fontSize: 15, fontWeight: '500', color: colors.ink },
  rowCaption: { fontSize: 12, lineHeight: 17, color: colors.muted },
  rowValue: { maxWidth: '45%', fontSize: 14, color: colors.muted },
  count: { minWidth: 22, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center' },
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
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.dangerSoft },
  logoutText: { fontSize: 15, fontWeight: '600', color: colors.danger },
  dialogScrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(16,27,32,0.5)' },
  dialog: { width: '100%', maxWidth: 360, alignItems: 'center', paddingTop: 28, paddingHorizontal: 22, paddingBottom: 20, borderRadius: 24, backgroundColor: colors.surface, shadowColor: '#0C1C21', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  dialogRing: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(179,38,30,0.07)', marginBottom: 12 },
  dialogIcon: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerSoft },
  dialogTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  dialogText: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  dialogActions: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
  dialogDanger: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger },
  dialogDangerText: { fontSize: 16, fontWeight: '600', color: 'white' },
  dialogCancel: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  dialogCancelText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  dialogPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  errorText: { fontSize: 13, color: colors.danger, textAlign: 'center' },
  page: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  pageRoot: { flex: 1, backgroundColor: colors.background },
  pageTop: { backgroundColor: colors.green, backgroundImage: gradients.primary },
  pageHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 8 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { flex: 1, fontSize: 19, fontWeight: '700', color: 'white' },
  pageContent: { gap: 14, padding: 16, paddingBottom: 32, width: '100%', maxWidth: 720, alignSelf: 'center' },
  body: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.ink },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
}));
