// The seller's Overview as it was last seen, so switching to Seller shows it at once while Seller Studio loads.
// Kept in memory and on this device for the signed-in account only, and removed when nobody is signed in.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import type { Chrome } from './slot';
import { readReply, startCopy } from './start-copy';

export type StartView = { account: string; data: WorkspaceData | null; chrome: Chrome | null; language: string; currency: string };

const storageKey = 'agentmart-seller-start-v1';
// Android cannot read back a stored value of about 2 MB; a larger one is kept in memory only.
const LIMIT = 900000;
let current: StartView | null = null, stored = '', lastReply = '', wanted = '';
// All of this account's records, for the native screens drawn over Seller Studio. In memory only.
let full: { account: string; data: WorkspaceData } | null = null;
const listeners = new Set<() => void>();

function keep(change: Partial<StartView>, account: string) {
  const before = current?.account === account ? current : { account, data: null, chrome: null, language: 'en', currency: 'INR' };
  current = { ...before, ...change };
  listeners.forEach(listener => listener());
  const text = JSON.stringify(current);
  if (text === stored || account !== wanted) return;
  stored = text;
  void (text.length > LIMIT ? AsyncStorage.removeItem(storageKey) : AsyncStorage.setItem(storageKey, text)).catch(() => undefined);
}

// Called with the signed-in account (or '' when signed out): reads its copy ready for the switch, or removes what was kept.
export async function prepareStart(account: string) {
  if (account === wanted) return;
  wanted = account;
  if (full?.account !== account) full = null;
  if (current && current.account !== account) { current = null; lastReply = ''; stored = ''; }
  if (!account) { current = null; lastReply = ''; stored = ''; await AsyncStorage.removeItem(storageKey).catch(() => undefined); return; }
  try {
    const text = await AsyncStorage.getItem(storageKey), saved = JSON.parse(text || 'null') as StartView | null;
    if (saved && saved.account === account && wanted === account && !current) { current = saved; stored = text!; listeners.forEach(listener => listener()); }
  } catch { /* Seller Studio opens with an empty frame instead. */ }
}

export function keepReply(text: string, account: string) {
  if (text === lastReply) return;
  const data = readReply(text, account);
  if (data) { lastReply = text; full = { account, data }; keep({ data: startCopy(data) }, account); }
}
export const keepLook = (look: Pick<StartView, 'chrome' | 'language' | 'currency'>, account: string) => keep(look, account);

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useStartView(account: string) {
  const view = useSyncExternalStore(subscribe, () => current, () => null);
  return view?.account === account ? view : null;
}
export function useFullData(account: string) {
  const kept = useSyncExternalStore(subscribe, () => full, () => null);
  return kept?.account === account ? kept.data : null;
}
export const startData = (account: string) => current?.account === account ? current.data : null;
