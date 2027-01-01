// Seller Studio settings on the phone: profile and photo, business name, notifications, language, theme, distance unit,
// change password, sign out and delete account. Mirrors the former seller web settings. The account itself lives on
// the account service (see auth/client.ts); the seller's own data lives on the seller server (see api.ts).
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppText as Text } from '../AppText';
import ChangePasswordForm from '../ChangePasswordForm';
import { ProfileAvatar } from '../ProfileAvatar';
import { languages, setAppPref, useAppPrefs, type AppPrefs } from '../app-preferences';
import { t } from '../i18n';
import { colors, themed } from '../theme';
import { sellerApi } from '../api';
import type { Perform, SellerWorkspace } from './workspace';
import { ConfirmDialog, Note, Row, Section, SheetPage, s as shared } from './settings/ui';
import { useSellerPrefs, type SellerPrefs } from './settings/seller-prefs';
import Constants from 'expo-constants';
import { sellerFaqs } from '../../../shared/seller-faqs';
import { sellerLegalUpdated, sellerTerms } from '../../../shared/seller-legal';

type Sheet = '' | 'profile' | 'business' | 'language' | 'theme' | 'distance' | 'password' | 'faq' | 'terms';
const roleLabel = (role: string) => role ? role.slice(0, 1).toUpperCase() + role.slice(1) : 'Seller';
const themeOptions: { value: AppPrefs['theme']; label: string; caption?: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System default', caption: 'Follows your phone or computer setting' },
];
const distanceOptions: { value: AppPrefs['distance']; label: string }[] = [{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }];

