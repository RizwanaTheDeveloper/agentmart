import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export const internalKey = () => process.env.INTERNAL_API_KEY?.trim() || '';

// True when the caller is our own Seller Studio server, which knows the shared INTERNAL_API_KEY.
export function isInternalCall(request: Request): boolean {
  const expected = Buffer.from(internalKey()), given = Buffer.from(request.get('x-internal-key') || '');
  return expected.length >= 32 && expected.length === given.length && timingSafeEqual(expected, given);
}
