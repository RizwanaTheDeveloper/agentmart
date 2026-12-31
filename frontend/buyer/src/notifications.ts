import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import type { BuyerEnquiry } from './api';
import { useBuyer } from './state';
import { useNotificationPrefs, type NotificationPrefs } from './buyer-settings';

// In-app notifications for the buyer, built from what sellers write on an enquiry: replies, acceptance or decline, and a planned follow-up.
export type Notice = { kind: keyof NotificationPrefs; id: string; enquiryId?: string; propertyId: string; title: string; body: string; at: string; app?: boolean };

const POLL_MS = 45000;
const seenKey = (userId: string) => `agentmart-notices-seen-v1:${userId}`;

export function buildNotices(enquiries: BuyerEnquiry[]): Notice[] {
  const notices: Notice[] = [];
  for (const e of enquiries) {
    const base = { enquiryId: e.id, propertyId: e.propertyId };
    for (const m of e.messages || []) if (m.from === 'seller') notices.push({ ...base, kind: 'replies', id: `${e.id}:m:${m.at}`, title: 'The seller replied', body: m.body, at: m.at });
    if (e.status === 'Accepted' || e.status === 'Declined') notices.push({ ...base, kind: 'status', id: `${e.id}:s:${e.status}`, title: e.status === 'Accepted' ? 'Your enquiry was accepted' : 'Your enquiry was declined', body: e.status === 'Accepted' ? 'The seller will be in touch about this property.' : 'The seller cannot take this enquiry forward.', at: e.statusAt || e.updated || e.created });
    if (e.followUp && Number.isFinite(Date.parse(e.followUp))) notices.push({ ...base, kind: 'followUps', id: `${e.id}:f:${e.followUp}`, title: 'A follow-up is planned', body: `The seller plans to follow up on ${new Date(e.followUp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`, at: e.followUpAt || e.updated || e.created });
  }
  return notices.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// The "last seen" time is shared by every screen that shows the count, so opening the list clears the badge everywhere.
const seen: Record<string, string> = {};
const loaded = new Set<string>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());

export function useNotifications({ poll = false }: { poll?: boolean } = {}) {
  const store = useBuyer();
  const userId = store.session?.user.id || '';
  const [, bump] = useState(0);
  // Only the kinds the buyer left switched on in Settings.
  const { prefs } = useNotificationPrefs(userId);
  const joined = store.joined;
  const notices = useMemo(() => {
    if (!userId) return [];
    // A welcome message from iSmart Realty, dated when the buyer joined. Until the server has sent that date it has no time and sits last.
    const welcome: Notice = { kind: 'replies', id: 'welcome', app: true, propertyId: '', title: 'Welcome to iSmart Realty', body: 'Hi! Find homes with Airaa, and message sellers from Enquiries.', at: joined };
    return [...buildNotices(store.enquiries), welcome, ...store.listingAlerts.map((n): Notice => ({ id: n.id, propertyId: n.propertyId, title: n.title, body: n.body, at: n.at, kind: n.kind === 'promotions' || n.kind === 'savedSearches' || n.kind === 'priceDrops' || n.kind === 'visits' ? n.kind : 'listings' }))].filter(n => prefs[n.kind]).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }, [userId, joined, store.enquiries, store.listingAlerts, prefs]);

  useEffect(() => { const listener = () => bump(value => value + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  useEffect(() => {
    if (!userId || loaded.has(userId)) return;
    void AsyncStorage.getItem(seenKey(userId)).catch(() => null).then(value => { loaded.add(userId); if (value) seen[userId] = value; publish(); });
  }, [userId]);
  // Check for new replies while the app is open: every 45 seconds, and whenever the app comes back to the front.
  const refreshEnquiries = store.refreshEnquiries;
  useEffect(() => {
    if (!poll || !userId) return;
    const timer = setInterval(() => { void refreshEnquiries(); }, POLL_MS);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refreshEnquiries(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [poll, userId, refreshEnquiries]);

  const lastSeen = seen[userId] ? Date.parse(seen[userId]) : 0;
  const ready = !userId || loaded.has(userId);
  const unread = ready ? notices.filter(n => Date.parse(n.at) > lastSeen).length : 0;
  const markSeen = useCallback(() => {
    if (!userId) return;
    const newest = notices.reduce((latest, n) => Math.max(latest, Date.parse(n.at) || 0), 0);
    if (!newest) return;
    seen[userId] = new Date(newest).toISOString(); publish();
    void AsyncStorage.setItem(seenKey(userId), seen[userId]).catch(() => undefined);
  }, [userId, notices]);
  return { notices, unread, lastSeen, markSeen, ready, signedIn: !!userId };
}
