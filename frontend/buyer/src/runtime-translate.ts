import AsyncStorage from '@react-native-async-storage/async-storage';
import { fillTemplate, numberTemplate } from '../../shared/i18n-lookup';
import { buyerApi } from './api';
import { getAppPrefs, type Language } from './app-preferences';

// Text with no stored translation (new screens, property descriptions, assistant replies) is translated by the server with
// Gemini, kept on this device, and shown as soon as the answer arrives. Needs a signed-in buyer; otherwise English stays.
const cache: Partial<Record<Language, Record<string, string>>> = {};
const loading: Partial<Record<Language, Promise<void>>> = {};
const asked = new Set<string>(), failures = new Map<string, number>();
const queue = new Map<Language, Set<string>>();
const listeners = new Set<() => void>();
let token = '', timer: ReturnType<typeof setTimeout> | undefined, version = 0, disabled = false, active = 0, waitUntil = 0;
const storageKey = (lang: Language) => `agentmart-runtime-translations-${lang}-v1`;

export const setTranslateToken = (value: string | undefined) => { token = value || ''; if (token && disabled) disabled = false; if (token) schedule(); };
export const translationVersion = () => version;
export function subscribeTranslations(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
const publish = () => { version++; listeners.forEach(listener => listener()); };

function load(lang: Language) {
  loading[lang] ??= AsyncStorage.getItem(storageKey(lang)).then(raw => { cache[lang] = { ...(raw ? JSON.parse(raw) : {}), ...cache[lang] }; if (lang === getAppPrefs().language) publish(); }).catch(() => { cache[lang] ??= {}; });
  return loading[lang]!;
}

// Reads the translations saved on this device before a language is picked, so they are there for its first draw.
export function preloadTranslations(langs: Language[]) { for (const lang of langs) if (lang !== 'en') void load(lang); }

function worthTranslating(text: string) {
  // Text that already has Indian-language letters is a translation (it may hold an English word such as EMI): never send it again.
  return text.length >= 2 && text.length <= 800 && !/[\u0600-\u0DFF]/.test(text) && /[A-Za-z]{2}/.test(text) && !/^[\w.+-]+@[\w.-]+$/.test(text) && !/^(https?:|www\.)/i.test(text) && !/^[A-Z0-9_-]{6,}$/.test(text) && !/^[\d.+]+ (BHK|RK)$/.test(text) && !/^(iSmart Realty|Airaa|AgentMart|INR|EN|iS)$/.test(text);
}

// The saved translation for a text, if one has arrived; otherwise asks for it and returns undefined.
export function runtimeTranslation(text: string): string | undefined {
  const lang = getAppPrefs().language;
  if (lang === 'en') return undefined;
  if (!cache[lang]) { void load(lang); return undefined; }
  const key = text.trim();
  const saved = cache[lang]![key];
  if (saved !== undefined) return text.replace(key, () => saved);
  // Numbers are left out of what is asked, so "9 rooms" and "12 rooms" share one answer.
  const { template, values } = numberTemplate(key);
  const hit = cache[lang]![template];
  if (hit !== undefined) return values.every((_, index) => hit.includes(`{${index}}`)) ? text.replace(key, () => fillTemplate(hit, values)) : undefined;
  const id = lang + '\u0000' + template;
  if (!disabled && worthTranslating(key) && worthTranslating(template) && !asked.has(id)) { asked.add(id); (queue.get(lang) ?? queue.set(lang, new Set()).get(lang)!).add(template); schedule(); }
  return undefined;
}

function schedule() {
  if (timer || active >= maxActive || !token || disabled || !queue.size) return;
  timer = setTimeout(() => { timer = undefined; flush(); }, Math.max(60, waitUntil - Date.now()));
}

// Small batches sent side by side: the first answers arrive sooner than with one long request after another.
const batchSize = 20, maxActive = 4, maxFailures = 4;
function flush() {
  while (active < maxActive && queue.size && token && !disabled && Date.now() >= waitUntil) {
    active++;
    void sendBatch().finally(() => { active--; schedule(); });
  }
  schedule();
}

// Sends the newest waiting texts, so the screen in view is done before a long list opened earlier. A failed batch goes back
// in the queue and is tried again after a pause; before, one failure left its texts in English until a restart.
async function sendBatch() {
  const current = getAppPrefs().language, lang = queue.has(current) ? current : [...queue.keys()][0];
  const set = queue.get(lang)!, texts = [...set].slice(-batchSize);
  texts.forEach(text => set.delete(text));
  if (!set.size) queue.delete(lang);
  try {
    const result = await buyerApi<{ translations: Record<string, string> }>('translate', { method: 'POST', token, body: { lang, texts } });
    cache[lang] = { ...cache[lang], ...result.translations };
    if (lang === getAppPrefs().language) publish();
    try { await AsyncStorage.setItem(storageKey(lang), JSON.stringify(cache[lang])); } catch { /* Storage unavailable: kept for this session only. */ }
  } catch (error) {
    const status = (error as { status?: number }).status;
    const again = queue.get(lang) ?? new Set<string>();
    let worst = 0;
    for (const text of texts) {
      const id = lang + '\u0000' + text, count = (failures.get(id) ?? 0) + (status === 401 || status === 503 ? 0 : 1);
      failures.set(id, count);
      if (count < maxFailures) { again.add(text); worst = Math.max(worst, count); }
    }
    if (again.size) queue.set(lang, again);
    // Not signed in, or not set up on the server: wait for the next sign-in. The texts stay in the queue.
    if (status === 401 || status === 503) disabled = true;
    else waitUntil = Date.now() + 5000 * 2 ** worst;
  }
}
