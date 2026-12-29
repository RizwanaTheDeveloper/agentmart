// Lets the native seller app call the seller API with the account token it already holds (Authorization: Bearer).
// The token is checked with the account service, so only a live seller account is accepted. Browsers do not send an
// Authorization header on their own, so the cookie sign-in and its origin checks are unchanged.
export type AppUser = { userId: string; email: string; displayName: string; fullName: string | null };

const TOKEN = /^Bearer ([\w.~+/=-]{1,4096})$/;

export function bearerToken(authorization: string | null): string | null {
  const match = TOKEN.exec(authorization ?? '');
  return match ? match[1] : null;
}

export async function userFromBearer(authorization: string | null, api: string, fetcher: typeof fetch = fetch): Promise<AppUser | null> {
  const token = bearerToken(authorization);
  if (!token || !api) return null;
  let response: Response;
  try {
    response = await fetcher(`${api}/auth/me`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  } catch { return null; }
  if (!response.ok) return null;
  let data: { user?: { id?: unknown; email?: unknown; name?: unknown; role?: unknown } } | null;
  try { data = await response.json(); } catch { return null; }
  const user = data?.user;
  if (user?.role !== 'SELLER' || typeof user.id !== 'string' || !user.id || typeof user.email !== 'string' || !user.email) return null;
  const name = typeof user.name === 'string' && user.name.trim() ? user.name.trim() : null;
  return { userId: 'app_' + user.id, email: user.email, displayName: name || user.email, fullName: name };
}
