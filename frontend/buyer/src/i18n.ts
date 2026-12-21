import { getAppPrefs, type Language } from './app-preferences';
import { runtimeTranslation } from './runtime-translate';
import { hi } from './i18n/hi';
import { te } from './i18n/te';
import { ta } from './i18n/ta';
import { kn } from './i18n/kn';
import { bn } from './i18n/bn';
import { ml } from './i18n/ml';
import { gu } from './i18n/gu';
import { mr } from './i18n/mr';
import { pa } from './i18n/pa';
import { or } from './i18n/or';
import { as_ } from './i18n/as';
import { ur } from './i18n/ur';
import { sa } from './i18n/sa';

// Screen text in the buyer's chosen language (Settings → Language).
// The English text is the key: t('Saved') shows the Telugu or Hindi translation, or the English text when none exists yet.
// Placeholders such as {count} are filled from `values`: t('{count} properties', { count: 3 }).
const dictionaries: Record<Exclude<Language, 'en'>, Record<string, string>> = { te, hi, ta, kn, bn, ml, gu, mr, pa, or, as: as_, ur, sa };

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
