import Constants from 'expo-constants';
import { Platform } from 'react-native';

// The seller API is the backend API (EXPO_PUBLIC_API_URL, the same server as the buyer API). The account service (Nest) is separate.
// Never fall back to the old private site that requires ChatGPT sign-in.
export const hostedSellerUrl = process.env.EXPO_PUBLIC_SELLER_URL?.trim() || '';

// Local development only: the computer's address as Expo sees it, so a phone on the same Wi-Fi can reach local services. Empty when unknown.
export function devServerHost() {
  if (!__DEV__) return '';
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname;
  const hostUri = Constants.expoConfig?.hostUri;
  return hostUri ? new URL(hostUri.includes('://') ? hostUri : `http://${hostUri}`).hostname : '';
}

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
  // Local development: the Next.js seller app runs on this computer on port 5173 under /seller (its basePath; see frontend/seller/next.config.ts).
  const host = devServerHost();
  if (host) return { url: `http://${host}:${process.env.EXPO_PUBLIC_SELLER_PORT || '5173'}/seller`, local: true };
  return { url: hostedSellerUrl, local: false };
}

// Seller Studio's assistant asks the app to open another seller's listing on the buyer property page with
// "agentmart:open-property:<id>". Returns the listing ID, or undefined for any other or malformed message.
export function openPropertyId(message: string) {
  return /^agentmart:open-property:([A-Za-z0-9_-]{1,100})$/.exec(message)?.[1];
}
