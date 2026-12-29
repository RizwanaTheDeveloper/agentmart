import { env } from '../../../../lib/render-bindings.mjs';
import { authApiFor, cookieHeader, forgetSession, forwardedHeaders, readSession, sessionIdOf, signSession } from '../../../app-session';
import { publicRequest } from '../../../public-request';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
type Reply = { message?: unknown; user?: { id?: unknown }; accessToken?: unknown };
const messageOf = (data: Reply, fallback: string) => Array.isArray(data.message) ? data.message.join('. ') : typeof data.message === 'string' ? data.message : fallback;

// Settings → Change password. The signed-in seller's iSmart Realty account password is changed by the account service,
// which also signs out the account's other devices.
// Inside the iSmart Realty app, the app's own access token is used, so the app stays signed in.
// In a plain browser, the current password is checked by signing in with the seller's email; that new sign-in
// is used for the change and then becomes this browser's session, because the change ends every other one.
export async function POST(request: Request) {
  const url = new URL(publicRequest(request).url), host = request.headers.get('host') || url.host;
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== host) return json({ error: 'Origin not allowed.' }, 403);
  const seller = await readSession(request.headers.get('cookie'), env, host);
  if (!seller?.userId.startsWith('app_')) return json({ error: 'Sign in again to change your password.' }, 401);
  const accountId = seller.userId.slice(4);

  let input: { currentPassword?: unknown; newPassword?: unknown; token?: unknown };
  try {
    const body = await request.text();
    if (body.length > 8192) return json({ error: 'Request too large.' }, 413);
    input = JSON.parse(body);
  } catch { return json({ error: 'Invalid request.' }, 400); }
  const current = input?.currentPassword, next = input?.newPassword;
  if (typeof current !== 'string' || !current || current.length > 128) return json({ error: 'Enter your current password.' }, 400);
  if (typeof next !== 'string' || next.length < 10 || next.length > 128) return json({ error: 'Use a new password of 10 to 128 characters.' }, 400);
  if (next === current) return json({ error: 'Choose a new password that is different from your current one.' }, 400);

  const api = authApiFor(env, host);
  if (!api) return json({ error: 'Password changes are not configured on this server.' }, 503);
  const call = (path: string, options: { token?: string; body?: unknown; method?: string } = {}) => fetch(`${api}/auth/${path}`, {
    method: options.method || 'POST', signal: AbortSignal.timeout(60000),
    headers: { 'X-Auth-Client': 'native', ...forwardedHeaders(request, env), ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  try {
    // The app's token counts only if it belongs to the seller signed in to Seller Studio.
    let token = '', temporary = false;
    if (typeof input.token === 'string' && input.token.length < 4096) {
      const me = await call('me', { token: input.token, method: 'GET' });
      if (me.ok && ((await me.json()) as Reply).user?.id === accountId) token = input.token;
    }
    if (!token) {
      const login = await call('login', { body: { email: seller.email, password: current, role: 'SELLER' } });
      const data = await login.json() as Reply;
      if (login.status === 401) return json({ error: 'Your current password is incorrect.' }, 400);
      if (!login.ok) return json({ error: login.status >= 500 ? 'The account service is unavailable. Try again shortly.' : messageOf(data, 'Could not check your current password.') }, login.status);
      if (data.user?.id !== accountId || typeof data.accessToken !== 'string') return json({ error: 'Sign in again to change your password.' }, 401);
      token = data.accessToken; temporary = true;
    }
    const change = await call('password', { token, body: { currentPassword: current, newPassword: next } });
    const result = await change.json().catch(() => ({})) as Reply;
    if (!change.ok && temporary) void call('logout', { token }).catch(() => undefined);
    if (!change.ok) return json({ error: change.status >= 500 ? 'The account service is unavailable. Try again shortly.' : change.status === 429 ? 'Too many attempts. Wait a minute and try again.' : messageOf(result, 'Could not change your password.') }, change.status);
    forgetSession(seller.userId);
    const cookie = await signSession({ ...seller, sessionId: sessionIdOf(token) }, env, host);
    return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader(cookie, host, url.protocol === 'https:') });
  } catch { return json({ error: 'Cannot reach the account service. Please try again.' }, 502); }
}