export default function SellerSettings({ token, workspace, perform, onSignOut }: { token: string; workspace: SellerWorkspace; perform: Perform; onSignOut: () => void }) {
  const user = workspace.user;
  const admin = user.role === 'owner' || user.role === 'manager';
  const [sheet, setSheet] = useState<Sheet>('');
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prefError, setPrefError] = useState('');

  const notify = useSellerPrefs(user.userId);
  const { prefs: app } = useAppPrefs();
  const language = languages.find(item => item.value === app.language) || languages[0];
  const themeLabel = themeOptions.find(item => item.value === app.theme)?.label || 'Light';
  const distanceLabel = distanceOptions.find(item => item.value === app.distance)?.label || 'Kilometres';

  // Saves one app preference (it redraws the app) and closes its list. A failed save is shown on the page.
  async function choose<K extends keyof AppPrefs>(name: K, value: AppPrefs[K]) {
    setPrefError('');
    if (value === app[name]) { setSheet(''); return; }
    try { await setAppPref(name, value); setSheet(''); }
    catch { setPrefError(t('Could not save this setting on your device. It applies until Seller Studio is reloaded.')); }
  }

  const toggle = (name: keyof SellerPrefs, label: string, caption: string, icon: ComponentProps<typeof Ionicons>['name']) => <Row icon={icon} label={label} caption={caption}
    right={<Switch accessibilityLabel={t(label)} value={notify.prefs[name]} disabled={!notify.ready} onValueChange={on => notify.set(name, on)} trackColor={{ true: colors.green, false: colors.line }} thumbColor="white" ios_backgroundColor={colors.line}
      {...(Platform.OS === 'web' ? { activeThumbColor: 'white', activeTrackColor: colors.green } : {})} />} />;

  async function signOut() {
    setConfirmOut(false);
    onSignOut();
  }

  return <ScrollView style={st.screen} contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
    <Text accessibilityRole="header" style={st.title}>{t('Settings')}</Text>

    {/* Profile card */}
    <View style={st.profile}>
      <View style={st.identity}>
        <View style={st.avatarRing}><ProfileAvatar userId={user.userId} name={user.name || user.email} size={60} backgroundColor="rgba(255,255,255,0.25)" textColor="white" /></View>
        <View style={st.details}>
          <View style={st.nameRow}><Text numberOfLines={1} style={st.name}>{user.name}</Text><View style={st.badge}><Text style={st.badgeText}>{t(roleLabel(user.role))}</Text></View></View>
          <Text numberOfLines={1} style={st.heroMeta}>{user.email}</Text>
          <Text numberOfLines={1} style={st.heroMeta}>{workspace.workspace.name}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={() => setSheet('profile')} style={({ pressed }) => [st.outline, pressed && shared.pressed]}><Ionicons name="create-outline" size={18} color="#6534DC" /><Text style={st.outlineText}>{t('Edit profile')}</Text></Pressable>
    </View>

    <Section title="Account & profile">
      <Row icon="briefcase-outline" label="Business information" value={workspace.workspace.name} onPress={() => { setError(''); setSheet('business'); }} />
    </Section>

    <Section title="Notifications">
      {toggle('newEnquiries', 'New buyer enquiries', 'Show the count of new enquiries next to Enquiries in the menu', 'chatbubbles-outline')}
      {toggle('followUps', 'Follow-up reminders', 'Show a dot on the bell when a follow-up with a buyer is due', 'time-outline')}
      {toggle('views', 'Property views', 'When a buyer opens one of your published properties', 'eye-outline')}
      {toggle('saves', 'Property saves', 'When a buyer saves one of your published properties', 'bookmark-outline')}
      {!!notify.error && <Note text={notify.error} error />}
    </Section>

    <Section title="App preferences">
      <Row icon="globe-outline" label="Language" value={language.native} onPress={() => setSheet('language')} />
      <Row icon="contrast-outline" label="Theme" value={t(themeLabel)} onPress={() => setSheet('theme')} />
      <Row icon="speedometer-outline" label="Distance unit" value={t(distanceLabel)} onPress={() => setSheet('distance')} />
      {!!prefError && <Note text={prefError} error />}
    </Section>

    <Section title="About">
      <Row icon="information-circle-outline" label="App version" value={Constants.expoConfig?.version ?? ''} />
      <Row icon="help-circle-outline" label="Help centre & FAQs" caption="Frequently asked questions" onPress={() => setSheet('faq')} />
      <Row icon="document-text-outline" label="Terms & Conditions" onPress={() => setSheet('terms')} />
    </Section>

    <Section title="Privacy & security">
      <Row icon="key-outline" label="Change password" onPress={() => setSheet('password')} />
      <Row icon="trash-outline" label="Delete account" caption="Permanently remove your account and listings" danger onPress={() => { setError(''); setConfirmDelete(true); }} />
    </Section>

    {/* Sign out, last on the page as on the buyer side: asks first. */}
    <Pressable accessibilityRole="button" accessibilityLabel={t('Sign out')} disabled={busy} onPress={() => setConfirmOut(true)} style={({ pressed }) => [st.logout, (pressed || busy) && shared.pressed]}>
      <Ionicons name="log-out-outline" size={22} color="white" />
      <Text style={st.logoutText}>{t('Sign out')}</Text>
    </Pressable>

    {sheet === 'profile' && <SheetPage title="Edit profile" onClose={() => setSheet('')}>
      <View style={st.bigPhoto}><ProfileAvatar userId={user.userId} name={user.name || user.email} size={92} /></View>
      <ReadOnly label="Name" value={user.name} />
      <ReadOnly label="Email" value={user.email} />
      <ReadOnly label="Account type" value={t(roleLabel(user.role))} />
      <Note text="Your name and email come from the iSmart Realty account you signed in with. Your role is set by your workspace owner." />
      <Pressable accessibilityRole="button" onPress={() => { setError(''); setSheet('business'); }} style={st.link}><Text style={st.linkText}>{t('Edit business information')}</Text><Ionicons name="chevron-forward" size={16} color={colors.green} /></Pressable>
    </SheetPage>}

    {sheet === 'business' && <BusinessSheet admin={admin} current={workspace.workspace.name} busy={busy} error={error}
      onClose={() => setSheet('')}
      onSave={async name => {
        setBusy(true); setError('');
        try { await perform('rename', { name }); setSheet(''); }
        catch (cause) { setError((cause as Error).message || t('Could not save the business name.')); }
        finally { setBusy(false); }
      }} />}

    {sheet === 'language' && <SheetPage title="Language" onClose={() => setSheet('')}>
      <View style={st.list} accessibilityRole="radiogroup">{languages.map(item => <Choice key={item.value} selected={item.value === app.language} label={item.native} caption={item.value === 'en' ? undefined : item.label} onPress={() => void choose('language', item.value)} />)}</View>
      <Note text="Seller Studio is shown in your chosen language. Names, addresses and other details you type stay as you entered them." />
      {!!prefError && <Note text={prefError} error />}
    </SheetPage>}

    {sheet === 'theme' && <SheetPage title="Theme" onClose={() => setSheet('')}>
      <View style={st.list} accessibilityRole="radiogroup">{themeOptions.map(item => <Choice key={item.value} selected={item.value === app.theme} label={t(item.label)} caption={item.caption && t(item.caption)} onPress={() => void choose('theme', item.value)} />)}</View>
      {!!prefError && <Note text={prefError} error />}
    </SheetPage>}

    {sheet === 'faq' && <SheetPage title="Help centre & FAQs" onClose={() => setSheet('')}>
      {sellerFaqs.map(item => <View key={item.question} style={{ gap: 4, paddingVertical: 8 }}>
        <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>{item.question}</Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{item.answer}</Text>
      </View>)}
    </SheetPage>}

    {sheet === 'terms' && <SheetPage title="Terms & Conditions" onClose={() => setSheet('')}>
      <Text style={{ color: colors.muted, fontSize: 12 }}>Last updated {sellerLegalUpdated}</Text>
      {sellerTerms().map(section => <View key={section.heading} style={{ gap: 6, paddingVertical: 6 }}>
        <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>{section.heading}</Text>
        {section.body.map((paragraph, index) => <Text key={index} style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{paragraph}</Text>)}
      </View>)}
    </SheetPage>}

    {sheet === 'distance' && <SheetPage title="Distance unit" onClose={() => setSheet('')}>
      <View style={st.list} accessibilityRole="radiogroup">{distanceOptions.map(item => <Choice key={item.value} selected={item.value === app.distance} label={t(item.label)} onPress={() => void choose('distance', item.value)} />)}</View>
      {!!prefError && <Note text={prefError} error />}
    </SheetPage>}

    {sheet === 'password' && <SheetPage title="Change password" onClose={() => setSheet('')}>
      <ChangePasswordForm onDone={() => setSheet('')} />
    </SheetPage>}

    {confirmOut && <ConfirmDialog title="Sign out of Seller Studio?" text="You will need to sign in again to manage your properties and enquiries." confirmLabel="Sign out" onConfirm={() => void signOut()} onCancel={() => setConfirmOut(false)} />}

    {confirmDelete && <DeleteDialog token={token} owner={user.role === 'owner'} onCancel={() => setConfirmDelete(false)} onDeleted={() => { setConfirmDelete(false); onSignOut(); }} />}
  </ScrollView>;
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return <View style={st.field}><Text style={st.label}>{t(label)}</Text><View style={st.locked}><Text style={st.lockedText}>{value}</Text><Ionicons name="lock-closed" size={15} color={colors.muted} /></View></View>;
}

