// What the seller typed, kept while the app is open: a native screen is removed while a menu or Airaa is shown.
import { useState } from 'react';

const kept = new Map<string, unknown>();
export function forget(prefix: string) { for (const key of kept.keys()) if (key.startsWith(prefix)) kept.delete(key); }
export function useKept<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => kept.has(key) ? kept.get(key) as T : initial);
  return [value, (next: T) => { kept.set(key, next); setValue(next); }] as const;
}

// How far a screen was scrolled, so it returns to the same place.
export function scrollMemory(key: string) {
  return { get: () => (kept.get(key + ':scroll') as number) || 0, set: (y: number) => { kept.set(key + ':scroll', y); } };
}

// Anything else a screen wants to find again, such as where the map was.
export function memory<T>(key: string) {
  return { get: () => kept.get(key) as T | undefined, set: (value: T) => { kept.set(key, value); } };
}
