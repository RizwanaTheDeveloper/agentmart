import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Remembers, on this device, the time of the last message the buyer has read in each chat.
const key = 'agentmart-chat-read-v1';
export type ReadMap = Record<string, number>;
export const chatRead = {
  async load(): Promise<ReadMap> {
    try {
      const raw = Platform.OS === 'web' ? (typeof window === 'undefined' ? null : window.localStorage.getItem(key)) : await SecureStore.getItemAsync(key);
      const value = raw ? JSON.parse(raw) : {};
      return value && typeof value === 'object' ? value : {};
    } catch { return {}; }
  },
  async save(map: ReadMap) {
    // Keep only the most recent chats so the stored value stays small.
    const trimmed = Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 40));
    const raw = JSON.stringify(trimmed);
    try {
      if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.localStorage.setItem(key, raw); }
      else await SecureStore.setItemAsync(key, raw);
    } catch { /* Unread markers are a convenience; ignore storage errors. */ }
  },
};
