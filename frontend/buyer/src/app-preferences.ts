import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';
import { applyPalette } from './theme';
import { currencies, getRates } from './currency';

// App-wide display preferences, saved on this device. Changing one redraws the app (see app/_layout.tsx).
export type Language = 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'bn' | 'ml' | 'gu' | 'mr' | 'pa' | 'or' | 'as' | 'ur' | 'sa';
export type ThemeChoice = 'light' | 'dark' | 'system';
export type DistanceUnit = 'km' | 'mi';
export type AppPrefs = { language: Language; theme: ThemeChoice; distance: DistanceUnit; currency: string };

export const languages: { value: Language; label: string; native: string }[] = [{ value: 'en', label: 'English', native: 'English' }, { value: 'te', label: 'Telugu', native: 'తెలుగు' }, { value: 'hi', label: 'Hindi', native: 'हिन्दी' }, { value: 'ta', label: 'Tamil', native: 'தமிழ்' }, { value: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' }, { value: 'bn', label: 'Bengali', native: 'বাংলা' }, { value: 'ml', label: 'Malayalam', native: 'മലയാളം' }, { value: 'gu', label: 'Gujarati', native: 'ગુજરાતી' }, { value: 'mr', label: 'Marathi', native: 'मराठी' }, { value: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' }, { value: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ' }, { value: 'as', label: 'Assamese', native: 'অসমীয়া' }, { value: 'ur', label: 'Urdu', native: 'اردو' }, { value: 'sa', label: 'Sanskrit', native: 'संस्कृतम्' }];
const defaults: AppPrefs = { language: 'en', theme: 'light', distance: 'km', currency: 'INR' };
const allowed: { [K in keyof AppPrefs]: AppPrefs[K][] } = { language: ['en', 'te', 'hi', 'ta', 'kn', 'bn', 'ml', 'gu', 'mr', 'pa', 'or', 'as', 'ur', 'sa'], theme: ['light', 'dark', 'system'], distance: ['km', 'mi'], currency: currencies.map(item => item.code) };
const storageKey = 'agentmart-app-preferences-v1';

let current: AppPrefs = defaults, version = 0, redraw = 0, loaded = false, returnTo = '';
const listeners = new Set<() => void>();
const notify = () => { version++; listeners.forEach(listener => listener()); };
// Rebuilds every screen (theme, currency, distance). A language change only calls notify(): see LanguageScope.tsx.
const publish = () => { redraw++; notify(); };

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
const withinSeconds = (work: Promise<unknown>) => Promise.race([work.catch(() => undefined), new Promise(resolve => setTimeout(resolve, 4000))]);

// Read once at start-up, before the first screen is drawn.
export async function loadAppPrefs() {
  if (loaded) return;
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(storageKey)) || '{}');
    const next = { ...defaults };
    for (const name of Object.keys(allowed) as (keyof AppPrefs)[]) if ((allowed[name] as string[]).includes(saved?.[name])) (next as Record<string, string>)[name] = saved[name];
    current = next;
  } catch { current = defaults; /* Storage unavailable: use the defaults. */ }
  // A non-rupee currency needs its rates before the first screen is drawn (saved rates answer at once; the wait is short if the network is slow).
  if (current.currency !== 'INR') await withinSeconds(getRates());
  loaded = true;
  applyTheme();
}

// Follow the phone's light/dark setting while "System default" is chosen.
Appearance.addChangeListener(() => { if (current.theme === 'system') { applyTheme(); publish(); } });

// Saves a preference and redraws the app. `from` is the screen to come back to after the redraw.
export async function setAppPref<K extends keyof AppPrefs>(name: K, value: AppPrefs[K], from = '') {
  if (current[name] === value) return;
  // The language shows at once, in place; it is saved afterwards. If saving fails it still applies until the app is closed.
  if (name === 'language') {
    current = { ...current, [name]: value };
    notify();
    await AsyncStorage.setItem(storageKey, JSON.stringify(current));
    return;
  }
  const previous = current;
  current = { ...current, [name]: value };
  try { await AsyncStorage.setItem(storageKey, JSON.stringify(current)); if (name === 'currency' && value !== 'INR') await withinSeconds(getRates()); }
  catch (cause) { current = previous; throw cause; }
  applyTheme(); returnTo = from; publish();
}

// The screen to reopen after a redraw, read once.
export function takeReturnRoute() { const route = returnTo; returnTo = ''; return route; }

export function useAppPrefs() {
  const [, bump] = useState(0);
  useEffect(() => { const listener = () => bump(value => value + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  return { prefs: current, version, redraw };
}
