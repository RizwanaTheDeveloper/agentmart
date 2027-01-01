import { sellerAddress } from './config';

export class SellerApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// A seller route under /api/ on the seller server, sent with the account token (Authorization: Bearer).
// The native app does not use cookies, so every request carries the token.
export async function sellerApi<T>(path: string, options: { token: string; method?: string; body?: unknown }): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL || sellerAddress().url;
  if (!base) throw new SellerApiError('Seller Studio is not configured for this build.', 0);
  const url = `${base.replace(/\/+$/, '')}/api/${path}`;
  const hasBody = options.body !== undefined;
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || (hasBody ? 'POST' : 'GET'),
      headers: { Authorization: `Bearer ${options.token}`, ...(hasBody ? { 'Content-Type': 'application/json' } : {}) },
      ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new SellerApiError('Cannot reach Seller Studio. Check your connection and try again.', 0);
  }
  let data: Record<string, unknown>;
  try { data = await response.json(); }
  catch { throw new SellerApiError('Seller Studio returned an unexpected response.', response.status); }
  if (!response.ok) throw new SellerApiError(typeof data.error === 'string' ? data.error : 'The request failed.', response.status);
  return data as T;
}
