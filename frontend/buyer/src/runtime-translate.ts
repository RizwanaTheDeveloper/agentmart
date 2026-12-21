import AsyncStorage from '@react-native-async-storage/async-storage';
import { buyerApi } from './api';
import { getAppPrefs, type Language } from './app-preferences';

// Text with no stored translation (new screens, property descriptions, assistant replies) is translated by the server with
// Gemini, kept on this device, and shown as soon as the answer arrives. Needs a signed-in buyer; otherwise English stays.
const cache: Partial<Record<Language, Record<string, string>>> = {};
const loading: Partial<Record<Language, Promise<void>>> = {};
const tried = new Set<string>();
const queue = new Map<Language, Set<string>>();
const listeners = new Set<() => void>();
let token = '', timer: ReturnType<typeof setTimeout> | undefined, version = 0, disabled = false;
const storageKey = (lang: Language) => `agentmart-runtime-translations-${lang}-v1`;

export const setTranslateToken = (value: string | undefined) => { token = value || ''; if (token && disabled) disabled = false; if (token) schedule(); };
export const translationVersion = () => version;
export function subscribeTranslations(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
const publish = () => { version++; listeners.forEach(listener => listener()); };

function load(lang: Language) {
  loading[lang] ??= AsyncStorage.getItem(storageKey(lang)).then(raw => { cache[lang] = { ...(raw ? JSON.parse(raw) : {}), ...cache[lang] }; publish(); }).catch(() => { cache[lang] ??= {}; });
  return loading[lang]!;
}

function worthTranslating(text: string) {
  return text.length >= 2 && text.length <= 800 && /[A-Za-z]{2}/.test(text) && !/^[\w.+-]+@[\w.-]+$/.test(text) && !/^(https?:|www\.)/i.test(text) && !/^[A-Z0-9_-]{6,}$/.test(text);
}

// The saved translation for a text, if one has arrived; otherwise asks for it and returns undefined.
export function runtimeTranslation(text: string): string | undefined {
  const lang = getAppPrefs().language;
  if (lang === 'en') return undefined;
  if (!cache[lang]) { void load(lang); return undefined; }
  const key = text.trim();
  const hit = cache[lang]![key];
  if (hit !== undefined) return text.replace(key, hit);
  const id = lang + '\u0000' + key;
  if (!disabled && worthTranslating(key) && !tried.has(id)) { tried.add(id); (queue.get(lang) ?? queue.set(lang, new Set()).get(lang)!).add(key); schedule(); }
  return undefined;
}

function schedule() {
  if (timer || !token || disabled || !queue.size) return;
  timer = setTimeout(() => { timer = undefined; void flush(); }, 500);
}

async function flush() {
  let changed = false;
  for (const [lang, set] of [...queue]) {
    queue.delete(lang);
    const all = [...set];
    for (let i = 0; i < all.length && !disabled; i += 40) {
      try {
        const result = await buyerApi<{ translations: Record<string, string> }>('translate', { method: 'POST', token, body: { lang, texts: all.slice(i, i + 40) } });
        cache[lang] = { ...cache[lang], ...result.translations };
        changed = true;
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (status === 503 || status === 401) disabled = true;
      }
    }
    try { await AsyncStorage.setItem(storageKey(lang), JSON.stringify(cache[lang] ?? {})); } catch { /* Storage unavailable: kept for this session only. */ }
  }
  if (changed) publish();
}
