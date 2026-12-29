import { getAppPrefs, type Language } from './app-preferences';
import { runtimeTranslation } from './runtime-translate';
import { createLookup } from '../../shared/i18n-lookup';

// Screen text in the buyer's chosen language (Settings → Language).
// The English text is the key: t('Saved') shows the Telugu or Hindi translation, or the English text when none exists yet.
// Placeholders such as {count} are filled from `values`: t('{count} properties', { count: 3 }).
// Only the chosen language is loaded (the thirteen tables are about 1.7 MB together), the first time it is needed, so the app starts faster.
const loaders: Record<Exclude<Language, 'en'>, () => Record<string, string>> = {
  te: () => require('./i18n/te').te, hi: () => require('./i18n/hi').hi, ta: () => require('./i18n/ta').ta, kn: () => require('./i18n/kn').kn,
  bn: () => require('./i18n/bn').bn, ml: () => require('./i18n/ml').ml, gu: () => require('./i18n/gu').gu, mr: () => require('./i18n/mr').mr,
  pa: () => require('./i18n/pa').pa, or: () => require('./i18n/or').or, as: () => require('./i18n/as').as_, ur: () => require('./i18n/ur').ur, sa: () => require('./i18n/sa').sa,
};
const loaded: Partial<Record<Exclude<Language, 'en'>, Record<string, string>>> = {};
const dictionaries = new Proxy({} as Record<Exclude<Language, 'en'>, Record<string, string>>, { get: (_, language: Exclude<Language, 'en'>) => (loaded[language] ??= loaders[language]()) });

// Finds a text in the chosen language: exact, with other numbers, as a sentence with a name in it, and so on (shared/i18n-lookup.ts).
const lookups: Partial<Record<Exclude<Language, 'en'>, ReturnType<typeof createLookup>>> = {};
const lookup = (language: Exclude<Language, 'en'>) => lookups[language] ??= createLookup(dictionaries[language]);

// The translation stored in the app, or undefined. Spaces around the text are kept.
export function storedTranslation(text: string): string | undefined {
  const language = getAppPrefs().language;
  if (language === 'en') return undefined;
  const exact = dictionaries[language][text];
  if (exact !== undefined) return exact;
  const key = text.replace(/[^\S\n]+/g, ' ').trim();
  if (!/[A-Za-z]/.test(key)) return undefined;
  const hit = lookup(language)(key);
  return hit === undefined ? undefined : text.slice(0, text.length - text.trimStart().length) + hit + text.slice(text.trimEnd().length);
}

// Stored, or already translated by the server; otherwise it is asked for and English shows until it arrives.
// Parts joined by " · " are handled one by one, so one unknown part does not leave the whole line in English.
function shown(text: string): string {
  const stored = storedTranslation(text);
  if (stored !== undefined) return stored;
  const parts = text.split(/(\s*\n\s*|\s+[·|]\s+)/);
  if (parts.length > 1) return parts.map((part, index) => index % 2 ? part : shown(part)).join('');
  return runtimeTranslation(text) ?? text;
}

export function t(text: string, values?: Record<string, string | number>) {
  let result = getAppPrefs().language === 'en' ? text : shown(text);
  // A word used as a value ("Discover", "Added") is translated too when the app has it; names and numbers stay as they are.
  if (values) result = result.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? typeof values[name] === 'string' ? storedTranslation(values[name]) ?? values[name] : String(values[name]) : match));
  return result;
}

// Locale for dates and times, so chat times and dates follow the chosen language.
export function dateLocale() {
  const language = getAppPrefs().language;
  const locales: Record<Language, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', bn: 'bn-IN', ml: 'ml-IN', gu: 'gu-IN', mr: 'mr-IN', pa: 'pa-IN', or: 'or-IN', as: 'as-IN', ur: 'ur-IN', sa: 'sa-IN' };
  return locales[language];
}
