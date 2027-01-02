'use client';
import { useMemo, useState, useSyncExternalStore } from 'react';

// Seller Studio settings kept on this device, per signed-in seller (like the Buyer app's notification choices).
// Each switch controls something Seller Studio really shows today:
//   newEnquiries: the count of new (Pending) buyer enquiries next to Enquiries in the menu.
//   followUps:    the dot on the bell when a buyer follow-up is due.
//   views:        a notice (and pop-up) when a buyer opens one of your published properties.
//   saves:        a notice (and pop-up) when a buyer saves one of your published properties.
export type SellerPrefs = { newEnquiries: boolean; followUps: boolean; views: boolean; saves: boolean };
export const defaultSellerPrefs: SellerPrefs = { newEnquiries: true, followUps: true, views: true, saves: true };
export const sellerLanguages = [
  { value: 'en', label: 'English', native: 'English' },
  { value: 'te', label: 'Telugu', native: 'తెలుగు' },
  { value: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { value: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { value: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { value: 'bn', label: 'Bengali', native: 'বাংলা' },
  { value: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { value: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { value: 'mr', label: 'Marathi', native: 'मराठी' },
  { value: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { value: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ' },
  { value: 'as', label: 'Assamese', native: 'অসমীয়া' },
  { value: 'ur', label: 'Urdu', native: 'اردو' },
  { value: 'sa', label: 'Sanskrit', native: 'संस्कृतम्' },
] as const;

const prefsKey = (userId: string) => `seller-settings-v1:${userId}`;
const languageKey = 'seller-language';
// If the device refuses to store a choice, it still applies until the page is reloaded.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); window.removeEventListener('storage', listener); };
}
function readRaw(key: string) {
  if (memory.has(key)) return memory.get(key)!;
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}
function write(key: string, value: string) {
  memory.set(key, value);
  let saved = true;
  try { localStorage.setItem(key, value); } catch { saved = false; }
  emit();
  return saved;
}

function parse(raw: string): SellerPrefs {
  try {
    const stored = JSON.parse(raw || '{}');
    return {
      newEnquiries: typeof stored.newEnquiries === 'boolean' ? stored.newEnquiries : defaultSellerPrefs.newEnquiries,
      followUps: typeof stored.followUps === 'boolean' ? stored.followUps : defaultSellerPrefs.followUps,
      views: typeof stored.views === 'boolean' ? stored.views : defaultSellerPrefs.views,
      saves: typeof stored.saves === 'boolean' ? stored.saves : defaultSellerPrefs.saves,
    };
  } catch { return defaultSellerPrefs; }
}

export function useSellerPrefs(userId: string) {
  // The server render and first paint use the defaults; the stored choices are read on the device.
  const raw = useSyncExternalStore(subscribe, () => userId ? readRaw(prefsKey(userId)) : '', () => '');
  const prefs = useMemo(() => parse(raw), [raw]);
  const [error, setError] = useState('');
  function set(name: keyof SellerPrefs, on: boolean) {
    if (!userId) return;
    const saved = write(prefsKey(userId), JSON.stringify({ ...prefs, [name]: on }));
    setError(saved ? '' : 'Could not save this setting on your device. It applies until Seller Studio is reloaded.');
  }
  return { prefs, set, error, ready: !!userId };
}

// When the seller last opened their notifications, so the bell and the count show only buyer activity that came after.
const activitySeenKey = (userId: string) => `seller-activity-seen-v1:${userId}`;
export function useActivitySeen(userId: string) {
  const seenAt = useSyncExternalStore(subscribe, () => userId ? readRaw(activitySeenKey(userId)) : '', () => '');
  const markSeen = (newest: string) => { if (userId && newest && newest > seenAt) write(activitySeenKey(userId), newest); };
  return [seenAt, markSeen] as const;
}

function readLanguage() {
  const value = readRaw(languageKey) || 'en';
  return sellerLanguages.some(item => item.value === value) ? value : 'en';
}

// Locale for dates and times, so chat times and dates follow the chosen language.
export function dateLocale() {
  const language = readLanguage();
  const locales: Record<string, string> = { te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', bn: 'bn-IN', ml: 'ml-IN', gu: 'gu-IN', mr: 'mr-IN', pa: 'pa-IN', or: 'or-IN', as: 'as-IN', ur: 'ur-IN', sa: 'sa-IN' };
  return locales[language] || 'en-IN';
}

// Returns the chosen language and a setter that reports whether the choice could be stored on the device.
export function useSellerLanguage() {
  const lang = useSyncExternalStore(subscribe, readLanguage, () => 'en');
  return [lang, (value: string) => write(languageKey, value)] as const;
}

// Theme: light, dark, or follow the phone/computer setting. app/layout.tsx applies the stored choice before the first paint
// using the same key, and app/appearance.tsx keeps <html data-theme> in step afterwards.
export type SellerTheme = 'light' | 'dark' | 'system';
export const sellerThemes: { value: SellerTheme; label: string; caption?: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System default', caption: 'Follows your phone or computer setting' },
];
const themeKey = 'seller-theme';
function readTheme(): SellerTheme {
  const value = readRaw(themeKey);
  return value === 'dark' || value === 'system' ? value : 'light';
}
export function useSellerTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as SellerTheme);
  return [theme, (value: SellerTheme) => write(themeKey, value)] as const;
}

// Distance unit (same two choices as the Buyer app): kilometres or miles.
export type SellerDistance = 'km' | 'mi';
export const sellerDistances: { value: SellerDistance; label: string }[] = [
  { value: 'km', label: 'Kilometres' },
  { value: 'mi', label: 'Miles' },
];
const distanceKey = 'seller-distance';
function readDistance(): SellerDistance {
  return readRaw(distanceKey) === 'mi' ? 'mi' : 'km';
}
export function useSellerDistance() {
  const distance = useSyncExternalStore(subscribe, readDistance, () => 'km' as SellerDistance);
  return [distance, (value: SellerDistance) => write(distanceKey, value)] as const;
}

// Whether the device currently prefers dark colours (for the "System default" theme).
const darkQuery = '(prefers-color-scheme: dark)';
function subscribeScheme(listener: () => void) {
  const media = window.matchMedia(darkQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}
export function useSystemPrefersDark() {
  return useSyncExternalStore(subscribeScheme, () => window.matchMedia(darkQuery).matches, () => false);
}