function Choice({ label, caption, selected, onPress }: { label: string; caption?: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={({ pressed }) => [st.choice, selected && st.choiceOn, pressed && shared.pressed]}>
    <View style={st.choiceBody}><Text style={st.choiceLabel}>{label}</Text>{!!caption && <Text style={st.choiceCaption}>{caption}</Text>}</View>
    <View style={[st.radio, selected && st.radioOn]}>{selected && <View style={st.radioDot} />}</View>
  </Pressable>;
}

function BusinessSheet({ admin, current, busy, error, onClose, onSave }: { admin: boolean; current: string; busy: boolean; error: string; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(current);
  const trimmed = name.trim();
  return <SheetPage title="Business information" onClose={onClose}>
    {admin ? <>
      <View style={st.field}>
        <Text style={st.label}>{t('Business / workspace name')}</Text>
        <TextInput accessibilityLabel={t('Business / workspace name')} value={name} onChangeText={setName} maxLength={100} editable={!busy} style={st.input} />
      </View>
      {!!error && <Note text={error} error />}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !trimmed }} disabled={busy || !trimmed} onPress={() => void onSave(trimmed)} style={({ pressed }) => [st.save, (busy || !trimmed) && shared.disabled, pressed && shared.pressed]}>
        {busy ? <ActivityIndicator color="white" /> : <Text style={st.saveText}>{t('Save changes')}</Text>}
      </Pressable>
    </> : <>
      <ReadOnly label="Business / workspace name" value={current} />
      <Note text="Only the workspace owner or a manager can change the business name." />
    </>}
  </SheetPage>;
}

