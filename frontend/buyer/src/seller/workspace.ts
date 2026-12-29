// The seller workspace on the phone: the signed-in seller's token, the workspace data, and the writes that change it.
// Every request goes to the seller server with the account token (see seller-api.ts). Screens share this one copy of the data.
import { useCallback, useEffect, useState } from 'react';
import { authClient } from '../auth/client';
import { sellerApi } from './seller-api';

export type SellerRole = 'owner' | 'manager' | 'agent' | 'viewer' | (string & {});
export type SellerUser = { userId: string; name: string; email: string; role: SellerRole; active: number };
export type SellerMember = { userId: string; name: string; email: string; role: SellerRole; active: number };
// A record of any kind (property, enquiry, visit, branch, reference, document, docaccess, ...). The fields depend on `kind`.
export type SellerRecord = { id: string; kind: string; version: number; created: string; updated?: string; [field: string]: any };
export type SellerWorkspace = {
  workspace: { id: string; name: string };
  user: SellerUser;
  members: SellerMember[];
  records: SellerRecord[];
  activity: unknown[];
  documentEncryptionConfigured: boolean;
};
// Writes go through POST /api/workspace with { action, ...body }, then the workspace is reloaded. The result is the server's reply.
export type Perform = (action: string, body?: Record<string, unknown>) => Promise<any>;

// The account token, renewed when it is close to expiring. Empty until the seller is signed in.
export function useSellerToken() {
  const [token, setToken] = useState('');
  useEffect(() => { void authClient.freshToken().then(value => setToken(value || '')).catch(() => setToken('')); }, []);
  return token;
}

export function useSellerWorkspace() {
  const token = useSellerToken();
  const [data, setData] = useState<SellerWorkspace | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try { setData(await sellerApi<SellerWorkspace>('workspace', { token })); setError(''); }
    catch (cause) { setError((cause as Error).message || 'Your workspace could not be loaded.'); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);

  const perform: Perform = useCallback(async (action, body = {}) => {
    const result = await sellerApi<any>('workspace', { token, body: { action, ...body } });
    await reload();
    return result;
  }, [token, reload]);

  return { token, data, error, loading, reload, perform };
}
