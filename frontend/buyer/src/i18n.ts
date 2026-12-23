import { getAppPrefs, type Language } from './app-preferences';
import { runtimeTranslation } from './runtime-translate';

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

export function t(text: string, values?: Record<string, string | number>) {
  const language = getAppPrefs().language;
  let result = language === 'en' ? text : dictionaries[language][text] ?? runtimeTranslation(text) ?? text;
  if (values) result = result.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
  return result;
}

// Locale for dates and times, so chat times and dates follow the chosen language.
export function dateLocale() {
  const language = getAppPrefs().language;
  const locales: Record<Language, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', kn: 'kn-IN', bn: 'bn-IN', ml: 'ml-IN', gu: 'gu-IN', mr: 'mr-IN', pa: 'pa-IN', or: 'or-IN', as: 'as-IN', ur: 'ur-IN', sa: 'sa-IN' };
  return locales[language];
}
