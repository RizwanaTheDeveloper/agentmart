import { env } from '../../../../lib/render-bindings.mjs';
import { authApiFor, forwardedHeaders } from '../../../app-session';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// "Forgot password?": passes the SMS proof and the new password to the AgentMart account service, which signs out every other session.
export async function POST(request: Request) {
  const url = new URL(request.url), host = request.headers.get('host') || url.host;
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== host) return json({ error: 'Origin not allowed.' }, 403);
  let input: { phoneProof?: unknown; newPassword?: unknown };
  try {
    const body = await request.text();
    if (body.length > 8192) return json({ error: 'Request too large.' }, 413);
    input = JSON.parse(body);
  } catch { return json({ error: 'Invalid request.' }, 400); }
  if (typeof input?.phoneProof !== 'string' || !input.phoneProof || typeof input.newPassword !== 'string') return json({ error: 'Verify your mobile number and enter a new password.' }, 400);
  if (input.newPassword.length < 10 || input.newPassword.length > 128) return json({ error: 'Use a password of 10 to 128 characters.' }, 400);
  const api = authApiFor(env, host);
  if (!api) return json({ error: 'Seller sign-in is not configured.' }, 503);
  try {
    const response = await fetch(`${api}/auth/password/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Client': 'native', ...forwardedHeaders(request, env) },
      body: JSON.stringify({ phoneProof: input.phoneProof, newPassword: input.newPassword }), signal: AbortSignal.timeout(60000) });
    const data = await response.json().catch(() => ({})) as { message?: unknown };
    if (!response.ok) {
      const message = Array.isArray(data.message) ? data.message.join(' ') : typeof data.message === 'string' ? data.message : '';
      return json({ error: response.status >= 500 ? 'The account service is unavailable. Try again shortly.' : message || 'Could not reset the password.' }, response.status);
    }
    return json({ ok: true });
  } catch { return json({ error: 'Cannot reach the account service. Please try again.' }, 502); }
}
