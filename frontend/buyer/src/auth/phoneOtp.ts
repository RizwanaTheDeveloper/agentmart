import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { friendly, toIndianE164 } from './phoneOtpShared';

export { toIndianE164 };

// Mobile-number OTP at sign-up, using native Firebase Phone Auth (@react-native-firebase/auth).
// Firebase is built into the APK only when frontend/google-services.json exists (see app.config.js), so Expo Go,
// web and builds without it skip the OTP step instead of crashing. The server decides whether OTP is required.
// Current React Native Firebase (v27 here) registers its app module as NativeRNFBTurboApp; older versions used RNFBAppModule.
const firebaseModuleNames = ['NativeRNFBTurboApp', 'RNFBAppModule'];
function hasNativeFirebase() {
  if (Platform.OS === 'web') return false;
  return firebaseModuleNames.some(name => {
    try { return !!(NativeModules[name] || TurboModuleRegistry.get(name)); } catch { return false; }
  });
}
export const phoneOtpAvailable = hasNativeFirebase();

type FirebaseAuth = typeof import('@react-native-firebase/auth');
type Confirmation = { confirm(code: string): Promise<{ user: { getIdToken(force?: boolean): Promise<string> } } | null> };
let firebase: FirebaseAuth | null = null;
let confirmation: Confirmation | null = null;
// True while a verification is being turned into a proof, so a typed code and Android's automatic check never both finish it.
let settling = false;

function load(): FirebaseAuth {
  if (!phoneOtpAvailable) throw new Error('Mobile verification is not available in this version of the app.');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where the native module exists
  firebase ??= require('@react-native-firebase/auth') as FirebaseAuth;
  return firebase;
}

// The verified Firebase user's ID token proves the number to the iSmart Realty server. iSmart Realty keeps its own session,
// so the Firebase sign-in is ended straight after.
async function proofFrom(user: { getIdToken(force?: boolean): Promise<string> }) {
  const { getAuth, signOut } = load();
  const token = await user.getIdToken(true);
  await signOut(getAuth()).catch(() => undefined);
  confirmation = null;
  return token;
}

// Sends an SMS code. On some Android phones Google verifies the number on its own without a code;
// onAutoVerified then receives the proof directly.
export async function sendPhoneCode(phone: string, onAutoVerified?: (proof: string) => void): Promise<() => void> {
  const { getAuth, signInWithPhoneNumber, onAuthStateChanged } = load();
  const auth = getAuth(), expected = toIndianE164(phone);
  try {
    confirmation = await signInWithPhoneNumber(auth, expected) as unknown as Confirmation;
  } catch (error) {
    confirmation = null;
    throw new Error(friendly(error));
  }
  settling = false;
  return onAuthStateChanged(auth, user => {
    if (user?.phoneNumber !== expected || !confirmation || settling) return;
    settling = true;
    void proofFrom(user).then(proof => onAutoVerified?.(proof)).catch(() => undefined).finally(() => { settling = false; });
  });
}

// Checks the 6-digit code and returns the proof the server verifies before creating the account.
export async function confirmPhoneCode(code: string): Promise<string> {
  if (!confirmation) throw new Error('Request a verification code first.');
  if (settling) throw new Error('Your number is already being verified. Please wait.');
  settling = true;
  try {
    const result = await confirmation.confirm(code.trim());
    if (!result?.user) throw new Error('No user');
    return await proofFrom(result.user);
  } catch (error) {
    throw new Error(friendly(error));
  } finally {
    settling = false;
  }
}

export function resetPhoneCode() { confirmation = null; settling = false; }
