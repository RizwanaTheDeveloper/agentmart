import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { devServerHost } from '../seller/config';
import { authStorage } from './storage';

export type AccountUser = { id: string; name: string; email: string; role: 'BUYER' | 'SELLER'; phone?: string | null };
export type AccountSession = { accessToken: string; expiresAt: number; user: AccountUser; refreshToken?: string };
export class AuthError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
// Who is signed in on this device, so the app opens to their account without a connection. Not a credential: the server still decides.
const profileKey = 'agentmart-account-profile-v1';
const keepProfile = (user: AccountUser) => AsyncStorage.setItem(profileKey, JSON.stringify(user)).catch(() => undefined);
const forgetProfile = () => AsyncStorage.removeItem(profileKey).catch(() => undefined);
let current: AccountSession | null = null;
let refreshFlight: Promise<AccountSession | null> | null = null;
let epoch = 0;
// Counts the switches between Buyer and Seller. A renewal that was on its way during one still carries the role from before it.
let roleSwitches = 0;
// A deployed web page and the account server share a site, so the browser cookie flow works there. On the local preview
// (localhost talking to the hosted server) the browser never sends that cookie, so the login was lost on every reload.
// There, behave like the phone app: receive the refresh token and keep it in the browser's storage (see storage.ts).
const web = Platform.OS === 'web' && !__DEV__;

// Account routes live under /auth; the Encumbrance Certificate routes under /ec. A query string may follow the route.
function address(path: string) {
  const [route, query = ''] = path.split('?');
  const full = route.startsWith('ec/') ? route : `auth/${route}`;
  const configured = process.env.EXPO_PUBLIC_AUTH_API_URL;
  if (configured) return `${configured.replace(/\/$/, '')}/${full}${query ? `?${query}` : ''}`;
  if (!__DEV__) throw new Error('The account service is not configured for this build.');
  const host = devServerHost();
  if (!host) throw new Error('Set EXPO_PUBLIC_AUTH_API_URL for local development (the account service, for example http://<your-computer>:4000/api/v1).');
  const base = new URL(`http://${host}:4000`);
  base.pathname = `/api/v1/${full}`; base.search = query ? `?${query}` : ''; base.hash = '';
  return base.toString();
}

// The free server can still be waking up on the first call, so one automatic retry avoids a false "cannot reach" error.
// Registration is never retried, to avoid creating the account twice.
async function request<T>(path: string, options: { body?: unknown; token?: string; method?: string } = {}): Promise<T> {
  try { return await attempt<T>(path, options); }
  catch (error) {
    if (error instanceof AuthError || /^register/.test(path) || !(error as Error).message.startsWith('Cannot reach')) throw error;
    return attempt<T>(path, options);
  }
}

