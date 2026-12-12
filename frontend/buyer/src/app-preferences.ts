import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';
import { applyPalette } from './theme';

// App-wide display preferences, saved on this device. Changing one redraws the app (see app/_layout.tsx).
export type Language = 'en' | 'te' | 'hi';
export type ThemeChoice = 'light' | 'dark' | 'system';
export type DistanceUnit = 'km' | 'mi';
export type AppPrefs = { language: Language; theme: ThemeChoice; distance: DistanceUnit };

export const languages: { value: Language; label: string; native: string }[] = [{ value: 'en', label: 'English', native: 'English' }, { value: 'te', label: 'Telugu', native: 'తెలుగు' }, { value: 'hi', label: 'Hindi', native: 'हिन्दी' }];
const defaults: AppPrefs = { language: 'en', theme: 'light', distance: 'km' };
const allowed: { [K in keyof AppPrefs]: AppPrefs[K][] } = { language: ['en', 'te', 'hi'], theme: ['light', 'dark', 'system'], distance: ['km', 'mi'] };
const storageKey = 'agentmart-app-preferences-v1';

let current: AppPrefs = defaults, version = 0, loaded = false, returnTo = '';
const listeners = new Set<() => void>();
const publish = () => { version++; listeners.forEach(listener => listener()); };

// The native app must follow the phone's own setting (not stay pinned to light) so that "System default" can read it, and so can
// Seller Studio's web view, which reports the phone's scheme to its own "System default". The app's Light / Dark choice is applied by the palette.
function followPhone() { try { Appearance.setColorScheme('unspecified'); } catch { /* Not supported on this platform. */ } }
function applyTheme() {
  followPhone();
  applyPalette(current.theme === 'system' ? (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light') : current.theme);
  // The phone can take a moment to report its scheme after being released: look again shortly.
  if (current.theme === 'system') setTimeout(() => { if (current.theme === 'system') { applyPalette(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'); publish(); } }, 150);
}

export const getAppPrefs = () => current;

// Read once at start-up, before the first screen is drawn.
export async function loadAppPrefs() {
  if (loaded) return;
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(storageKey)) || '{}');
    const next = { ...defaults };
    for (const name of Object.keys(allowed) as (keyof AppPrefs)[]) if ((allowed[name] as string[]).includes(saved?.[name])) (next as Record<string, string>)[name] = saved[name];
    current = next;
  } catch { current = defaults; /* Storage unavailable: use the defaults. */ }
  loaded = true;
  applyTheme();
}

// Follow the phone's light/dark setting while "System default" is chosen.
Appearance.addChangeListener(() => { if (current.theme === 'system') { applyTheme(); publish(); } });

// Saves a preference and redraws the app. `from` is the screen to come back to after the redraw.
export async function setAppPref<K extends keyof AppPrefs>(name: K, value: AppPrefs[K], from = '') {
  if (current[name] === value) return;
  const previous = current;
  current = { ...current, [name]: value };
  try { await AsyncStorage.setItem(storageKey, JSON.stringify(current)); }
  catch (cause) { current = previous; throw cause; }
  applyTheme(); returnTo = from; publish();
}

// The screen to reopen after a redraw, read once.
export function takeReturnRoute() { const route = returnTo; returnTo = ''; return route; }

export function useAppPrefs() {
  const [, bump] = useState(0);
  useEffect(() => { const listener = () => bump(value => value + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  return { prefs: current, version };
}
