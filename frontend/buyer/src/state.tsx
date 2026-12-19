import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { listings as samples, type BuyerListing } from './data/listings';
import { ApiError, buyerApi, publishedListings, warmBuyerApi, type ListingAlert, type BuyerEnquiry, type BuyerSession } from './api';
import { sessionStorage } from './session-storage';
import { useAuth } from './auth/AuthProvider';
import { authClient } from './auth/client';

type Draft = { id: string; propertyId: string; message: string; created: string };
type Data = { saved: string[]; compared: string[]; drafts: Draft[] };
type RemoteState = Data & { version: number };
type Store = Data & {
  ready: boolean; notice: string; dismiss: () => void; save: (id: string) => void; compare: (id: string) => void;
  addDraft: (id: string, message: string) => Promise<void>; deleteDraft: (id: string) => void;
  listings: BuyerListing[]; live: boolean; loading: boolean; connectionError: string; session: BuyerSession | null;
  listingAlerts: ListingAlert[]; enquiries: BuyerEnquiry[]; refresh: () => Promise<void>; refreshEnquiries: () => Promise<void>; browse: (live: boolean) => void;
  authenticate: (create: boolean, name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>; sendEnquiry: (propertyId: string, message: string, requestId: string) => Promise<string>;
  ensureSession: () => Promise<BuyerSession | null>; deleteData: () => Promise<void>;
};
const initial = (): Data => ({ saved: [], compared: [], drafts: [] });
const demoKey = 'agentmart-buyer-expo-v1';
// Properties saved while signed out are kept on this device, and moved into the account at the next sign-in.
const guestKey = 'agentmart-buyer-guest-v1';
const listingsKey = 'agentmart-buyer-listings-v1';
const readGuest = (raw: string | null): Data => {
  const empty = initial();
  if (!raw) return empty;
  try {
    const d = JSON.parse(raw), ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 100) : []);
    return { saved: [...new Set(ids(d.saved))].slice(0, 200), compared: [...new Set(ids(d.compared))].slice(0, 3),
      drafts: Array.isArray(d.drafts) ? d.drafts.filter((x: Draft) => x && typeof x.id === 'string' && typeof x.propertyId === 'string' && typeof x.message === 'string' && typeof x.created === 'string').slice(0, 100) : [] };
  } catch { return empty; }
};
const Context = createContext<Store | null>(null);

