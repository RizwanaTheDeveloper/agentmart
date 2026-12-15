import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut, type Auth, type ConfirmationResult, type User } from 'firebase/auth';
import { friendly, toIndianE164 } from './phoneOtpShared';

export { toIndianE164 };

// Mobile-number OTP on the website, using the Firebase JS SDK with an invisible reCAPTCHA.
// Same API as phoneOtp.ts (installed app). The proof is the same kind of Firebase phone ID token, so the server checks it the same way.
// Needs the Firebase web app's config (Firebase console → Project settings → Your apps → Web app) in
// EXPO_PUBLIC_FIREBASE_API_KEY and EXPO_PUBLIC_FIREBASE_APP_ID, and the website's domain listed under
// Authentication → Settings → Authorized domains. Without the config the website keeps showing "use the installed app".
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'agent-mart-2b519',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || `${process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'agent-mart-2b519'}.firebaseapp.com`,
};
export const phoneOtpAvailable = typeof window !== 'undefined' && !!config.apiKey && !!config.appId;

let auth: Auth | null = null;
let verifier: RecaptchaVerifier | null = null;
let confirmation: ConfirmationResult | null = null;
let settling = false;

function load(): Auth {
  if (!phoneOtpAvailable) throw new Error('Mobile verification is not available on this website yet. Use the installed iSmart Realty app.');
  if (!auth) {
    const app = getApps().length ? getApp() : initializeApp(config);
    auth = getAuth(app);
    auth.useDeviceLanguage();
  }
  return auth;
}

// The invisible reCAPTCHA needs an element on the page. A fresh one is used for every code, as Firebase recommends after a failure.
function freshVerifier(current: Auth): RecaptchaVerifier {
  verifier?.clear();
  document.getElementById('agentmart-recaptcha')?.remove();
  const holder = document.createElement('div');
  holder.id = 'agentmart-recaptcha';
  document.body.appendChild(holder);
  verifier = new RecaptchaVerifier(current, holder, { size: 'invisible' });
  return verifier;
}

// iSmart Realty keeps its own session, so the Firebase sign-in is ended straight after the proof is taken.
async function proofFrom(user: User) {
  const token = await user.getIdToken(true);
  await signOut(load()).catch(() => undefined);
  confirmation = null;
  return token;
}

// Sends an SMS code. Websites never verify a number automatically, so onAutoVerified is not called here.
export async function sendPhoneCode(phone: string, _onAutoVerified?: (proof: string) => void): Promise<() => void> {
  const current = load();
  try {
    confirmation = await signInWithPhoneNumber(current, toIndianE164(phone), freshVerifier(current));
  } catch (error) {
    confirmation = null;
    verifier?.clear(); verifier = null;
    throw new Error(friendly(error));
  }
  settling = false;
  return () => undefined;
}

// Checks the 6-digit code and returns the proof the server verifies.
export async function confirmPhoneCode(code: string): Promise<string> {
  if (!confirmation) throw new Error('Request a verification code first.');
  if (settling) throw new Error('Your number is already being verified. Please wait.');
  settling = true;
  try {
    const result = await confirmation.confirm(code.trim());
    return await proofFrom(result.user);
  } catch (error) {
    throw new Error(friendly(error));
  } finally {
    settling = false;
  }
}

export function resetPhoneCode() { confirmation = null; settling = false; }
