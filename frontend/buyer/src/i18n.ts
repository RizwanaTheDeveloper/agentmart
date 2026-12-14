import { getAppPrefs } from './app-preferences';
import { hi } from './i18n/hi';
import { te } from './i18n/te';

// Screen text in the buyer's chosen language (Settings → Language).
// The English text is the key: t('Saved') shows the Telugu or Hindi translation, or the English text when none exists yet.
// Placeholders such as {count} are filled from `values`: t('{count} properties', { count: 3 }).
const dictionaries: Record<'te' | 'hi', Record<string, string>> = { te, hi };

export function t(text: string, values?: Record<string, string | number>) {
  const language = getAppPrefs().language;
  let result = language === 'en' ? text : dictionaries[language][text] ?? text;
  if (values) result = result.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
  return result;
}

// Locale for dates and times, so chat times and dates follow the chosen language.
export function dateLocale() {
  const language = getAppPrefs().language;
  return language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
}
