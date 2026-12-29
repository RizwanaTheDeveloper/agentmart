import { env } from '../../../../lib/render-bindings.mjs';
import { authApiFor, cookieHeader, forwardedHeaders, sessionIdOf, signSession } from '../../../app-session';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export async function POST(request: Request) {
  const url = new URL(request.url), host = request.headers.get('host') || url.host;
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== host) return json({ error: 'Origin not allowed.' }, 403);
  let input: { email?: unknown; password?: unknown };
  try {
    const body = await request.text();
    if (body.length > 4096) return json({ error: 'Request too large.' }, 413);
    input = JSON.parse(body);
  } catch { return json({ error: 'Invalid sign-in request.' }, 400); }
  if (!input || typeof input.email !== 'string' || typeof input.password !== 'string' || input.email.length > 254 || !input.password || input.password.length > 128) return json({ error: 'Enter your email and password.' }, 400);
  const api = authApiFor(env, host);
  if (!api) return json({ error: 'Seller sign-in is not configured.' }, 503);
  try {
    const response = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Client': 'native', ...forwardedHeaders(request, env) },
      body: JSON.stringify({ email: input.email.trim(), password: input.password, role: 'SELLER' }), signal: AbortSignal.timeout(60000) });
    const data = await response.json() as { message?: unknown; accessToken?: unknown; user?: { id?: unknown; email?: unknown; name?: unknown; role?: unknown } };
    if (!response.ok) return json({ error: response.status >= 500 ? 'The account service is unavailable. Try again shortly.' : typeof data.message === 'string' ? data.message : 'Could not sign in.' }, response.status);
    const user = data.user;
    if (user?.role !== 'SELLER' || typeof user.id !== 'string' || typeof user.email !== 'string') return json({ error: 'Use a seller account to sign in.' }, 403);
    const name = typeof user.name === 'string' ? user.name : null;
    const cookie = await signSession({ userId: 'app_' + user.id, email: user.email, displayName: name || user.email, fullName: name, sessionId: typeof data.accessToken === 'string' ? sessionIdOf(data.accessToken) : undefined }, env, host);
    return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader(cookie, host, process.env.NODE_ENV === 'production' || url.protocol === 'https:') });
  } catch { return json({ error: 'Cannot reach the account service. Please try again.' }, 502); }
}
