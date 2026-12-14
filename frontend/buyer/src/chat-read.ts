import { useCallback, useEffect, useState } from 'react';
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

// One shared copy of the read times, so the Chats list and the sidebar dot always agree.
let shared: ReadMap = {};
let sharedLoaded = false, sharedLoading = false;
const subscribers = new Set<() => void>();
const publish = () => subscribers.forEach(listener => listener());
/** A chat is unread when its latest message is from the seller and newer than the time the buyer last opened it. */
export const isChatUnread = (e: { id: string; messages?: { from: string; at: string }[] }, read: ReadMap) => {
  const last = e.messages?.at(-1);
  return !!last && last.from === 'seller' && (Date.parse(last.at) || 0) > (read[e.id] || 0);
};
/** How many seller messages the buyer has not read yet in this chat. */
export const unreadCount = (e: { id: string; messages?: { from: string; at: string }[] }, read: ReadMap) =>
  (e.messages || []).filter(m => m.from === 'seller' && (Date.parse(m.at) || 0) > (read[e.id] || 0)).length;
export function useChatRead() {
  const [, bump] = useState(0);
  useEffect(() => {
    const listener = () => bump(n => n + 1);
    subscribers.add(listener);
    if (!sharedLoaded && !sharedLoading) {
      sharedLoading = true;
      void chatRead.load().then(map => { shared = { ...map, ...shared }; sharedLoaded = true; sharedLoading = false; publish(); });
    }
    return () => { subscribers.delete(listener); };
  }, []);
  const markRead = useCallback((id: string, at: number) => {
    if (at <= (shared[id] || 0)) return;
    shared = { ...shared, [id]: at };
    publish();
    void chatRead.save(shared);
  }, []);
  return { read: shared, loaded: sharedLoaded, markRead };
}
