'use client';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  ArrowLeft, Bell, BellRing, Bookmark, Briefcase, Building2, ChevronRight, CircleHelp, Clock, Contrast, Eye, EyeOff, FileLock2, Gauge, Globe, IndianRupee, Info, KeyRound, Lock, LogOut, MessagesSquare, PackageCheck, Pencil, Smartphone, Trash2, UserCog, CircleCheck,
} from 'lucide-react';
import type { Item, WorkspaceData } from '../lib/model';
import { clearWorkspaceCopy } from '../lib/workspace-cache';
import { useBackLayer } from '../lib/back-stack';
import { sellerLegalUpdated, sellerTerms } from '../lib/seller-legal';
import { freshAppToken } from '../lib/app-token';
import { dateLocale, sellerLanguages, sellerDistances, sellerThemes, useActivitySeen, useSellerDistance, useSellerTheme, type SellerPrefs } from '../lib/seller-preferences';
import { currencies, symbolOf, useSellerCurrency } from '../lib/seller-currency';
import { preloadTranslations } from '../lib/seller-i18n';
import { groupByDay, noticeTime } from '../../shared/notice-days';
import { EditableAvatar } from './profile-photo';

type Icon = ComponentType<{ size?: number }>;
type Sheet = '' | 'profile' | 'business' | 'account' | 'notifications' | 'language' | 'theme' | 'distance' | 'currency' | 'help' | 'terms' | 'about' | 'password' | 'delete';
type Props = {
  data: WorkspaceData;
  t: (text: string) => string;
  lang: string;
  onLanguage: (value: string) => boolean;
  admin: boolean;
  busy: boolean;
  prefs: { prefs: SellerPrefs; set: (name: keyof SellerPrefs, on: boolean) => void; error: string; ready: boolean };
  properties: Item[];
  enquiries: Item[];
  due: Item[];
  propertyTitle: (id: string) => string | undefined;
  onNav: (page: string, filter?: string) => void;
  onOpenEnquiry: (enquiry: Item) => void;
  onOpenProperty: (propertyId: string) => void;
  // Goes up by one each time the bell asks Settings to show the notifications page.
  openNotices?: number;
  // Closing notifications that the bell opened goes back to the page the seller was on.
  onNoticesClosed?: () => void;
  onRename: (name: string) => Promise<unknown>;
  onSignOut: () => void;
};

const version = process.env.NEXT_PUBLIC_SELLER_VERSION || '';
// The last bell request already answered, kept across visits to Settings so coming back later does not reopen the notifications.
let handledNoticeAsk = 0;
const roleLabel = (role: string) => role ? role.slice(0, 1).toUpperCase() + role.slice(1) : 'Seller';

// Seller FAQs: each answer describes what Seller Studio does today.
const faqs = [
  { question: 'How do I add a property?', answer: 'Choose Add property on Overview or Properties and fill in each step of the form. Add 1 to 8 photos. New properties start as private drafts.' },
  { question: 'When do buyers see my property?', answer: 'Only after you publish it. Open the property and choose Publish; you will be asked to confirm that you are authorized to advertise it. Until then it stays in Private drafts, visible only to your team.' },
  { question: 'How do I take a listing down?', answer: 'Open the published property and choose Withdraw listing. It stops appearing in the iSmart Realty app and stays in your workspace as a private draft.' },
  { question: 'Where do I see buyer enquiries?', answer: 'Every enquiry is under Enquiries. New enquiries are marked Pending until you respond. Follow-ups that are due also appear on Overview and as a dot on the bell, unless you turn that reminder off in Settings.' },
  { question: 'Who can see my documents?', answer: 'Documents are private property files. Access is controlled by your firm, and they are never shown to buyers.' },
  { question: 'Can I use Seller Studio in Telugu or Hindi?', answer: 'Yes. Go to Settings → Language and choose Telugu or Hindi. Details you type, such as property names and addresses, stay as you entered them.' },
  { question: 'Can I use a dark theme?', answer: 'Yes. Go to Settings → Theme and choose Dark, or System default to follow your phone or computer setting.' },
];

