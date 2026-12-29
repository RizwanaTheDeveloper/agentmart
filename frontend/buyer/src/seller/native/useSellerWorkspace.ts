// The seller's records, read straight from the Seller server by the app. No web page is involved.
import { useCallback, useEffect, useState } from 'react';
import { fetch } from 'expo/fetch';
import { useAuth } from '../../auth/AuthProvider';
import { authClient } from '../../auth/client';
import type { WorkspaceData } from '../../../../seller/lib/model';
import { sellerAddress } from '../config';

export const sellerOrigin = () => { const { url } = sellerAddress(); return url ? new URL(url).origin : ''; };

// The server refuses a session cookie left by another account on this phone.
const accountHeader = (account: string): Record<string, string> => account ? { 'X-Agentmart-Account': account } : {};

async function loadWorkspace(origin: string, account: string): Promise<WorkspaceData> {
  const read = () => fetch(`${origin}/api/workspace`, { credentials: 'include', headers: accountHeader(account) });
  let reply = await read();
  if (reply.status === 401) {
    // The Seller server keeps its own session cookie, made from the app's sign-in.
    const token = await authClient.freshToken();
    if (token) {
      await fetch(`${origin}/api/app-session`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
      reply = await read();
    }
  }
  const body = await reply.json() as WorkspaceData & { error?: string };
  if (!reply.ok) throw Error(body.error || 'Seller Studio could not be loaded.');
  return body;
}

// Saves a change on the Seller server. The server decides what this account may do.
async function send(origin: string, account: string, action: string, values: object) {
  const reply = await fetch(`${origin}/api/workspace`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', ...accountHeader(account) }, body: JSON.stringify({ action, ...values }) });
  const body = await reply.json().catch(() => ({})) as { error?: string };
  if (!reply.ok) throw Error(body.error || 'Something went wrong. Try again.');
}

export type Perform = (action: string, values: object) => Promise<WorkspaceData | null>;

export function useSellerWorkspace() {
  const origin = sellerOrigin();
  const account = useAuth().session?.user.id || '';
  // Kept with its account, so one seller's records are never shown to the next.
  const [kept, setData] = useState<{ account: string; data: WorkspaceData } | null>(null);
  const data = kept?.account === account ? kept.data : null;
  const [error, setError] = useState(origin ? '' : 'The Seller server address is not set.');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!origin) return;
    let active = true;
    loadWorkspace(origin, account).then(next => { if (active) { setData({ account, data: next }); setError(''); } }, (e: unknown) => { if (active) setError(e instanceof Error ? e.message : 'Seller Studio could not be loaded.'); });
    return () => { active = false; };
  }, [origin, account, attempt]);
  // Saves, then reads the records again and hands them back.
  const perform = useCallback<Perform>(async (action, values) => {
    if (data?.demo) throw Error('Sample mode is read-only. Open your workspace to save real records.');
    await send(origin, account, action, values);
    // The save has happened even if reading again fails; the next check catches up.
    const next = await loadWorkspace(origin, account).catch(() => null);
    if (next) setData({ account, data: next });
    return next;
  }, [origin, account, data?.demo]);
  return { data, error, origin, perform, retry: useCallback(() => { setError(''); setAttempt(n => n + 1); }, []) };
}
