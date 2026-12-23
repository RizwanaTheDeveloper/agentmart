import { useCallback, useEffect, useState } from 'react';
import { buyerApi, type SavedSearch } from './api';
import { useBuyer } from './state';

const rupees = (value: number) => value >= 1e7 ? `₹${+(value / 1e7).toFixed(2)} Cr` : value >= 1e5 ? `₹${+(value / 1e5).toFixed(2)} L` : `₹${Math.round(value).toLocaleString('en-IN')}`;

// "Plots in Guntur under ₹50 L": the label a saved search shows in the list and in its alerts.
export function searchName(s: Pick<SavedSearch, 'city' | 'type' | 'purpose' | 'minPrice' | 'maxPrice'>) {
  const what = s.type ? `${s.type}s` : 'Properties';
  const price = s.maxPrice && s.minPrice ? ` ${rupees(s.minPrice)} – ${rupees(s.maxPrice)}` : s.maxPrice ? ` under ${rupees(s.maxPrice)}` : s.minPrice ? ` above ${rupees(s.minPrice)}` : '';
  return `${what}${s.purpose === 'rent' ? ' for rent' : s.purpose === 'sale' ? ' for sale' : ''}${s.city ? ` in ${s.city}` : ''}${price}`;
}

export type NewSearch = { city: string; type: string; purpose: string; minPrice: number; maxPrice: number };

export function useSavedSearches() {
  const token = useBuyer().session?.token;
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!token) { setSearches([]); return; }
    try { setSearches((await buyerApi<{ searches: SavedSearch[] }>('saved-searches', { token })).searches); setError(''); }
    catch { /* keep what is shown */ }
  }, [token]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => token ? buyerApi<{ searches: SavedSearch[] }>('saved-searches', { token }).then(r => r.searches).catch(() => null) : []).then(list => { if (active && list) setSearches(list); });
    return () => { active = false; };
  }, [token]);
  const add = useCallback(async (value: NewSearch) => {
    if (!token) throw Error('Sign in to save a search.');
    const { search } = await buyerApi<{ search: SavedSearch }>('saved-searches', { method: 'POST', token, body: { ...value, name: searchName({ ...value }) } });
    setSearches(list => [search, ...list]);
    return search;
  }, [token]);
  const toggle = useCallback(async (id: string, enabled: boolean) => {
    if (!token) return;
    setSearches(list => list.map(s => s.id === id ? { ...s, enabled } : s));
    try { await buyerApi('saved-searches/' + id, { method: 'PUT', token, body: { enabled } }); }
    catch { setError('Could not update this search.'); void refresh(); }
  }, [token, refresh]);
  const remove = useCallback(async (id: string) => {
    if (!token) return;
    setSearches(list => list.filter(s => s.id !== id));
    try { await buyerApi('saved-searches/' + id, { method: 'DELETE', token }); }
    catch { setError('Could not delete this search.'); void refresh(); }
  }, [token, refresh]);
  return { searches, error, add, toggle, remove, refresh, signedIn: !!token };
}
