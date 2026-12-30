// Settings with no web page underneath: the list and every sub-page (seller/app/seller-settings.tsx).
// Language, theme, currency and distance are the app's own choices, shared with the Buyer side.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { currencies, symbolOf } from '../../../../shared/currency-math';
import { canWrite, isAdmin } from '../../../../seller/lib/access';
import { sellerLegalUpdated, sellerTerms } from '../../../../seller/lib/seller-legal';
import { sellerDistances, sellerLanguages, sellerThemes } from '../../../../seller/lib/seller-preferences';
import { loadTranslations, translateText } from '../../../../seller/lib/seller-i18n';
import { version } from '../../../../seller/package.json';
import { setAppPref, getAppPrefs, type AppPrefs } from '../../app-preferences';
import { useAuth } from '../../auth/AuthProvider';
import { dateLocale } from '../../i18n';
import { lucide } from '../../seller/lib/lucide';
import SettingsScreen from '../../seller/screens/SettingsScreen';
import type { Settings, SettingsItem } from '../../seller/lib/slot';
import { font, palettes } from '../../seller/lib/theme';
import { ChangePassword, DeleteAccount } from '../../seller/components/AccountForms';
import SettingsPage, { Action, Card, Choice, Empty, Field, Locked, Meta, Problem } from '../../seller/components/SettingsPage';
import SignOutConfirm from '../../seller/components/SignOutConfirm';
import StudioPage, { type Page } from '../../seller/components/StudioPage';
import { useSellerNotices } from '../../seller/hooks/sellerNotices';
import { useSellerPhoto } from '../../seller/hooks/useSellerPhoto';
import { useSellerSignOut } from '../../seller/hooks/useSellerSignOut';

const faqs = [
  ['How do I add a property?', 'Choose Add property on Overview or Properties and fill in each step of the form. Add 1 to 8 photos. New properties start as private drafts.'],
  ['When do buyers see my property?', 'Only after you publish it. Open the property and choose Publish; you will be asked to confirm that you are authorized to advertise it. Until then it stays in Private drafts, visible only to your team.'],
  ['How do I take a listing down?', 'Open the published property and choose Withdraw listing. It stops appearing in the iSmart Realty app and stays in your workspace as a private draft.'],
  ['Where do I see buyer enquiries?', 'Every enquiry is under Enquiries. New enquiries are marked Pending until you respond. Follow-ups that are due also appear on Overview and as a dot on the bell, unless you turn that reminder off in Settings.'],
  ['Who can see my documents?', 'Documents are private property files. Access is controlled by your firm, and they are never shown to buyers.'],
  ['Can I use Seller Studio in Telugu or Hindi?', 'Yes. Go to Settings → Language and choose Telugu or Hindi. Details you type, such as property names and addresses, stay as you entered them.'],
  ['Can I use a dark theme?', 'Yes. Go to Settings → Theme and choose Dark, or System default to follow your phone or computer setting.'],
] as const;
const titles = { profile: 'Edit profile', business: 'Business information', account: 'Manage account', notifications: 'Notifications', language: 'Language', theme: 'Theme', currency: 'Currency', distance: 'Distance unit', help: 'Help centre & FAQs', password: 'Change password', delete: 'Delete account', terms: 'Terms & Conditions', about: 'About iSmart Realty' };
type Sheet = '' | keyof typeof titles;
const roleLabel = (role: string) => role ? role.slice(0, 1).toUpperCase() + role.slice(1) : 'Seller';
const shortDate = (iso?: string) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d.getTime()) ? d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' }) : ''; };
const SAVE_FAILED = 'Could not save this setting on your device. It applies until Seller Studio is reloaded.';

export default function SettingsRoute() {
  return <StudioPage page="Settings">{page => <Loaded {...page} />}</StudioPage>;
}

