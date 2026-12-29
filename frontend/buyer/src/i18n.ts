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

// Sentences built with a name or number, such as '{count} coins were spent on this.', are matched by their pattern.
type Pattern = { match: RegExp; names: string[]; value: string };
const patterns: Partial<Record<Exclude<Language, 'en'>, Pattern[]>> = {};
const matched: Partial<Record<Exclude<Language, 'en'>, Map<string, string | undefined>>> = {};
function patternsFor(language: Exclude<Language, 'en'>) {
  return patterns[language] ??= Object.entries(dictionaries[language])
    // A pattern needs a few fixed words, so it cannot match a chat message or a property title by accident.
    .filter(([key]) => /\{\w+\}/.test(key) && (key.replace(/\{\w+\}/g, ' ').match(/[A-Za-z]{2,}/g) ?? []).length >= 3)
    .map(([key, value]) => {
      const names: string[] = [];
      const source = key.split(/(\{\w+\})/).map((part, index, parts) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        names.push(name);
        // An ending right after a word (level{v1} for level / levels) may be empty.
        return /[a-z]$/.test(parts[index - 1] ?? '') ? '(\\w{0,2})' : '(.+?)';
      }).join('');
      return { match: new RegExp(`^${source}$`), names, value };
    });
}
function fromPattern(key: string, language: Exclude<Language, 'en'>) {
  if (key.length < 8 || key.length > 900) return undefined;
  const known = matched[language] ??= new Map();
  if (known.has(key)) return known.get(key);
  let result: string | undefined;
  for (const pattern of patternsFor(language)) {
    const found = pattern.match.exec(key);
    if (!found) continue;
    const parts = Object.fromEntries(pattern.names.map((name, index) => [name, found[index + 1]]));
    result = pattern.value.replace(/\{(\w+)\}/g, (whole, name: string) => name in parts ? dictionaries[language][parts[name]] ?? parts[name] : whole);
    break;
  }
  if (known.size > 3000) known.clear();
  known.set(key, result);
  return result;
}

// The translation stored in the app, or undefined. Spaces around the text are kept.
export function storedTranslation(text: string): string | undefined {
  const language = getAppPrefs().language;
  if (language === 'en') return undefined;
  const exact = dictionaries[language][text];
  if (exact !== undefined) return exact;
  const key = text.replace(/\s+/g, ' ').trim();
  if (!/[A-Za-z]/.test(key)) return undefined;
  const hit = dictionaries[language][key] ?? fromPattern(key, language);
  return hit === undefined ? undefined : text.slice(0, text.length - text.trimStart().length) + hit + text.slice(text.trimEnd().length);
}

export function t(text: string, values?: Record<string, string | number>) {
  let result = getAppPrefs().language === 'en' ? text : storedTranslation(text) ?? runtimeTranslation(text) ?? text;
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
