import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const key = 'agentmart-nest-refresh-v1';
// Phones keep the refresh token in the secure store. SecureStore does not exist in a browser, so the local web preview
// (see client.ts) keeps it in the browser's local storage instead. Storage can be blocked, so every call is guarded.
const browser = {
  get: async () => { try { return localStorage.getItem(key); } catch { return null; } },
  set: async (token: string) => { try { localStorage.setItem(key, token); } catch { /* The login just will not survive a reload. */ } },
  remove: async () => { try { localStorage.removeItem(key); } catch { /* Nothing to clear. */ } },
};
export const authStorage = Platform.OS === 'web' ? browser : {
  get: () => SecureStore.getItemAsync(key),
  set: (token: string) => SecureStore.setItemAsync(key, token),
  remove: () => SecureStore.deleteItemAsync(key),
};
