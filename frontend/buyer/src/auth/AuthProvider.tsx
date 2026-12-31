import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { prepareStart } from '../seller/lib/start-view';
import { authClient, AuthError, type AccountSession, type AccountUser } from './client';

type AuthStore = {
  session: AccountSession | null; restoring: boolean; connectionError: string;
  signIn: (create: boolean, values: { name: string; email: string; phone?: string; phoneProof?: string; password: string; role: AccountUser['role'] }) => Promise<AccountSession>;
  google: (idToken: string, role: AccountUser['role']) => Promise<AccountSession>;
  switchRole: (role: AccountUser['role']) => Promise<void>;
  signOut: () => Promise<void>; deleteAccount: () => Promise<void>; refresh: () => Promise<void>;
};
const Context = createContext<AuthStore | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AccountSession | null>(null);
  const [restoring, setRestoring] = useState(true), [connectionError, setConnectionError] = useState('');
  const generation = useRef(0);
  // Failed attempts to reach the account service since the last success; each one schedules the next try.
  const [failures, setFailures] = useState(0);
  useEffect(() => {
    let active = true;
    const operation = ++generation.current;
    authClient.warmUp();
    void authClient.restore().then(next => { if (active && operation === generation.current) setSession(next); })
      .catch(async error => {
        // No connection, or the server is asleep: open the app as the person who was signed in, and keep trying in the background.
        const known = await authClient.remembered();
        if (!active || operation !== generation.current) return;
        if (known) setSession(known);
        setConnectionError((error as Error).message); setFailures(1);
      })
      .finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session && !failures) return;
    let running = false;
    const renew = () => {
      if (running) return;
      running = true;
      const operation = generation.current;
      void authClient.restore().then(next => { if (operation === generation.current) { setSession(next); setConnectionError(''); setFailures(0); } })
        .catch(error => { if (operation === generation.current) { setConnectionError((error as Error).message); setFailures(count => count + 1); } })
        .finally(() => { running = false; });
    };
    // Renew shortly before the token runs out; after a failure, try again in 5 seconds, then 10, 20 and so on up to a minute.
    const timer = setTimeout(renew, failures ? Math.min(60000, 5000 * 2 ** (failures - 1)) : Math.max(0, (session?.expiresAt || 0) - Date.now() - 30000));
    const subscription = AppState.addEventListener('change', state => { if (state === 'active' && failures) renew(); });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [session, failures]);

  // The seller's last Overview is read ready for a switch, and removed from the phone once nobody is signed in.
  const accountId = session?.user.id || '';
  useEffect(() => { if (!restoring) void prepareStart(accountId); }, [restoring, accountId]);

  async function refresh() {
    try { setSession(await authClient.me()); setConnectionError(''); }
    catch (error) { if (error instanceof AuthError && error.status === 401) setSession(null); throw error; }
  }
  return <Context.Provider value={{ session, restoring, connectionError, refresh,
    signIn: async (create, values) => { generation.current++; const next = await authClient.signIn(create, values); setFailures(0); setSession(next); setConnectionError(''); return next; },
    google: async (idToken, role) => { generation.current++; const next = await authClient.google(idToken, role); setFailures(0); setSession(next); setConnectionError(''); return next; },
    deleteAccount: async () => { await authClient.deleteAccount(); generation.current++; setFailures(0); setSession(null); setConnectionError(''); },
    switchRole: async role => { const next = await authClient.switchRole(role); if (next) setSession(next); },
    signOut: async () => { generation.current++; await authClient.signOut(); setFailures(0); setSession(null); setConnectionError(''); },
  }}>{children}</Context.Provider>;
}
export function useAuth() { const store = useContext(Context); if (!store) throw Error('AuthProvider is missing.'); return store; }