export function BuyerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(initial), [ready, setReady] = useState(false);
  const [notice, setNotice] = useState(''), [session, setSession] = useState<BuyerSession | null>(null);
  const [live, setLive] = useState(true), [catalogue, setCatalogue] = useState<BuyerListing[]>([]);
  const [loading, setLoading] = useState(false), [connectionError, setConnectionError] = useState('');
  const [enquiries, setEnquiries] = useState<BuyerEnquiry[]>([]), [hydrated, setHydrated] = useState(false);
  const [listingAlerts, setListingAlerts] = useState<ListingAlert[]>([]);
  const dataRef = useRef(data), version = useRef(0), generation = useRef(0);
  const queue = useRef(Promise.resolve()), demoData = useRef<Data>(initial()), guestData = useRef<Data>(initial()), pending = useRef(0);
  const apply = useCallback((next: Data) => { dataRef.current = next; setData(next); }, []);
  const invalidate = useCallback(() => { generation.current++; }, []);

  useEffect(() => {
    let active = true;
    warmBuyerApi();
    Promise.all([AsyncStorage.getItem(demoKey), sessionStorage.get(), AsyncStorage.getItem(guestKey).catch(() => null)]).then(([raw, savedSession, guestRaw]) => {
      if (!active) return;
      guestData.current = readGuest(guestRaw);
      if (raw) {
        try {
          const d = JSON.parse(raw), valid = (id: unknown): id is string => typeof id === 'string' && samples.some(p => p.id === id);
          demoData.current = { saved: Array.isArray(d.saved) ? d.saved.filter(valid).slice(0, 200) : [], compared: Array.isArray(d.compared) ? d.compared.filter(valid).slice(0, 3) : [], drafts: Array.isArray(d.drafts) ? d.drafts.filter((x: Draft) => x && typeof x.id === 'string' && valid(x.propertyId) && typeof x.message === 'string' && typeof x.created === 'string').slice(0, 100) : [] };
        } catch { setNotice('Device demo data could not be read.'); }
      }
      if (savedSession) {
        try { const saved = JSON.parse(savedSession); if (typeof saved.token === 'string' && saved.user?.id && saved.expires > Date.now()) { viaAccount.current = saved.viaAccount === true; setSession(saved); setLive(true); } } catch { /* Ignore invalid cached session. */ }
      }
    }).catch(() => { if (active) setNotice('Device storage could not be loaded.'); }).finally(() => { if (active) setHydrated(true); });
    return () => { active = false; };
  }, []);

  // Links the signed-in iSmart Realty account using a fresh access token (the stored one may have expired in the background).
  // If the server still says the token is bad, refresh once more and retry before giving up.
  async function linkWithAccount() {
    const link = async () => { const token = await authClient.freshToken(); if (!token) throw new ApiError('Sign in to your iSmart Realty account again.', 401); return buyerApi<BuyerSession>('auth/account', { method: 'POST', body: { accessToken: token } }); };
    try { return await link(); }
    catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; await authClient.restore().catch(() => null); return link(); }
  }
  const account = useAuth(), linkedFor = useRef(''), viaAccount = useRef(false), [linkTry, setLinkTry] = useState(0);
  // A signed-in iSmart Realty buyer account gets a buyer session automatically, so enquiries work without a second sign-in.
  useEffect(() => {
    const acct = account.session;
    if (!hydrated || account.restoring || session || !acct || acct.user.role !== 'BUYER' || linkedFor.current === acct.user.id) return;
    linkedFor.current = acct.user.id;
    void linkWithAccount().then(async next => {
      viaAccount.current = true;
      try { await sessionStorage.set(JSON.stringify({ ...next, viaAccount: true })); } catch { /* The session still works until the page closes. */ }
      generation.current++; setReady(false); setSession(next); setLive(true);
    }).catch(() => { linkedFor.current = ''; /* Try again shortly (the server may have been asleep), so no second sign-in is ever needed. */ setTimeout(() => setLinkTry(n => n + 1), 5000); });
  }, [account.session, account.restoring, hydrated, session, linkTry]);
  useEffect(() => {
    if (!hydrated || account.restoring || account.session || !session || !viaAccount.current) return;
    viaAccount.current = false; linkedFor.current = '';
    void signOut().catch(() => { /* Cleared locally on the next start. */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.session, account.restoring, hydrated, session]);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setConnectionError(''); setReady(false);
    try {
      if (!live) { apply(demoData.current); setReady(true); return; }
      // Show the properties from the last visit straight away; the fresh list replaces them when it arrives.
      void AsyncStorage.getItem(listingsKey).then(raw => {
        if (!raw || current !== generation.current) return;
        try { const cached = JSON.parse(raw); if (Array.isArray(cached)) setCatalogue(now => now.length ? now : cached); } catch { /* Ignore a damaged cache. */ }
      }).catch(() => undefined);
      // Show the fresh listings the moment they arrive. They must not wait for (or be lost to a failure of) the saved
      // properties and enquiries requests below, otherwise a reload keeps showing the old cached list.
      const listings = publishedListings();
      void listings.then(list => { if (current === generation.current) setCatalogue(list); }).catch(() => undefined);
      const [properties, state, incoming] = await Promise.all([
        listings,
        session ? buyerApi<RemoteState>('state', { token: session.token }) : Promise.resolve({ ...guestData.current, version: 0 }),
        session ? buyerApi<{ enquiries: BuyerEnquiry[] }>('enquiries', { token: session.token }) : Promise.resolve({ enquiries: [] }),
      ]);
      if (current !== generation.current) return;
      let account = state;
      const guest = guestData.current;
      if (session && (guest.saved.length || guest.compared.length || guest.drafts.length)) {
        // Signing in: bring over what was saved on this device while signed out.
        const merged: Data = { saved: [...new Set([...state.saved, ...guest.saved])].slice(0, 200), compared: [...new Set([...state.compared, ...guest.compared])].slice(0, 3), drafts: [...state.drafts, ...guest.drafts.filter(d => !state.drafts.some(x => x.id === d.id))].slice(0, 100) };
        try {
          account = await buyerApi<RemoteState>('state', { method: 'PUT', token: session.token, body: { ...merged, version: state.version } });
          guestData.current = initial(); await AsyncStorage.removeItem(guestKey).catch(() => undefined);
          if (current !== generation.current) return;
        } catch { /* Keep the device copy and try again next time. */ }
      }
      setCatalogue(properties); apply(account);
      try { const text = JSON.stringify(properties); if (text.length < 3_000_000) void AsyncStorage.setItem(listingsKey, text).catch(() => undefined); } catch { /* The cache is optional. */ } version.current = account.version; setEnquiries(incoming.enquiries); setReady(true);
    } catch (error) {
      if (current !== generation.current) return;
      setConnectionError((error as Error).message);
      if (error instanceof ApiError && error.status === 401) { setSession(null); await sessionStorage.remove(); }
    } finally { if (current === generation.current) setLoading(false); }
  }, [live, session, apply]);
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      apply(initial()); setEnquiries([]); setListingAlerts([]); setCatalogue([]);
      void refresh();
    });
    return () => { active = false; invalidate(); };
  }, [hydrated, refresh, apply, invalidate]);

  // Save, Compare and drafts change on screen the moment they are tapped; the save to the server or the phone follows
  // behind, one at a time and in order. If a save fails, the screen goes back to how it was and the reason is shown.
  function change(transform: (previous: Data) => Data): Promise<void> {
    if (!ready) return Promise.resolve();
    const current = generation.current, before = dataRef.current;
    let next: Data;
    try {
      next = transform(before);
      if (next.saved.length > 200 || next.drafts.length > 100) throw Error('Your saved properties or drafts limit has been reached.');
    } catch (error) { setNotice((error as Error).message); return Promise.resolve(); }
    apply(next);
    pending.current++;
    const result = queue.current.then(async () => {
      if (current !== generation.current) return;
      if (live && session) {
        const saved = await buyerApi<RemoteState>('state', { method: 'PUT', token: session.token, body: { ...next, version: version.current } });
        if (current !== generation.current) return;
        version.current = saved.version;
        // Take the server's copy only when no later tap is waiting, so a quick second tap is not undone on screen.
        if (pending.current === 1) apply(saved);
      } else if (!live) { await AsyncStorage.setItem(demoKey, JSON.stringify(next)); demoData.current = next; }
      else { await AsyncStorage.setItem(guestKey, JSON.stringify(next)); guestData.current = next; }
    }).catch(error => {
      if (current !== generation.current) return;
      setNotice((error as Error).message);
      if (error instanceof ApiError && error.status === 409) void refresh();
      else if (pending.current === 1) apply(before);
    }).finally(() => { pending.current--; });
    queue.current = result;
    return result;
  }
  async function authenticate(create: boolean, name: string, email: string, password: string) {
    const next = await buyerApi<BuyerSession>(create ? 'auth/register' : 'auth/login', { method: 'POST', body: { name, email, password } });
    try { await sessionStorage.set(JSON.stringify(next)); }
    catch { setNotice('Signed in for this session. Device storage could not remember your login.'); }
    generation.current++; setReady(false); setSession(next); setLive(true);
  }
  async function signOut() {
    if (session) {
      // Revoke in the background: a sleeping or slow server must not delay or block signing out on this device.
      void buyerApi('auth/logout', { method: 'POST', token: session.token }).catch(() => undefined);
    }
    try { await sessionStorage.remove(); } catch { /* Cleared on the next start. */ }
    generation.current++; setReady(false); setSession(null); apply(initial()); setEnquiries([]);
  }
  // Account deletion: removes this buyer's saved properties, drafts and enquiry links on the server, then forgets them here.
  async function deleteData() {
    const active = await ensureSession();
    if (active) await buyerApi('auth/delete', { method: 'POST', token: active.token });
    try { await sessionStorage.remove(); } catch { /* Cleared on the next start. */ }
    generation.current++; setReady(false); setSession(null); apply(initial()); setEnquiries([]);
  }
  // Signed in to the app but not yet linked (the server was asleep or busy): link now, so there is no second sign-in.
  // Returns null only when the user is not signed in to the app at all.
  async function ensureSession(): Promise<BuyerSession | null> {
    if (session) return session;
    if (!account.session) return null;
    if (account.session.user.role !== 'BUYER') throw Error('You are signed in with a Seller account. Sign in with a Buyer account to send enquiries.');
    const linked = await linkWithAccount();
    viaAccount.current = true; linkedFor.current = account.session.user.id;
    try { await sessionStorage.set(JSON.stringify({ ...linked, viaAccount: true })); } catch { /* The session still works until the page closes. */ }
    generation.current++; setReady(false); setSession(linked); setLive(true);
    return linked;
  }
  async function sendEnquiry(propertyId: string, message: string, requestId: string) {
    const active = await ensureSession();
    if (!active) throw Error('Sign in to send an enquiry about a published property.');
    const current = generation.current;
    const sent = await buyerApi<{ id: string }>('enquiries', { method: 'POST', token: active.token, body: { propertyId, message, requestId, phone: account.session?.user.phone || '' } });
    if (current === generation.current) setNotice('Message sent to the seller.');
    return sent.id;
  }
  // A quiet update of just the enquiries, so seller replies show up without reloading the whole app.
  const refreshEnquiries = useCallback(async () => {
    if (!session || !live) return;
    const current = generation.current;
    try {
      const [result, alerts] = await Promise.all([
        buyerApi<{ enquiries: BuyerEnquiry[] }>('enquiries', { token: session.token }).catch(() => null),
        buyerApi<{ alerts: ListingAlert[] }>('listing-alerts', { token: session.token }).catch(() => null),
      ]);
      if (current === generation.current && alerts) setListingAlerts(alerts.alerts);
      if (current === generation.current && result) setEnquiries(result.enquiries);
    } catch { /* Keep what is shown; the next check tries again. */ }
  }, [session, live]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void refreshEnquiries(); }); return () => { active = false; }; }, [refreshEnquiries]);
  // New or withdrawn listings from Seller Studio appear without a reload: re-check quietly every minute and whenever the app comes back to the front.
  useEffect(() => {
    if (!hydrated || !live) return;
    const check = () => {
      const current = generation.current;
      void publishedListings().then(list => { if (current === generation.current) setCatalogue(list); }).catch(() => undefined);
    };
    const timer = setInterval(() => { if (AppState.currentState === 'active') check(); }, 60000);
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [hydrated, live]);
  function browse(_next: boolean) { /* The sample catalogue was removed: the Buyer app only shows seller-published listings. */ }
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 7000); return () => clearTimeout(timer); }, [notice]);
  return <Context.Provider value={{ ...data, ready, notice, dismiss: () => setNotice(''), session, live, listings: catalogue, loading, connectionError, listingAlerts, enquiries, refresh, refreshEnquiries, browse, authenticate, signOut, sendEnquiry, ensureSession, deleteData,
    save: id => change(old => ({ ...old, saved: old.saved.includes(id) ? old.saved.filter(x => x !== id) : [...old.saved, id] })),
    compare: id => change(old => { if (!old.compared.includes(id) && old.compared.length >= 3) throw Error('Compare up to three properties. Remove one first.'); return { ...old, compared: old.compared.includes(id) ? old.compared.filter(x => x !== id) : [...old.compared, id] }; }),
    addDraft: (propertyId, message) => { if (!message.trim()) return Promise.resolve(); return change(old => ({ ...old, drafts: [{ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, propertyId, message: message.trim().slice(0, 2000), created: new Date().toISOString() }, ...old.drafts] })); },
    deleteDraft: id => change(old => ({ ...old, drafts: old.drafts.filter(d => d.id !== id) })),
  }}>{children}</Context.Provider>;
}
export function useBuyer() { const store = useContext(Context); if (!store) throw Error('BuyerProvider is missing'); return store; }

// For features that need a signed-in buyer: signed in to the iSmart Realty account counts, even before the buyer session is linked.
// getToken links it on the spot when needed, and throws with the reason (such as a Seller account) when it cannot.
export type BuyerAuth = { signedIn: boolean; getToken: () => Promise<string> };
export function useBuyerAuth(): BuyerAuth {
  const store = useBuyer(), account = useAuth();
  return {
    signedIn: !!store.session || !!account.session,
    getToken: async () => {
      const active = store.session ?? await store.ensureSession();
      if (!active) throw new ApiError('Sign in to your iSmart Realty account first.', 401);
      return active.token;
    },
  };
}