async function attempt<T>(path: string, options: { body?: unknown; token?: string; method?: string } = {}): Promise<T> {
  const controller = new AbortController();
  // The free server sleeps when idle and can take about a minute to wake, so sign-in and sign-up wait longer than other calls.
  const slow = /^(register|login|google|refresh|password\/reset)$/.test(path.split('?')[0]);
  const timer = setTimeout(() => controller.abort(), slow ? 60000 : 30000);
  // Resolve the address first so a missing configuration is reported as such, not as a network failure.
  const url = address(path);
  try {
    const response = await fetch(url, {
      method: options.method || (options.body !== undefined ? 'POST' : 'GET'), signal: controller.signal, ...(path === 'logout' ? { keepalive: true } : {}),
      credentials: web ? 'include' : 'omit',
      headers: { 'X-Auth-Client': web ? 'web' : 'native', ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    let data;
    try { data = await response.json(); } catch { throw new AuthError('The account service returned an unexpected response.', response.status); }
    if (!response.ok) throw new AuthError(Array.isArray(data.message) ? data.message.join('. ') : data.message || 'Account request failed.', response.status);
    return data as T;
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new Error('Cannot reach the account service. Check your connection and keep the backend running.');
  } finally { clearTimeout(timer); }
}

// Wakes the sleeping free server in the background as soon as the app opens, so it is already up when the user taps Sign in.
let warmed = 0;
function warmUp() {
  const configured = process.env.EXPO_PUBLIC_AUTH_API_URL;
  if (!configured || Date.now() - warmed < 4 * 60 * 1000) return;
  warmed = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  void fetch(`${configured.replace(/\/$/, '')}/health`, { signal: controller.signal }).catch(() => { warmed = 0; }).finally(() => clearTimeout(timer));
}

async function remember(session: AccountSession, operation: number) {
  if (operation !== epoch) return null;
  if (!web && session.refreshToken) await authStorage.set(session.refreshToken);
  if (operation !== epoch) return null;
  current = session;
  void keepProfile(session.user);
  return session;
}

async function refresh(): Promise<AccountSession | null> {
  if (refreshFlight) return refreshFlight;
  const operation = epoch, switches = roleSwitches;
  refreshFlight = (async () => {
    const refreshToken = web ? undefined : current?.refreshToken || await authStorage.get();
    if (!web && !refreshToken) return null;
    try {
      const session = await request<AccountSession>('refresh', { body: web ? {} : { refreshToken } });
      if (switches !== roleSwitches && current) session.user = { ...session.user, role: current.user.role };
      return await remember(session, operation);
    } catch (error) {
      if (error instanceof AuthError && error.status === 401 && operation === epoch) { current = null; await authStorage.remove(); await forgetProfile(); return null; }
      throw error;
    }
  })().finally(() => { refreshFlight = null; });
  return refreshFlight;
}

async function authenticated<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!current || current.expiresAt <= Date.now() + 5000) await refresh();
  if (!current) throw new AuthError('Sign in to continue.', 401);
  try { return await request<T>(path, { token: current.accessToken, method, body }); }
  catch (error) {
    if (!(error instanceof AuthError) || error.status !== 401) throw error;
    const next = await refresh();
    if (!next) throw new AuthError('Your session expired. Sign in again.', 401);
    return request<T>(path, { token: next.accessToken, method, body });
  }
}

export const authClient = {
  restore: refresh,
  // The account last used on this device, when the server could not be reached. It has no access token yet: calls get one when the connection is back.
  async remembered(): Promise<AccountSession | null> {
    const operation = epoch;
    if (!web && !(await authStorage.get())) return null;
    try {
      const user = JSON.parse(await AsyncStorage.getItem(profileKey) || 'null') as AccountUser | null;
      return operation === epoch && user && typeof user.id === 'string' && ['BUYER', 'SELLER'].includes(user.role) ? { accessToken: '', expiresAt: 0, user } : null;
    } catch { return null; }
  },
  warmUp,
  // A valid access token: access tokens last only 15 minutes, and timers pause while the app is in the background,
  // so the stored one may already have expired. This refreshes it first when needed.
  async freshToken() {
    if (!current || current.expiresAt <= Date.now() + 30000) await refresh();
    return current?.accessToken || null;
  },
  async signIn(create: boolean, values: { name: string; email: string; phone?: string; phoneProof?: string; password: string; role: AccountUser['role'] }) {
    const operation = ++epoch;
    const identifier = values.email.trim(), phone = values.phone?.trim();
    // The login field takes an email or a mobile number.
    const body = create ? { name: values.name, email: identifier, ...(phone ? { phone } : {}), ...(values.phoneProof ? { phoneProof: values.phoneProof } : {}), password: values.password, role: values.role } : { ...(identifier.includes('@') ? { email: identifier } : { phone: identifier }), password: values.password, role: values.role };
    const session = await request<AccountSession>(create ? 'register' : 'login', { body });
    const saved = await remember(session, operation);
    if (!saved) throw new Error('Account request was replaced. Please try again.');
    return saved;
  },
  async google(idToken: string, role: AccountUser['role']) {
    const operation = ++epoch;
    const session = await request<AccountSession>('google', { body: { idToken, role } });
    const saved = await remember(session, operation);
    if (!saved) throw new Error('Account request was replaced. Please try again.');
    return saved;
  },
  // A signed-in call to another account-service route, e.g. 'ec/sro?q=guntur'.
  api<T>(path: string, method = 'GET', body?: unknown) { return authenticated<T>(path, method, body); },
  // Change the signed-in account's password. The account service signs out every other device; this one stays signed in.
  async changePassword(currentPassword: string, newPassword: string) { await authenticated<{ ok: true }>('password', 'POST', { currentPassword, newPassword }); },
  // Forgot password: the proof comes from an SMS OTP for the account's mobile number. Every device is signed out; sign in again afterwards.
  async resetPassword(phoneProof: string, newPassword: string) { await request<{ ok: true }>('password/reset', { body: { phoneProof, newPassword } }); },
  async me() {
    const response = await authenticated<{ user: AccountUser }>('me');
    return current ? { ...current, user: response.user } : null;
  },
  // One account serves both workspaces: this flips it between Buyer and Seller without signing in again.
  async switchRole(role: AccountUser['role']) {
    const response = await authenticated<{ user: AccountUser }>('switch-role', 'POST', { role });
    roleSwitches++;
    if (current) { current = { ...current, user: response.user }; void keepProfile(response.user); }
    return current;
  },
  // Deletes the signed-in account on the server, then forgets it on this device.
  async deleteAccount() {
    await authenticated<{ ok: boolean }>('me', 'DELETE');
    epoch++; current = null;
    void forgetProfile();
    try { await authStorage.remove(); } catch { /* Cleared on the next start. */ }
  },
  async signOut() {
    // Sign out on this device immediately; the server revoke runs in the background so a sleeping or slow server never delays or blocks it.
    const token = current?.accessToken || undefined;
    // The refresh token (on the web, the browser's own cookie) ends the session even when the access token has expired.
    const refreshToken = web ? undefined : current?.refreshToken || await authStorage.get().catch(() => null) || undefined;
    epoch++; current = null;
    void forgetProfile();
    try { await authStorage.remove(); } catch { /* Cleared on the next start. */ }
    if (web || token || refreshToken) void request('logout', { token, body: refreshToken ? { refreshToken } : {} }).catch(() => undefined);
  },
};
