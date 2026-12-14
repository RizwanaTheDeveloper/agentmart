'use client';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut, type Auth, type ConfirmationResult } from 'firebase/auth';

// Mobile-number OTP for "Forgot password?", the same way as the buyer website (Firebase JS SDK, invisible reCAPTCHA).
// Needs the Firebase web app's config in NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_APP_ID (set before the build),
// and this site's domain under Firebase console → Authentication → Settings → Authorized domains.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'agent-mart-2b519',
  authDomain: `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'agent-mart-2b519'}.firebaseapp.com`,
};
export const phoneOtpAvailable = !!config.apiKey && !!config.appId;

let auth: Auth | null = null, verifier: RecaptchaVerifier | null = null, confirmation: ConfirmationResult | null = null;

function load() {
  if (!phoneOtpAvailable) throw new Error('Mobile verification is not set up for Seller Studio yet.');
  if (!auth) { auth = getAuth(getApps().length ? getApp() : initializeApp(config)); auth.useDeviceLanguage(); }
  return auth;
}

export function toIndianE164(input: string) {
  const digits = input.replace(/\D/g, '');
  return `+91${digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits}`;
}

function friendly(error: unknown) {
  const code = (error as { code?: string })?.code || '';
  if (code.endsWith('invalid-phone-number')) return 'Enter a valid 10-digit mobile number.';
  if (code.endsWith('too-many-requests')) return 'Too many attempts. Wait a few minutes and try again.';
  if (code.endsWith('invalid-verification-code')) return 'That code is incorrect. Check the SMS and try again.';
  if (code.endsWith('code-expired') || code.endsWith('session-expired')) return 'The code has expired. Request a new one.';
  if (code.endsWith('quota-exceeded')) return 'SMS limit reached for today. Try again later.';
  if (code.endsWith('network-request-failed')) return 'No internet connection. Check your network and try again.';
  if (code.endsWith('captcha-check-failed') || code.endsWith('invalid-app-credential')) return 'The security check was not completed. Try again.';
  if (code.endsWith('unauthorized-domain')) return 'SMS verification is not set up for this website yet.';
  return code ? `Could not verify your mobile number (${code.replace(/^auth\//, '')}). Try again.` : 'Could not verify your mobile number. Try again.';
}

export async function sendPhoneCode(phone: string) {
  const current = load();
  verifier?.clear();
  document.getElementById('seller-recaptcha')?.remove();
  const holder = document.createElement('div');
  holder.id = 'seller-recaptcha';
  document.body.appendChild(holder);
  verifier = new RecaptchaVerifier(current, holder, { size: 'invisible' });
  try { confirmation = await signInWithPhoneNumber(current, toIndianE164(phone), verifier); }
  catch (error) { confirmation = null; verifier?.clear(); verifier = null; throw new Error(friendly(error)); }
}

// Checks the 6-digit code and returns the Firebase ID token the server verifies. Seller Studio keeps its own session, so Firebase is signed out at once.
export async function confirmPhoneCode(code: string) {
  if (!confirmation) throw new Error('Request a verification code first.');
  try {
    const result = await confirmation.confirm(code.trim());
    const token = await result.user.getIdToken(true);
    await signOut(load()).catch(() => undefined);
    confirmation = null;
    return token;
  } catch (error) { throw new Error(friendly(error)); }
}
