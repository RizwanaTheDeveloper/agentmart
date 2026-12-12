import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createPublicKey, createVerify } from 'node:crypto';

// Firebase Auth ID tokens are RS256 JWTs signed with keys published here. Checking them needs only the project ID, not a service-account key.
const certsUrl = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache: { certs: Record<string, string>; expires: number } | null = null;

export type VerifiedPhone = { uid: string; phone: string };

async function signingCerts(refresh = false): Promise<Record<string, string>> {
  if (!refresh && certCache && certCache.expires > Date.now()) return certCache.certs;
  let response: Response;
  try { response = await fetch(certsUrl, { signal: AbortSignal.timeout(8000) }); }
  catch { throw new ServiceUnavailableException('Phone verification is temporarily unavailable. Try again shortly.'); }
  if (!response.ok) throw new ServiceUnavailableException('Phone verification is temporarily unavailable. Try again shortly.');
  const maxAge = /max-age=(\d+)/.exec(response.headers.get('cache-control') || '');
  const certs = await response.json() as Record<string, string>;
  certCache = { certs, expires: Date.now() + Number(maxAge?.[1] ?? 3600) * 1000 };
  return certs;
}

// Mobile numbers are stored as national digits. India's +91 prefix is dropped, so "+91 98765 43210" and "9876543210" match.
export function nationalNumber(digits: string): string {
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

const invalid = () => new UnauthorizedException('Verify your mobile number again.');

// Checks a Firebase phone sign-in ID token: RS256 signature, issuer, audience, expiry and the phone_number claim.
// `certs` can be passed in tests; in production the published Google certificates are fetched and cached.
export async function verifyPhoneProof(idToken: string, projectId: string, certs?: Record<string, string>): Promise<VerifiedPhone> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw invalid();
  const [headerPart, payloadPart, signaturePart] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  } catch { throw invalid(); }
  if (header.alg !== 'RS256' || !header.kid) throw invalid();

  let pem = (certs ?? await signingCerts())[header.kid];
  if (!pem && !certs) pem = (await signingCerts(true))[header.kid];
  if (!pem) throw invalid();
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerPart}.${payloadPart}`);
  if (!verifier.verify(createPublicKey(pem), Buffer.from(signaturePart, 'base64url'))) throw invalid();

  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== `https://securetoken.google.com/${projectId}` || payload.aud !== projectId) throw invalid();
  if (typeof payload.exp !== 'number' || payload.exp < now) throw new UnauthorizedException('This code has expired. Request a new one.');
  if (typeof payload.iat !== 'number' || payload.iat > now + 300) throw invalid();
  if (typeof payload.auth_time !== 'number' || payload.auth_time > now + 300) throw invalid();
  if (typeof payload.sub !== 'string' || !payload.sub) throw invalid();
  const firebase = payload.firebase as { sign_in_provider?: unknown } | undefined;
  if (firebase?.sign_in_provider !== 'phone') throw invalid();
  const digits = typeof payload.phone_number === 'string' ? payload.phone_number.replace(/\D/g, '') : '';
  const phone = nationalNumber(digits);
  if (!/^[0-9]{10,15}$/.test(phone)) throw invalid();
  return { uid: payload.sub, phone };
}
