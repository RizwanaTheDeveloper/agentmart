import { useCallback, useEffect, useState } from 'react';
import { buyerApi, type BuyerVisit } from './api';
import { useBuyer } from './state';

const watchers = new Set<() => void>();
export const visitsChanged = () => watchers.forEach(watcher => watcher());
export const watchVisits = (watcher: () => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; };

// The buyer's site visits for one property. The server enforces the rules: a visit needs an open enquiry, a time at least 2 hours ahead
// and within 90 days, and at most two reschedules.
export function useVisits(propertyId: string) {
  const store = useBuyer();
  const token = store.session?.token;
  const [visits, setVisits] = useState<BuyerVisit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!token) return null;
    try { return (await buyerApi<{ visits: BuyerVisit[] }>('visits', { token })).visits; } catch { return null; }
  }, [token]);
  useEffect(() => {
    let active = true;
    const read = () => void load().then(list => { if (active && list) setVisits(list); });
    void Promise.resolve().then(read);
    const stop = watchVisits(read);
    return () => { active = false; stop(); };
  }, [load]);
  const mine = visits.filter(v => v.propertyId === propertyId);
  // The visit to show: one still planned, otherwise the most recent.
  const current = mine.find(v => v.status === 'Proposed' || v.status === 'Confirmed') || mine[0] || null;
  // An open enquiry about this property is needed before a visit can be requested.
  const enquiry = store.enquiries.find(e => e.propertyId === propertyId && (e.status === 'Pending' || e.status === 'Accepted')) || null;

  async function run(work: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await work(); visitsChanged(); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); return false; }
    finally { setBusy(false); }
  }
  return {
    current, enquiry, busy, error, signedIn: !!token,
    request: (scheduled: string) => enquiry && token ? run(() => buyerApi('visits', { method: 'POST', token, body: { enquiryId: enquiry.id, scheduled } })) : Promise.resolve(false),
    confirm: () => current && token ? run(() => buyerApi(`visits/${current.id}/confirm`, { method: 'POST', token, body: {} })) : Promise.resolve(false),
    reschedule: (scheduled: string) => current && token ? run(() => buyerApi(`visits/${current.id}/reschedule`, { method: 'POST', token, body: { scheduled } })) : Promise.resolve(false),
    rate: (stars: number) => current && token ? run(() => buyerApi(`visits/${current.id}/rate`, { method: 'POST', token, body: { stars } })) : Promise.resolve(false),
    cancel: () => current && token ? run(() => buyerApi(`visits/${current.id}/cancel`, { method: 'POST', token, body: {} })) : Promise.resolve(false),
  };
}

// Day and time choices for the next week: tomorrow onwards (and today while a slot is still more than 2 hours away), four slots a day.
export function visitSlots(now = new Date()) {
  const hours = [10, 12, 16, 18], days: { key: string; date: Date; times: Date[] }[] = [];
  for (let i = 0; i < 8 && days.length < 7; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const times = hours.map(h => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h)).filter(d => d.getTime() - now.getTime() >= 2.2 * 3600000);
    if (times.length) days.push({ key: day.toDateString(), date: day, times });
  }
  return days;
}
