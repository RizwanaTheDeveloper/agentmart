import Constants from 'expo-constants';
import { Platform } from 'react-native';

// The seller API is the same server as the buyer API; the account service (Nest) is separate.
// Never fall back to the old private site that requires ChatGPT sign-in.
export const hostedSellerUrl = process.env.EXPO_PUBLIC_SELLER_URL?.trim() || '';

export function sellerPreviewAddress(demo: boolean) {
  const address = sellerAddress();
  if (demo && address.url) { const url = new URL(address.url); url.searchParams.set('demo', '1'); return { ...address, url: url.toString() }; }
  return address;
}

export function sellerAddress() {
  const configured = process.env.EXPO_PUBLIC_SELLER_URL;
  if (configured) {
    const parsed = new URL(configured);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw Error('EXPO_PUBLIC_SELLER_URL must use HTTP or HTTPS.');
    return { url: parsed.toString(), local: false };
  }
  if (__DEV__) {
    const hostUri = Constants.expoConfig?.hostUri;
    const host = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hostname : hostUri ? new URL(hostUri.includes('://') ? hostUri : `http://${hostUri}`).hostname : '';
    if (host) return { url: `http://${host}:${process.env.EXPO_PUBLIC_SELLER_PORT || '5173'}`, local: true };
  }
  return { url: hostedSellerUrl, local: false };
}

// Seller Studio's assistant asks the app to open another seller's listing on the buyer property page with
// "agentmart:open-property:<id>". Returns the listing ID, or undefined for any other or malformed message.
export function openPropertyId(message: string) {
  return /^agentmart:open-property:([A-Za-z0-9_-]{1,100})$/.exec(message)?.[1];
}