export default function SellerSettings(p: Props) {
  const { data, t } = p;
  const [sheet, setSheet] = useState<Sheet>('');
  const [openFaq, setOpenFaq] = useState(-1);
  const [confirmOut, setConfirmOut] = useState(false);
  const [langError, setLangError] = useState('');
  const [nameError, setNameError] = useState('');
  const user = data.user;
  const pending = p.enquiries.filter(e => e.status === 'Pending');
  const published = p.properties.filter(x => x.published);
  const available = p.properties.filter(x => x.status === 'Available');
  // Buyers opening or saving a published property, as each switch below allows. Buyers are never named.
  const [activitySeen, markActivitySeen] = useActivitySeen(user.userId);
  const activity = (data.activity || []).filter(a => a.kind === 'save' ? p.prefs.prefs.saves : p.prefs.prefs.views);
  const unreadActivity = activity.filter(a => a.at > activitySeen).length;
  type Notice = { id: string; title: string; at: string; e?: Item; propertyId?: string; kind: 'new' | 'due' | 'view' | 'save' };
  const notices: Notice[] = [
    ...pending.map(e => ({ id: 'new:' + e.id, kind: 'new' as const, e, title: `New enquiry from ${e.name || 'a buyer'}`, at: e.created as string })),
    ...p.due.map(e => ({ id: 'due:' + e.id, kind: 'due' as const, e, title: `Follow-up due with ${e.name || 'a buyer'}`, at: e.nextAt as string })),
    ...activity.map(a => ({ id: a.id, kind: a.kind, propertyId: a.propertyId, title: a.kind === 'save' ? 'A buyer saved your property' : 'A buyer opened your property', at: a.at })),
  ].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  // What was already seen when the page opened, so new rows stay marked as new while it is open.
  const [seenBefore, setSeenBefore] = useState<string | null>(null);
  if (sheet === 'notifications' && seenBefore === null) setSeenBefore(activitySeen);
  if (sheet !== 'notifications' && seenBefore !== null) setSeenBefore(null);
  const [now] = useState(() => Date.now());
  const isFresh = (n: Notice) => (n.kind === 'view' || n.kind === 'save') && n.at > (seenBefore ?? activitySeen);
  const shownNotices = notices.slice(0, 50);
  // Opening the notifications page marks the buyer activity in it as seen.
  useEffect(() => { if (sheet === 'notifications' && activity[0]) markActivitySeen(activity[0].at); }, [sheet, activity[0]?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  // The bell opens this page straight at the notifications.
  const [shownFor, setShownFor] = useState(handledNoticeAsk);
  const [fromBell, setFromBell] = useState(false);
  if ((p.openNotices || 0) !== shownFor) { setShownFor(p.openNotices || 0); setSheet('notifications'); setFromBell(true); }
  const closeSheet = () => { const back = sheet === 'notifications' && fromBell; setSheet(''); setFromBell(false); if (back) p.onNoticesClosed?.(); };
  useEffect(() => { handledNoticeAsk = shownFor; }, [shownFor]);
  // Pop-up alerts on this computer or phone browser, for buyer activity that arrives while Seller Studio is in the background.
  const canAlert = typeof window !== 'undefined' && 'Notification' in window && !(window as { ReactNativeWebView?: unknown }).ReactNativeWebView;
  const [alertPermission, setAlertPermission] = useState(() => canAlert ? Notification.permission : 'denied');
  const askAlerts = () => { void Notification.requestPermission().then(setAlertPermission).catch(() => undefined); };
  const go = (page: string, filter?: string) => { setSheet(''); p.onNav(page, filter); };
  const language = sellerLanguages.find(item => item.value === p.lang) || sellerLanguages[0];
  const [theme, setTheme] = useSellerTheme();
  const [themeError, setThemeError] = useState('');
  const [distance, setDistance] = useSellerDistance();
  const [distanceError, setDistanceError] = useState('');
  const [currency, setCurrency] = useSellerCurrency();
  const [currencyError, setCurrencyError] = useState('');
  const currencyLabel = symbolOf(currency).trim() && symbolOf(currency).trim() !== currency ? `${currency} (${symbolOf(currency).trim()})` : currency;
  const distanceLabel = sellerDistances.find(item => item.value === distance)?.label || 'Kilometres';
  const themeLabel = sellerThemes.find(item => item.value === theme)?.label || 'Light';

  // The phone's back gesture closes the open dialog or sub-page first.
  useBackLayer(!!sheet, closeSheet);
  useBackLayer(confirmOut, () => setConfirmOut(false));

  useEffect(() => {
    if (!sheet) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') closeSheet(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [sheet]);

  const toggle = (name: keyof SellerPrefs, label: string, caption: string, icon: Icon) => <Row t={t} icon={icon} label={label} caption={caption}
    right={<button type="button" role="switch" aria-checked={p.prefs.prefs[name]} aria-label={t(label)} disabled={!p.prefs.ready} className={'ss-switch' + (p.prefs.prefs[name] ? ' on' : '')} onClick={() => p.prefs.set(name, !p.prefs.prefs[name])}><span /></button>} />;

  return <div className="ss-settings">
    {/* Account & profile */}
    <section className="ss-card ss-profile">
      <div className="ss-identity">
        <EditableAvatar userId={user.userId} name={user.name || user.email} size={60} />
        <div className="ss-details">
          <div className="ss-name-row"><strong>{user.name}</strong><span className="ss-badge">{t(roleLabel(user.role))}</span></div>
          <p>{user.email}</p>
          <p>{data.workspace.name}</p>
        </div>
      </div>
      <button type="button" className="ss-outline" onClick={() => setSheet('profile')}><Pencil size={17} />{t('Edit profile')}</button>
    </section>

    <Section t={t} title="Account & profile">
      <Row t={t} icon={Briefcase} label="Business information" value={data.workspace.name} onClick={() => { setNameError(''); setSheet('business'); }} />
      <Row t={t} icon={UserCog} label="Manage account" caption="Sign-in, role and workspace" onClick={() => setSheet('account')} />
    </Section>

    <Section t={t} title="Notifications">
      <Row t={t} icon={Bell} label="Open notifications" count={pending.length + p.due.length + unreadActivity} onClick={() => { setFromBell(false); setSheet('notifications'); }} />
      {toggle('newEnquiries', 'New buyer enquiries', 'Show the count of new enquiries next to Enquiries in the menu', MessagesSquare)}
      {toggle('followUps', 'Follow-up reminders', 'Show a dot on the bell when a follow-up with a buyer is due', Clock)}
      {toggle('views', 'Property views', 'When a buyer opens one of your published properties', Eye)}
      {toggle('saves', 'Property saves', 'When a buyer saves one of your published properties', Bookmark)}
      {canAlert && alertPermission === 'default' && <Row t={t} icon={BellRing} label="Allow pop-up alerts" caption="Get an alert on this device when buyers open or save your properties" onClick={askAlerts} />}
      {canAlert && alertPermission === 'denied' && <Note t={t} text="Pop-up alerts are blocked for Seller Studio in this browser. Allow notifications in the browser's site settings to get them." />}
      {!!p.prefs.error && <Note t={t} error text={p.prefs.error} />}
    </Section>

    <Section t={t} title="AI agent & enquiries">
      <Row t={t} icon={MessagesSquare} label="Conversation history" caption="Buyer enquiries and your replies" onClick={() => go('Enquiries')} />
      <Row t={t} icon={Building2} label="Buyer enquiries" caption="Enquiries from potential buyers" count={pending.length} onClick={() => go('Enquiries')} />
    </Section>

    <Section t={t} title="Property management">
      <Row t={t} icon={Building2} label="My property listings" value={String(p.properties.length)} onClick={() => go('Properties', 'All properties')} />
      <Row t={t} icon={Eye} label="Published listings" caption="Visible to buyers in the iSmart Realty app" value={String(published.length)} onClick={() => go('Properties', 'Published')} />
      <Row t={t} icon={EyeOff} label="Private drafts" caption="Only your team can see these" value={String(p.properties.length - published.length)} onClick={() => go('Properties', 'Private drafts')} />
      <Row t={t} icon={PackageCheck} label="Available properties" caption="Marked as available for sale or rent" value={String(available.length)} onClick={() => go('Properties', 'Available')} />
    </Section>

    <Section t={t} title="App preferences">
      <Row t={t} icon={Globe} label="Language" value={language.native} onClick={() => { setLangError(''); preloadTranslations(); setSheet('language'); }} />
      <Row t={t} icon={Contrast} label="Theme" value={t(themeLabel)} onClick={() => { setThemeError(''); setSheet('theme'); }} />
      <Row t={t} icon={IndianRupee} label="Currency" value={currencyLabel} onClick={() => { setCurrencyError(''); setSheet('currency'); }} />
      <Row t={t} icon={Gauge} label="Distance unit" value={t(distanceLabel)} onClick={() => { setDistanceError(''); setSheet('distance'); }} />
    </Section>

    <Section t={t} title="Privacy & security">
      {data.demo ? <Row t={t} icon={KeyRound} label="Change password" caption="Not available in the sample workspace" /> : <Row t={t} icon={KeyRound} label="Change password" onClick={() => setSheet('password')} />}
      {data.demo ? <Row t={t} icon={Trash2} label="Delete account" caption="Not available in the sample workspace" danger /> : <Row t={t} icon={Trash2} label="Delete account" caption="Permanently remove your account and listings" danger onClick={() => setSheet('delete')} />}
    </Section>

    <Section t={t} title="Help & support">
      <Row t={t} icon={CircleHelp} label="Help centre & FAQs" caption="Frequently asked questions" onClick={() => { setOpenFaq(-1); setSheet('help'); }} />
      <Row t={t} icon={FileLock2} label="Terms & Conditions" onClick={() => setSheet('terms')} />
      <Row t={t} icon={Info} label="About iSmart Realty" onClick={() => setSheet('about')} />
      {!!version && <Row t={t} icon={Smartphone} label="App version" value={version} />}
    </Section>

    <button type="button" className="ss-logout" onClick={() => setConfirmOut(true)}><LogOut size={19} />{t('Sign out')}</button>

    {sheet === 'profile' && <Page t={t} title="Edit profile" className="ss-editprofile" onClose={() => setSheet('')}>
      <div className="ss-photo-row"><EditableAvatar userId={user.userId} name={user.name || user.email} size={84} /></div>
      <Locked t={t} label="Name" value={user.name} />
      <Locked t={t} label="Email" value={user.email} />
      <Locked t={t} label="Account type" value={t(roleLabel(user.role))} />
      <p className="ss-meta">{t('Your name and email come from the iSmart Realty account you signed in with. Your role is set by your workspace owner.')}</p>
      <button type="button" className="ss-link" onClick={() => { setNameError(''); setSheet('business'); }}>{t('Edit business information')}<ChevronRight size={16} /></button>
      {!data.demo && <button type="button" className="ss-link" onClick={() => setSheet('password')}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><KeyRound size={17} />{t('Change password')}</span><ChevronRight size={16} /></button>}
    </Page>}

    {sheet === 'business' && <Page t={t} title="Business information" onClose={() => setSheet('')}>
      {p.admin ? <form className="ss-form ss-business-form" onSubmit={async event => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('name') || '').trim();
        if (!name) { setNameError(t('Enter a business name.')); return; }
        setNameError('');
        try { await p.onRename(name); setSheet(''); } catch (error) { setNameError((error as Error).message || t('Could not save the business name.')); }
      }}>
        <label className="ss-field"><span>{t('Business / workspace name')}</span><input name="name" defaultValue={data.workspace.name} required maxLength={100} /></label>
        {!!nameError && <p className="ss-error" role="alert">{nameError}</p>}
        <button className="btn" disabled={p.busy}>{p.busy ? t('Saving…') : t('Save changes')}</button>
      </form> : <>
        <Locked t={t} label="Business / workspace name" value={data.workspace.name} />
        <p className="ss-meta">{t('Only the workspace owner or a manager can change the business name.')}</p>
      </>}
    </Page>}

    {sheet === 'account' && <Page t={t} title="Manage account" className="ss-editprofile" onClose={() => setSheet('')}>
      <Locked t={t} label="Signed in as" value={user.email} />
      <Locked t={t} label="Sign-in method" value={t('iSmart Realty seller account')} />
      <Locked t={t} label="Role" value={t(roleLabel(user.role))} />
      <Locked t={t} label="Workspace" value={data.workspace.name} />
      <button type="button" className="ss-logout" onClick={() => { setSheet(''); setConfirmOut(true); }}><LogOut size={19} />{t('Sign out')}</button>
    </Page>}

    {sheet === 'notifications' && <Page t={t} title="Notifications" className="ss-page-notifications" onClose={closeSheet}>
      {!notices.length && <div className="nt-none">
        <div className="nt-art" aria-hidden="true">
          <span className="nt-bell"><Bell size={40} /></span>
          <span className="nt-dot nt-new"><MessagesSquare size={20} /></span><span className="nt-dot nt-due"><Clock size={20} /></span>
          <span className="nt-dot nt-view"><Eye size={20} /></span><span className="nt-dot nt-save"><Bookmark size={20} /></span>
        </div>
        <h3>{t('You are all caught up')}</h3>
        <p>{t('New buyer enquiries, follow-ups that are due, and buyers opening or saving your properties will appear here.')}</p>
      </div>}
      {groupByDay(shownNotices, now).map(group => <section key={group.day} className="nt-group"><h3>{t(group.day)}</h3>
        {group.items.map(n => { const time = noticeTime(n.at, now, dateLocale()); return <button type="button" key={n.id} className={'nt-item ss-press nt-' + n.kind + (isFresh(n) ? ' nt-fresh' : '')} onClick={() => { setSheet(''); if (n.e) p.onOpenEnquiry(n.e); else if (n.propertyId) p.onOpenProperty(n.propertyId); }}>
          <span className="nt-icon" aria-hidden="true">{n.kind === 'due' ? <Clock size={22} /> : n.kind === 'save' ? <Bookmark size={22} /> : n.kind === 'view' ? <Eye size={22} /> : <MessagesSquare size={22} />}</span>
          <span className="nt-body">
            <span className="nt-title"><b>{t(n.title)}</b>{isFresh(n) && <em>{t('NEW')}</em>}</span>
            <span className="nt-about">{p.propertyTitle(String(n.e?.propertyId || n.propertyId || '')) || t(n.e ? 'Property enquiry' : 'Property')}</span>
            {time && <small><Clock size={13} aria-hidden="true" />{time}</small>}
          </span>
          <ChevronRight size={18} className="ss-chevron" />
        </button>; })}
      </section>)}
    </Page>}

    {sheet === 'language' && <Page t={t} title="Language" onClose={() => setSheet('')}>
      <div className="ss-card" role="radiogroup" aria-label={t('Language')}>{sellerLanguages.map(item => {
        const selected = item.value === p.lang;
        return <button type="button" key={item.value} role="radio" aria-checked={selected} className={'ss-row ss-press' + (selected ? ' selected' : '')} onClick={() => {
          if (!p.onLanguage(item.value)) { setLangError(t('Could not save this setting on your device. It applies until Seller Studio is reloaded.')); return; }
          setSheet('');
        }}>
          <span className="ss-row-body"><b>{item.native}</b>{item.value !== 'en' && <small>{item.label}</small>}</span>
          <span className={'ss-radio' + (selected ? ' on' : '')} aria-hidden />
        </button>;
      })}</div>
      {!!langError && <p className="ss-error" role="alert">{langError}</p>}
      <p className="ss-meta">{t('Seller Studio is shown in your chosen language. Names, addresses and other details you type stay as you entered them.')}</p>
    </Page>}

    {sheet === 'theme' && <Page t={t} title="Theme" onClose={() => setSheet('')}>
      <div className="ss-card" role="radiogroup" aria-label={t('Theme')}>{sellerThemes.map(item => {
        const selected = item.value === theme;
        return <button type="button" key={item.value} role="radio" aria-checked={selected} className={'ss-row ss-press' + (selected ? ' selected' : '')} onClick={() => {
          if (!setTheme(item.value)) { setThemeError(t('Could not save this setting on your device. It applies until Seller Studio is reloaded.')); return; }
          setSheet('');
        }}>
          <span className="ss-row-body"><b>{t(item.label)}</b>{!!item.caption && <small>{t(item.caption)}</small>}</span>
          <span className={'ss-radio' + (selected ? ' on' : '')} aria-hidden />
        </button>;
      })}</div>
      {!!themeError && <p className="ss-error" role="alert">{themeError}</p>}
    </Page>}

    {sheet === 'distance' && <Page t={t} title="Distance unit" onClose={() => setSheet('')}>
      <div className="ss-card" role="radiogroup" aria-label={t('Distance unit')}>{sellerDistances.map(item => {
        const selected = item.value === distance;
        return <button type="button" key={item.value} role="radio" aria-checked={selected} className={'ss-row ss-press' + (selected ? ' selected' : '')} onClick={() => {
          if (!setDistance(item.value)) { setDistanceError(t('Could not save this setting on your device. It applies until Seller Studio is reloaded.')); return; }
          setSheet('');
        }}>
          <span className="ss-row-body"><b>{t(item.label)}</b></span>
          <span className={'ss-radio' + (selected ? ' on' : '')} aria-hidden />
        </button>;
      })}</div>
      {!!distanceError && <p className="ss-error" role="alert">{distanceError}</p>}
    </Page>}

    {sheet === 'currency' && <Page t={t} title="Currency" onClose={() => setSheet('')}>
      <div className="ss-card" role="radiogroup" aria-label={t('Currency')}>{currencies.map(item => {
        const selected = item.code === currency;
        return <button type="button" key={item.code} role="radio" aria-checked={selected} className={'ss-row ss-press' + (selected ? ' selected' : '')} onClick={() => {
          if (!setCurrency(item.code)) { setCurrencyError(t('Could not save this setting on your device. It applies until Seller Studio is reloaded.')); return; }
          setSheet('');
        }}>
          <span className="ss-row-body"><b>{item.symbol ? `${item.code} (${item.symbol})` : item.code}</b><small>{item.name}</small></span>
          <span className={'ss-radio' + (selected ? ' on' : '')} aria-hidden />
        </button>;
      })}</div>
      <p className="ss-note">{t('Prices are stored in rupees and shown converted at daily exchange rates.')}</p>
      {!!currencyError && <p className="ss-error" role="alert">{currencyError}</p>}
    </Page>}

    {sheet === 'help' && <Page t={t} title="Help centre & FAQs" onClose={() => setSheet('')}>
      <div className="ss-card">{faqs.map((item, index) => {
        const open = openFaq === index;
        return <div key={item.question} className="ss-faq">
          <button type="button" aria-expanded={open} className={'ss-faq-q' + (open ? ' open' : '')} onClick={() => setOpenFaq(open ? -1 : index)}><span>{t(item.question)}</span><ChevronRight size={18} /></button>
          {open && <p>{t(item.answer)}</p>}
        </div>;
      })}</div>
    </Page>}

    {sheet === 'password' && <Page t={t} title="Change password" onClose={() => setSheet('')}>
      <ChangePassword t={t} onDone={() => setSheet('')} />
    </Page>}

    {sheet === 'delete' && <Page t={t} title="Delete account" onClose={() => setSheet('')}>
      <DeleteAccount t={t} owner={data.user.role === 'owner'} onCancel={() => setSheet('')} onDeleted={() => { setSheet(''); p.onSignOut(); }} />
    </Page>}

    {sheet === 'terms' && <Page t={t} title="Terms & Conditions" onClose={() => setSheet('')}>
      <p className="ss-meta">{t('Last updated')} <span translate="no">{sellerLegalUpdated}</span>{p.lang !== 'en' && <><br />{t('This document is available in English.')}</>}</p>
      <div className="ss-legal" translate="no" lang="en">{sellerTerms().map(section => <section key={section.heading}>
        <h3>{section.heading}</h3>
        {section.body.map((line, index) => <p key={index}>{line}</p>)}
      </section>)}</div>
    </Page>}

    {sheet === 'about' && <Page t={t} title="About iSmart Realty" onClose={() => setSheet('')}>
      <p className="ss-body">{t('iSmart Realty Seller Studio helps you manage your property inventory, publish listings to buyers in the iSmart Realty app, and follow up on buyer enquiries with your team.')}</p>
      {!!version && <p className="ss-meta">{t('Version')} {version}</p>}
    </Page>}

    {confirmOut && <SignOutDialog t={t} onCancel={() => setConfirmOut(false)} onConfirm={() => { setConfirmOut(false); p.onSignOut(); }} />}
  </div>;
}

function Section({ t, title, children }: { t: Props['t']; title: string; children: ReactNode }) {
  return <section className="ss-section"><h2>{t(title)}</h2><div className="ss-card">{children}</div></section>;
}

function Row({ t, icon: IconView, label, caption, value, count, onClick, right, soon, danger }: { t: Props['t']; icon: Icon; label: string; caption?: string; value?: string; count?: number; onClick?: () => void; right?: ReactNode; soon?: boolean; danger?: boolean }) {
  const body = <>
    <span className={'ss-row-icon' + (danger ? ' danger' : '')}><IconView size={19} /></span>
    <span className="ss-row-body"><b className={danger ? 'danger' : ''}>{t(label)}</b>{!!caption && <small>{t(caption)}</small>}</span>
    {soon ? <span className="ss-soon">{t('Soon')}</span> : right ?? <>
      {!!value && <span className="ss-value">{value}</span>}
      {!!count && <span className="ss-count">{count}</span>}
      {onClick && <ChevronRight size={18} className="ss-chevron" />}
    </>}
  </>;
  if (onClick && !soon) return <button type="button" className="ss-row ss-press" onClick={onClick}>{body}</button>;
  return <div className={'ss-row' + (soon ? ' soon' : '')} aria-disabled={soon || undefined}>{body}</div>;
}

function Note({ t, text, error }: { t: Props['t']; text: string; error?: boolean }) {
  return <p className={'ss-note' + (error ? ' error' : '')} role={error ? 'alert' : undefined}>{t(text)}</p>;
}

function Locked({ t, label, value }: { t: Props['t']; label: string; value: string }) {
  return <div className="ss-field"><span>{t(label)}</span><div className="ss-locked"><span>{value}</span><Lock size={15} /></div></div>;
}

// Each settings item opens as its own page with a back arrow, like the Buyer app's Settings.
// className: an extra class for one sheet's own look (Notifications uses the soft pastel style of cute-pages.css).
function Page({ t, title, onClose, children, className = '' }: { t: Props['t']; title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return <div className={('ss-page ' + className).trim()} role="dialog" aria-modal="true" aria-label={t(title)}>
    <header className="ss-page-head"><button type="button" className="ss-back" aria-label={t('Back')} onClick={onClose}><ArrowLeft size={22} /></button><h2>{t(title)}</h2></header>
    <div className="ss-page-body">{children}</div>
  </div>;
}

// Sign-out confirmation: a centred card with an icon, a short question and full-width buttons (the Buyer app uses the same design).
export function SignOutDialog({ t, onCancel, onConfirm }: { t: Props['t']; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);
  return <dialog ref={ref} className="ss-confirm-dialog" aria-labelledby="ss-signout-title" aria-describedby="ss-signout-text" onCancel={event => { event.preventDefault(); onCancel(); }} onClick={event => { if (event.target === ref.current) onCancel(); }}>
    <div className="ss-confirm-card">
      <span className="ss-confirm-icon" aria-hidden><LogOut size={26} /></span>
      <h2 id="ss-signout-title">{t('Sign out of Seller Studio?')}</h2>
      <p id="ss-signout-text">{t('You will need to sign in again to manage your properties and enquiries.')}</p>
      <div className="ss-confirm-actions">
        <button type="button" className="ss-confirm-danger" onClick={onConfirm}>{t('Sign out')}</button>
        <button type="button" className="ss-confirm-cancel" autoFocus onClick={onCancel}>{t('Cancel')}</button>
      </div>
    </div>
  </dialog>;
}

// Settings → Change password. The server route checks the current password with the iSmart Realty account service,
// saves the new one and signs out the account's other devices (inside the app, the app itself stays signed in).
function ChangePassword({ t, onDone }: { t: Props['t']; onDone: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  const short = next.length > 0 && next.length < 10, mismatch = confirm.length > 0 && confirm !== next, same = next.length > 0 && next === current;
  const ready = !!current && next.length >= 10 && confirm === next && !same;
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      const token = await freshAppToken();
      const response = await fetch('/api/app-auth/password', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: current, newPassword: next, ...(token ? { token } : {}) }) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error || t('Could not change your password.'));
      setCurrent(''); setNext(''); setConfirm(''); setDone(true);
    } catch (cause) { setError((cause as Error).message || t('Could not change your password.')); }
    finally { setBusy(false); }
  }
  if (done) return <div className="ss-password-done" role="status">
    <span className="ss-password-done-icon"><CircleCheck size={30} /></span>
    <h2>{t('Password changed')}</h2>
    <p>{t('Use your new password the next time you sign in. Other devices signed in to your account have been signed out.')}</p>
    <button type="button" className="btn" onClick={onDone}>{t('Done')}</button>
  </div>;
  const type = show ? 'text' : 'password';
  return <form className="ss-form ss-password" onSubmit={save} noValidate>
    <p className="ss-meta">{t('Enter your current password, then choose a new one of at least 10 characters. Other devices signed in to your account will be signed out.')}</p>
    <label className="ss-field"><span>{t('Current password')}</span><input type={type} autoComplete="current-password" value={current} maxLength={128} disabled={busy} onChange={e => { setCurrent(e.target.value); setError(''); }} /></label>
    <label className="ss-field"><span>{t('New password')}</span><input type={type} autoComplete="new-password" value={next} maxLength={128} disabled={busy} aria-invalid={short || same} onChange={e => { setNext(e.target.value); setError(''); }} />
      {short && <small className="ss-error">{t('Use at least 10 characters.')}</small>}{same && <small className="ss-error">{t('Choose a password different from your current one.')}</small>}</label>
    <label className="ss-field"><span>{t('Confirm new password')}</span><input type={type} autoComplete="new-password" value={confirm} maxLength={128} disabled={busy} aria-invalid={mismatch} onChange={e => { setConfirm(e.target.value); setError(''); }} />
      {mismatch && <small className="ss-error">{t('The passwords do not match.')}</small>}</label>
    <button type="button" className="ss-show" aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}{show ? t('Hide passwords') : t('Show passwords')}</button>
    {!!error && <p className="ss-error" role="alert">{t(error)}</p>}
    <button className="btn ss-password-save" disabled={busy || !ready}>{busy ? t('Saving…') : t('Change password')}</button>
  </form>;
}