function Loaded({ data, origin, theme, language, perform }: Page) {
  // Goes new each time the bell asks for the notifications page.
  const { notices: asked } = useLocalSearchParams<{ notices?: string }>();
  const [sheet, setSheet] = useState<Sheet>(asked ? 'notifications' : '');
  const [shownFor, setShownFor] = useState(asked);
  if (asked !== shownFor) { setShownFor(asked); if (asked) setSheet('notifications'); }
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;

  const user = data.user, userId = String(user.userId || ''), account = useAuth().session?.user.id || '';
  const { photo, error: photoError, save, remove } = useSellerPhoto(userId);
  const notices = useSellerNotices(userId);
  const signOut = useSellerSignOut(origin);
  const [confirmOut, setConfirmOut] = useState(false);
  const [problem, setProblem] = useState('');
  const [openFaq, setOpenFaq] = useState(-1);
  const [businessName, setBusinessName] = useState('');
  const [saving, setSaving] = useState(false);
  const [now] = useState(() => Date.now());
  const c = palettes[theme];
  const prefs = getAppPrefs();

  const records = data.records || [];
  const properties = records.filter(r => r.kind === 'property') as any[];
  const enquiries = records.filter(r => r.kind === 'enquiry') as any[];
  const pending = enquiries.filter(e => e.status === 'Pending');
  const due = enquiries.filter(e => e.nextAt && Date.parse(e.nextAt) < now && !['Completed', 'Not proceeding'].includes(e.stage));
  const activity = (data.activity || []).filter(a => a.kind === 'save' ? notices.prefs.saves : notices.prefs.views);
  const unread = activity.filter(a => a.at > notices.seen).length;
  const items: { id: string; kind: 'new' | 'due' | 'view' | 'save'; title: string; at: string; enquiry?: any; propertyId?: string }[] = [
    ...pending.map(e => ({ id: 'new:' + e.id, kind: 'new' as const, enquiry: e, title: `New enquiry from ${e.name || 'a buyer'}`, at: e.created as string })),
    ...due.map(e => ({ id: 'due:' + e.id, kind: 'due' as const, enquiry: e, title: `Follow-up due with ${e.name || 'a buyer'}`, at: e.nextAt as string })),
    ...activity.map(a => ({ id: a.id, kind: a.kind, propertyId: a.propertyId, title: a.kind === 'save' ? 'A buyer saved your property' : 'A buyer opened your property', at: a.at })),
  ].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  // Buyer activity is marked as seen when the notifications page closes, so new rows stay highlighted while it is open.
  function close() {
    if (sheet === 'notifications' && activity[0]) notices.markSeen(activity.reduce((newest, a) => a.at > newest ? a.at : newest, ''));
    setSheet(''); setProblem('');
  }
  function show(next: Sheet) { setProblem(''); setOpenFaq(-1); if (next === 'business') setBusinessName(data.workspace.name); setSheet(next); }

  // The list, in the words and order of the web page. Each row keeps its action by its place.
  const actions: (() => void)[] = [], toggles: (() => void)[] = [];
  const row = (icon: string, label: string, extra: { caption?: string; value?: string; count?: number; danger?: boolean } = {}, onPress?: () => void): SettingsItem => {
    actions.push(onPress ?? (() => undefined));
    return { row: actions.length - 1, icon, label: t(label), caption: extra.caption ? t(extra.caption) : '', value: extra.value || '', count: extra.count ? String(extra.count) : '', danger: extra.danger, clickable: !!onPress };
  };
  const toggle = (name: keyof typeof notices.prefs, icon: string, label: string, caption: string): SettingsItem => {
    toggles.push(() => { setProblem(''); void notices.set(name, !notices.prefs[name]).catch(() => setProblem(SAVE_FAILED)); });
    return { ...row(icon, label, { caption }), toggle: { index: toggles.length - 1, on: notices.prefs[name], disabled: !notices.ready } };
  };
  const listing = (status: number) => () => router.replace({ pathname: '/studio/properties', params: { status: String(status) } } as unknown as Href);
  const chats = () => router.replace('/studio/chats' as Href);
  const language_ = sellerLanguages.find(item => item.value === language) || sellerLanguages[0];
  const symbol = symbolOf(prefs.currency).trim();
  const published = properties.filter(p => p.published).length;
  const settings: Settings = {
    title: t('Settings'), signOut: t('Sign out'),
    profile: { photo, initial: (user.name || user.email || 'S').slice(0, 1).toUpperCase(), name: user.name, role: t(roleLabel(user.role)), lines: [user.email, data.workspace.name], edit: t('Edit profile'), error: photoError && t(photoError) },
    sections: [
      { title: t('Account & profile'), items: [
        row('briefcase', 'Business information', { value: data.workspace.name }, () => show('business')),
        row('user-cog', 'Manage account', { caption: 'Sign-in, role and workspace' }, () => show('account')),
      ] },
      { title: t('Notifications'), items: [
        row('bell', 'Open notifications', { count: pending.length + due.length + unread }, () => show('notifications')),
        toggle('newEnquiries', 'messages-square', 'New buyer enquiries', 'Show the count of new enquiries next to Enquiries in the menu'),
        toggle('followUps', 'clock', 'Follow-up reminders', 'Show a dot on the bell when a follow-up with a buyer is due'),
        toggle('views', 'eye', 'Property views', 'When a buyer opens one of your published properties'),
        toggle('saves', 'bookmark', 'Property saves', 'When a buyer saves one of your published properties'),
        ...(problem && !sheet ? [{ note: t(problem), error: true }] : []),
      ] },
      { title: t('AI agent & enquiries'), items: [
        row('messages-square', 'Conversation history', { caption: 'Buyer enquiries and your replies' }, chats),
        row('building2', 'Buyer enquiries', { caption: 'Enquiries from potential buyers', count: pending.length }, chats),
      ] },
      { title: t('Property management'), items: [
        row('building2', 'My property listings', { value: String(properties.length) }, listing(0)),
        row('eye', 'Published listings', { caption: 'Visible to buyers in the iSmart Realty app', value: String(published) }, listing(1)),
        row('eye-off', 'Private drafts', { caption: 'Only your team can see these', value: String(properties.length - published) }, listing(2)),
        row('package-check', 'Available properties', { caption: 'Marked as available for sale or rent', value: String(properties.filter(p => p.status === 'Available').length) }, listing(3)),
      ] },
      { title: t('App preferences'), items: [
        row('globe', 'Language', { value: language_.native }, () => show('language')),
        row('contrast', 'Theme', { value: t(sellerThemes.find(item => item.value === prefs.theme)?.label || 'Light') }, () => show('theme')),
        row('indian-rupee', 'Currency', { value: symbol && symbol !== prefs.currency ? `${prefs.currency} (${symbol})` : prefs.currency }, () => show('currency')),
        row('gauge', 'Distance unit', { value: t(sellerDistances.find(item => item.value === prefs.distance)?.label || 'Kilometres') }, () => show('distance')),
      ] },
      { title: t('Privacy & security'), items: data.demo ? [
        row('key-round', 'Change password', { caption: 'Not available in the sample workspace' }),
        row('trash-2', 'Delete account', { caption: 'Not available in the sample workspace', danger: true }),
      ] : [
        row('key-round', 'Change password', {}, () => show('password')),
        row('trash-2', 'Delete account', { caption: 'Permanently remove your account and listings', danger: true }, () => show('delete')),
      ] },
      { title: t('Help & support'), items: [
        row('circle-question-mark', 'Help centre & FAQs', { caption: 'Frequently asked questions' }, () => show('help')),
        row('file-lock-2', 'Terms & Conditions', {}, () => show('terms')),
        row('info', 'About iSmart Realty', {}, () => show('about')),
        row('smartphone', 'App version', { value: version }),
      ] },
    ],
  };

  function choose<K extends keyof AppPrefs>(name: K, value: AppPrefs[K]) {
    setSheet(''); setProblem('');
    void setAppPref(name, value, '/studio/settings').catch(() => { setProblem(SAVE_FAILED); });
  }
  async function rename() {
    const name = businessName.trim();
    if (!name) { setProblem('Enter a business name.'); return; }
    setProblem(''); setSaving(true);
    try { await perform('rename', { name }); setSheet(''); }
    catch (error) { setProblem((error as Error).message || 'Could not save the business name.'); }
    finally { setSaving(false); }
  }
  function openNotice(n: typeof items[number]) {
    close();
    if (n.enquiry) router.replace({ pathname: '/studio/chats', params: { open: n.enquiry.id } } as unknown as Href);
    else if (n.propertyId) router.replace({ pathname: '/studio/properties', params: { open: n.propertyId } } as unknown as Href);
  }
  const askSignOut = () => { setSheet(''); setConfirmOut(true); };

  return <>
    <SettingsScreen settings={settings} userId={userId} theme={theme} actions={{
      photo: dataUrl => void save(dataUrl), removePhoto: remove, edit: () => show('profile'),
      row: index => actions[index]?.(), toggle: index => toggles[index]?.(), signOut: () => setConfirmOut(true),
    }} />
    {!!sheet && <SettingsPage title={t(titles[sheet])} theme={theme} back={t('Back')} onClose={close}>
      {sheet === 'profile' && <>
        <Locked theme={theme} label={t('Name')} value={user.name} />
        <Locked theme={theme} label={t('Email')} value={user.email} />
        <Locked theme={theme} label={t('Account type')} value={t(roleLabel(user.role))} />
        <Meta theme={theme}>{t('Your name and email come from the iSmart Realty account you signed in with. Your role is set by your workspace owner.')}</Meta>
        <Action label={t('Edit business information')} onPress={() => show('business')} />
        {!data.demo && <Action label={t('Change password')} onPress={() => show('password')} />}
      </>}
      {sheet === 'business' && (isAdmin(user.role || '') && canWrite(user.role || '') ? <>
        <Field theme={theme} label={t('Business / workspace name')} autoCapitalize="words" maxLength={100} value={businessName} onChangeText={setBusinessName} />
        {!!problem && <Problem theme={theme}>{t(problem)}</Problem>}
        <Action label={t(saving ? 'Saving…' : 'Save changes')} disabled={saving} onPress={() => void rename()} />
      </> : <>
        <Locked theme={theme} label={t('Business / workspace name')} value={data.workspace.name} />
        <Meta theme={theme}>{t('Only the workspace owner or a manager can change the business name.')}</Meta>
      </>)}
      {sheet === 'account' && <>
        <Locked theme={theme} label={t('Signed in as')} value={user.email} />
        <Locked theme={theme} label={t('Sign-in method')} value={t('iSmart Realty seller account')} />
        <Locked theme={theme} label={t('Role')} value={t(roleLabel(user.role))} />
        <Locked theme={theme} label={t('Workspace')} value={data.workspace.name} />
        <Action danger label={t('Sign out')} onPress={askSignOut} />
      </>}
      {sheet === 'notifications' && (items.length ? <Card theme={theme}>{items.slice(0, 50).map((n, i) => {
        const title = records.find(r => r.id === (n.enquiry?.propertyId || n.propertyId))?.title as string | undefined;
        const fresh = (n.kind === 'view' || n.kind === 'save') && n.at > notices.seen;
        return <Pressable key={n.id} accessibilityRole="button" onPress={() => openNotice(n)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 }, i > 0 && { borderTopWidth: 1, borderColor: c.line }, fresh && { backgroundColor: theme === 'dark' ? '#382A51' : '#EFE7FF' }]}>
          <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme === 'dark' ? '#382A51' : '#EFE7FF' }}><MaterialCommunityIcons name={lucide(n.kind === 'due' ? 'clock' : n.kind === 'save' ? 'bookmark' : n.kind === 'view' ? 'eye' : 'messages-square')} size={20} color={theme === 'dark' ? '#C3AEFF' : '#6534DC'} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: font, fontSize: 15, fontWeight: '600', color: c.ink }}>{t(n.title)}</Text>
            <Text style={{ fontFamily: font, fontSize: 12, color: c.muted }}>{[title || t(n.enquiry ? 'Property enquiry' : 'Property'), shortDate(n.at)].filter(Boolean).join(' · ')}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={c.muted} />
        </Pressable>;
      })}</Card> : <Empty theme={theme} title={t('You are all caught up')} text={t('New buyer enquiries, follow-ups that are due, and buyers opening or saving your properties will appear here.')} />)}
      {sheet === 'language' && <>
        <Card theme={theme}>{sellerLanguages.map((item, i) => <Choice key={item.value} theme={theme} first={!i} label={item.native} caption={item.value === 'en' ? undefined : item.label} selected={item.value === language} onPress={() => choose('language', item.value)} />)}</Card>
        <Meta theme={theme}>{t('Seller Studio is shown in your chosen language. Names, addresses and other details you type stay as you entered them.')}</Meta>
      </>}
      {sheet === 'theme' && <Card theme={theme}>{sellerThemes.map((item, i) => <Choice key={item.value} theme={theme} first={!i} label={t(item.label)} caption={item.caption && t(item.caption)} selected={item.value === prefs.theme} onPress={() => choose('theme', item.value)} />)}</Card>}
      {sheet === 'distance' && <Card theme={theme}>{sellerDistances.map((item, i) => <Choice key={item.value} theme={theme} first={!i} label={t(item.label)} selected={item.value === prefs.distance} onPress={() => choose('distance', item.value)} />)}</Card>}
      {sheet === 'currency' && <>
        <Card theme={theme}>{currencies.map((item, i) => <Choice key={item.code} theme={theme} first={!i} label={item.symbol ? `${item.code} (${item.symbol})` : item.code} caption={item.name} selected={item.code === prefs.currency} onPress={() => choose('currency', item.code)} />)}</Card>
        <Meta theme={theme}>{t('Prices are stored in rupees and shown converted at daily exchange rates.')}</Meta>
      </>}
      {sheet === 'help' && <Card theme={theme}>{faqs.map(([question, answer], i) => <View key={question} style={i > 0 && { borderTopWidth: 1, borderColor: c.line }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: openFaq === i }} onPress={() => setOpenFaq(openFaq === i ? -1 : i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, padding: 14 }}>
          <Text style={{ flex: 1, fontFamily: font, fontSize: 15, fontWeight: openFaq === i ? '700' : '500', color: openFaq === i ? c.violet : c.ink }}>{t(question)}</Text>
          <MaterialCommunityIcons name={openFaq === i ? 'chevron-down' : 'chevron-right'} size={20} color={openFaq === i ? c.violet : c.muted} />
        </Pressable>
        {openFaq === i && <Text style={{ fontFamily: font, fontSize: 14, lineHeight: 22, color: c.muted, paddingHorizontal: 14, paddingBottom: 14 }}>{t(answer)}</Text>}
      </View>)}</Card>}
      {sheet === 'password' && <ChangePassword theme={theme} t={t} origin={origin} account={account} onDone={close} />}
      {sheet === 'delete' && <DeleteAccount theme={theme} t={t} origin={origin} account={account} owner={user.role === 'owner'} onCancel={close} onDeleted={() => { setSheet(''); void signOut(); }} />}
      {sheet === 'terms' && <>
        <Meta theme={theme}>{t('Last updated')} {sellerLegalUpdated}{language !== 'en' ? `\n${t('This document is available in English.')}` : ''}</Meta>
        {sellerTerms().map(section => <View key={section.heading} style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={{ fontFamily: font, fontSize: 15, fontWeight: '700', color: c.ink }}>{section.heading}</Text>
          {section.body.map((line, i) => <Text key={i} style={{ fontFamily: font, fontSize: 14, lineHeight: 22, color: c.ink }}>{line}</Text>)}
        </View>)}
      </>}
      {sheet === 'about' && <>
        <Text style={{ fontFamily: font, fontSize: 15, lineHeight: 23, color: c.ink }}>{t('iSmart Realty Seller Studio helps you manage your property inventory, publish listings to buyers in the iSmart Realty app, and follow up on buyer enquiries with your team.')}</Text>
        <Meta theme={theme}>{t('Version')} {version}</Meta>
      </>}
    </SettingsPage>}
    {confirmOut && <SignOutConfirm theme={theme} t={t} onCancel={() => setConfirmOut(false)} onConfirm={() => { setConfirmOut(false); void signOut(); }} />}
  </>;
}
