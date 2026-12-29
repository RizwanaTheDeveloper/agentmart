import { env } from '../../../../lib/render-bindings.mjs';
import { authApiFor, cookieHeader, forgetSession, forwardedHeaders, readSession } from '../../../app-session';
import { cloudinaryFrom, deleteCloudinaryFolder, storedVideoPattern, videoKey } from '../../../../../../backend/src/lib/cloudinary';
import { publicRequest } from '../../../public-request';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
type Reply = { message?: unknown; user?: { id?: unknown }; accessToken?: unknown };
const messageOf = (data: Reply, fallback: string) => Array.isArray(data.message) ? data.message.join('. ') : typeof data.message === 'string' ? data.message : fallback;

// Settings -> Delete account. The password is checked by signing in with the seller's email, the iSmart Realty account is
// deleted by the account service, and then the seller's Seller Studio data goes with it:
//  - a workspace the seller owns is deleted completely (listings, enquiries, documents, photos, videos, team and invitations);
//  - for a workspace the seller only belongs to, just their membership is removed.
export async function POST(request: Request) {
  const url = new URL(publicRequest(request).url), host = request.headers.get('host') || url.host;
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== host) return json({ error: 'Origin not allowed.' }, 403);
  const seller = await readSession(request.headers.get('cookie'), env as any, host);
  if (!seller?.userId.startsWith('app_')) return json({ error: 'Sign in again to delete your account.' }, 401);
  const accountId = seller.userId.slice(4);

  let password: unknown;
  try {
    const body = await request.text();
    if (body.length > 8192) return json({ error: 'Request too large.' }, 413);
    password = JSON.parse(body)?.password;
  } catch { return json({ error: 'Invalid request.' }, 400); }
  if (typeof password !== 'string' || !password || password.length > 128) return json({ error: 'Enter your password to confirm.' }, 400);

  const api = authApiFor(env as any, host);
  const db = (env as any)?.DB;
  if (!api || !db) return json({ error: 'Account deletion is not configured on this server.' }, 503);
  const call = (path: string, options: { token?: string; body?: unknown; method?: string } = {}) => fetch(`${api}/auth/${path}`, {
    method: options.method || 'POST', signal: AbortSignal.timeout(60000),
    headers: { 'X-Auth-Client': 'native', ...forwardedHeaders(request, env as any), ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  try {
    const login = await call('login', { body: { email: seller.email, password, role: 'SELLER' } });
    const data = await login.json().catch(() => ({})) as Reply;
    if (login.status === 401) return json({ error: 'Your password is incorrect.' }, 400);
    if (login.status === 429) return json({ error: 'Too many attempts. Wait a minute and try again.' }, 429);
    if (!login.ok) return json({ error: login.status >= 500 ? 'The account service is unavailable. Try again shortly.' : messageOf(data, 'Could not check your password.') }, login.status);
    if (data.user?.id !== accountId || typeof data.accessToken !== 'string') return json({ error: 'Sign in again to delete your account.' }, 401);

    // The account goes first. If the account service refuses (for example it still owns something), nothing else is touched.
    const removed = await call('me', { token: data.accessToken, method: 'DELETE' });
    if (!removed.ok) {
      const result = await removed.json().catch(() => ({})) as Reply;
      return json({ error: removed.status >= 500 ? 'The account service is unavailable. Try again shortly.' : removed.status === 429 ? 'Too many attempts. Wait a minute and try again.' : messageOf(result, 'Could not delete your account.') }, removed.status);
    }

    // Then the Seller Studio data. Failing here must not leave the seller signed in to a deleted account, so errors are reported but the session is still ended.
    forgetSession(seller.userId);
    let cleanup = true;
    try {
      const memberships: { workspace_id: string; role: string }[] = (await db.prepare('SELECT workspace_id, role FROM seller_members WHERE user_id=?').bind(seller.userId).all()).results || [];
      for (const { workspace_id: workspace, role } of memberships) {
        if (role === 'owner') {
          const listings: { payload: string }[] = (await db.prepare("SELECT payload FROM seller_records WHERE workspace_id=? AND kind='property'").bind(workspace).all()).results || [];
          const videos = listings.flatMap(({ payload }) => { const found = storedVideoPattern.exec(String(JSON.parse(payload).video || '')); return found ? [videoKey(found[1], found[2])] : []; });
          await db.batch([
            ...videos.map(key => db.prepare('DELETE FROM seller_file_objects WHERE key=?').bind(key)),
            db.prepare("DELETE FROM seller_file_objects WHERE key LIKE ?").bind(workspace + '/%'),
            db.prepare('DELETE FROM seller_records WHERE workspace_id=?').bind(workspace),
            db.prepare('DELETE FROM seller_invitations WHERE workspace_id=?').bind(workspace),
            db.prepare('DELETE FROM seller_members WHERE workspace_id=?').bind(workspace),
            db.prepare('DELETE FROM seller_workspaces WHERE id=?').bind(workspace),
          ]);
          const cloud = cloudinaryFrom(env as any);
          if (cloud) await deleteCloudinaryFolder(cloud, 'agentmart/' + workspace);
        } else {
          await db.prepare('DELETE FROM seller_members WHERE workspace_id=? AND user_id=?').bind(workspace, seller.userId).run();
        }
      }
    } catch (error) {
      cleanup = false;
      // The account is already gone, so the seller cannot try again: leave a trace for whoever runs the server.
      console.error('Seller account deletion left data behind for ' + seller.userId + ':', error instanceof Error ? error.message : error);
    }
    return json({ ok: true, cleanup }, 200, { 'set-cookie': cookieHeader('', host, url.protocol === 'https:', true) });
  } catch { return json({ error: 'Cannot reach the account service. Please try again.' }, 502); }
}