// Settings -> Delete account. Asks for the password, then the server deletes the iSmart Realty account and the seller's Seller Studio data.
function DeleteAccount({ t, owner, onCancel, onDeleted }: { t: Props['t']; owner: boolean; onCancel: () => void; onDeleted: () => void }) {
  const [password, setPassword] = useState(''), [show, setShow] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const ready = !!password && sure;
  async function remove(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/app-auth/delete', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      const result = await response.json().catch(() => ({})) as { error?: string; cleanup?: boolean };
      if (!response.ok) throw new Error(result.error || t('Could not delete your account.'));
      if (result.cleanup === false) window.alert(t('Your account is deleted, but some of your Seller Studio data could not be removed yet. Contact support so we can finish it.'));
      setPassword('');
      clearWorkspaceCopy();
      onDeleted();
    } catch (cause) { setError((cause as Error).message || t('Could not delete your account.')); setBusy(false); }
  }
  return <form className="ss-form ss-password" onSubmit={remove} noValidate>
    <p className="ss-meta"><b>{t('This cannot be undone.')}</b> {owner ? t('Your account, all your properties, enquiries, documents and your team’s access to this workspace will be permanently deleted.') : t('Your account will be permanently deleted and you will be removed from this workspace.')}</p>
    <label className="ss-field"><span>{t('Password')}</span><input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} maxLength={128} disabled={busy} onChange={e => { setPassword(e.target.value); setError(''); }} /></label>
    <button type="button" className="ss-show" aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}{show ? t('Hide password') : t('Show password')}</button>
    <label className="ss-check"><input type="checkbox" checked={sure} disabled={busy} onChange={e => setSure(e.target.checked)} /><span>{t('I understand my account and data will be deleted permanently.')}</span></label>
    {!!error && <p className="ss-error" role="alert">{t(error)}</p>}
    <button className="btn ss-delete-confirm" disabled={busy || !ready}>{busy ? t('Deleting…') : t('Delete my account')}</button>
    <button type="button" className="ss-confirm-cancel" disabled={busy} onClick={onCancel}>{t('Cancel')}</button>
  </form>;
}