// Settings -> Delete account. Asks for the password and a confirmation, then the seller server checks the password, deletes the
// iSmart Realty account and the seller's Seller Studio data (see backend/src/routes/buyer.ts).
function DeleteDialog({ token, owner, onCancel, onDeleted }: { token: string; owner: boolean; onCancel: () => void; onDeleted: () => void }) {
  const [password, setPassword] = useState(''), [show, setShow] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const ready = !!password && sure;
  async function remove() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      await sellerApi('app-auth/delete', { token, body: { password } });
      setPassword('');
      // The account is gone on the server; this forgets the local session.
      onDeleted();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t('Could not delete your account.'));
      setBusy(false);
    }
  }
  return <ConfirmDialog title="Delete your account?" confirmLabel={busy ? 'Deleting…' : 'Delete my account'} busy={busy} confirmDisabled={!ready} onConfirm={() => void remove()} onCancel={onCancel}
    text={owner ? 'This cannot be undone. Your account, all your properties, enquiries, documents and your team’s access to this workspace will be permanently deleted.' : 'This cannot be undone. Your account will be permanently deleted and you will be removed from this workspace.'}>
    <View style={st.field}>
      <Text style={st.label}>{t('Password')}</Text>
      <View style={st.passwordRow}>
        <TextInput accessibilityLabel={t('Password')} value={password} onChangeText={text => { setPassword(text); setError(''); }} secureTextEntry={!show} autoComplete="current-password" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy} style={[st.input, { flex: 1 }]} />
        <Pressable accessibilityRole="checkbox" accessibilityLabel={t(show ? 'Hide password' : 'Show password')} accessibilityState={{ checked: show }} onPress={() => setShow(!show)} hitSlop={8} style={st.eye}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.green} /></Pressable>
      </View>
    </View>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: sure, disabled: busy }} disabled={busy} onPress={() => setSure(!sure)} style={st.check}>
      <Ionicons name={sure ? 'checkbox' : 'square-outline'} size={22} color={colors.green} />
      <Text style={st.checkText}>{t('I understand my account and data will be deleted permanently.')}</Text>
    </Pressable>
    {!!error && <Text accessibilityRole="alert" style={st.error}>{t(error)}</Text>}
  </ConfirmDialog>;
}

const st = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 14 },
  profile: { backgroundColor: colors.green, borderRadius: 22, padding: 16, gap: 14, marginBottom: 20, overflow: 'hidden' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarRing: { borderRadius: 999, padding: 3, backgroundColor: 'rgba(255,255,255,0.85)' },
  details: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, color: 'white', fontSize: 18, fontWeight: '700' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' },
  badgeText: { color: 'white', fontSize: 12, fontWeight: '700' },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 999, backgroundColor: 'white' },
  outlineText: { color: '#6534DC', fontSize: 14, fontWeight: '700' },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, marginTop: 6, borderRadius: 999, backgroundColor: '#C8303F' },
  logoutText: { color: 'white', fontSize: 16, fontWeight: '700' },
  bigPhoto: { alignItems: 'center', paddingVertical: 6 },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sage },
  lockedText: { flexShrink: 1, color: colors.muted, fontSize: 15 },
  input: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 12, color: colors.ink, backgroundColor: colors.surface, fontSize: 16 },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eye: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkText: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 13 },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  linkText: { color: colors.green, fontSize: 15, fontWeight: '600' },
  save: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  saveText: { color: 'white', fontSize: 16, fontWeight: '600' },
  list: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  choiceOn: { backgroundColor: colors.sage },
  choiceBody: { flex: 1, gap: 2 },
  choiceLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  choiceCaption: { color: colors.muted, fontSize: 13 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.green },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
}));
