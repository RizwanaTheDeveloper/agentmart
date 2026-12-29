import { tr } from './translations';
import { createLookup, fillTemplate, numberTemplate } from '../../shared/i18n-lookup';

// Each language's dictionary is loaded only when the seller picks that language, so the first page load does not
// download all thirteen. English needs no dictionary. Until a language has loaded, translateText returns null and the
// English text stays on screen; the page is translated again once the dictionary arrives (see app/appearance.tsx).
type Dictionary = Record<string, string>;

const loaders: Record<string, () => Promise<Dictionary>> = {
  te: () => Promise.all([import('./ui-translations'), import('./extra-ui-translations')]).then(([m, x]) => ({ ...x.extraUi.te, ...m.uiTranslations.te, ...tr.te })),
  hi: () => Promise.all([import('./ui-translations'), import('./extra-ui-translations')]).then(([m, x]) => ({ ...x.extraUi.hi, ...m.uiTranslations.hi, ...tr.hi })),
  ta: () => import('./lang/ta').then(m => m.ta),
  kn: () => import('./lang/kn').then(m => m.kn),
  bn: () => import('./lang/bn').then(m => m.bn),
  ml: () => import('./lang/ml').then(m => m.ml),
  gu: () => import('./lang/gu').then(m => m.gu),
  mr: () => import('./lang/mr').then(m => m.mr),
  pa: () => import('./lang/pa').then(m => m.pa),
  or: () => import('./lang/or').then(m => m.or),
  as: () => import('./lang/as').then(m => m.as_),
  ur: () => import('./lang/ur').then(m => m.ur),
  sa: () => import('./lang/sa').then(m => m.sa),
};

const dictionaries: Record<string, Dictionary> = {};
// Finds a text: exact, with other numbers, as a sentence with a name in it, and so on (shared/i18n-lookup.ts).
const lookups: Record<string, ReturnType<typeof createLookup>> = {};
const loading: Record<string, Promise<void>> = {};

// Loads the dictionary for a language once. English, and unknown languages, need nothing.
export function loadTranslations(lang: string): Promise<void> {
  if (!loaders[lang] || dictionaries[lang]) return Promise.resolve();
  loading[lang] ??= loaders[lang]().then(dictionary => {
    runtimeFor(lang); // Answers saved on this device are ready for the first pass over the page.
    dictionaries[lang] = dictionary;
    lookups[lang] = createLookup(dictionary);
  }).catch(error => { delete loading[lang]; throw error; }); // A failed download can be tried again.
  return loading[lang];
}

// Downloads every language in the background while the seller looks at the language list, so picking one shows it at once.
export function preloadTranslations() { for (const lang of Object.keys(loaders)) loadTranslations(lang).catch(() => undefined); }

// Returns the text in the chosen language, keeping its surrounding spaces, or null when there is no translation
// (or the language has not loaded yet).
export function translateText(text: string, lang: string): string | null {
  const dictionary = dictionaries[lang];
  if (!dictionary) return null;
  const key = text.replace(/\s+/g, ' ').trim();
  if (!key || !/[A-Za-z]/.test(key)) return null;
  let hit = lookups[lang](key) ?? runtime[lang]?.[key];
  if (hit === undefined) {
    // Numbers are left out of what the server is asked, so "9 rooms" and "12 rooms" share one answer.
    const { template, values } = numberTemplate(key), answer = runtime[lang]?.[template];
    if (answer !== undefined && values.every((_, index) => answer.includes(`{${index}}`))) hit = fillTemplate(answer, values);
  }
  if (hit === undefined) return null;
  const start = text.length - text.trimStart().length, end = text.trimEnd().length;
  return text.slice(0, start) + hit + text.slice(end);
}

// Text with no stored translation (new screens, property descriptions, replies) is translated by the server with Gemini,
// remembered on this device, and the page is translated again when the answers arrive.
const runtime: Record<string, Record<string, string>> = {};
const asked = new Set<string>(), failures = new Map<string, number>();
const queue = new Map<string, Set<string>>();
let timer = 0, active = 0, waitUntil = 0;

function runtimeFor(lang: string) {
  if (!runtime[lang]) {
    try { runtime[lang] = JSON.parse(localStorage.getItem('seller-rt-' + lang) || '{}'); } catch { runtime[lang] = {}; }
  }
  return runtime[lang];
}

// True when a text is worth translating: it has words, and is not an email address, link, code or number.
function translatable(key: string) {
  // Text that already has Indian-language letters is a translation (it may hold an English word such as EMI): never send it again.
  return key.length >= 2 && key.length <= 800 && !/[\u0600-\u0DFF]/.test(key) && /[A-Za-z]{2}/.test(key) && !/^[\w.+-]+@[\w.-]+$/.test(key) && !/^(https?:|www\.)/i.test(key) && !/^[A-Z0-9_-]{6,}$/.test(key) && !/^[\d.+]+ (BHK|RK)$/.test(key);
}

export function requestTranslation(text: string, lang: string, onDone: () => void) {
  if (!loaders[lang]) return;
  const key = numberTemplate(text.replace(/\s+/g, ' ').trim()).template;
  runtimeFor(lang);
  const id = lang + '\u0000' + key;
  if (!translatable(key) || asked.has(id) || runtime[lang][key] !== undefined) return;
  asked.add(id);
  (queue.get(lang) ?? queue.set(lang, new Set()).get(lang)!).add(key);
  schedule(onDone);
}

function schedule(onDone: () => void) {
  if (timer || active >= maxActive || !queue.size) return;
  timer = window.setTimeout(() => { timer = 0; flush(onDone); }, Math.max(60, waitUntil - Date.now()));
}

// Small batches sent side by side: the first answers arrive sooner than with one long request after another.
const batchSize = 20, maxActive = 4, maxFailures = 4;
function flush(onDone: () => void) {
  while (active < maxActive && queue.size && Date.now() >= waitUntil) {
    active++;
    void sendBatch(onDone).finally(() => { active--; schedule(onDone); });
  }
  schedule(onDone);
}

// Sends the newest waiting texts. A failed batch goes back in the queue and is tried again after a pause; before, one
// failure left its texts in English until the page was reloaded.
async function sendBatch(onDone: () => void) {
  const current = document.documentElement.lang, lang = queue.has(current) ? current : [...queue.keys()][0];
  const set = queue.get(lang)!, texts = [...set].slice(-batchSize);
  texts.forEach(text => set.delete(text));
  if (!set.size) queue.delete(lang);
  let status = 0;
  try {
    const response = await fetch('/api/buyer/translate', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang, texts }) });
    status = response.status;
    if (response.ok) {
      const data = await response.json() as { translations?: Record<string, string> };
      Object.assign(runtimeFor(lang), data.translations ?? {});
      try { localStorage.setItem('seller-rt-' + lang, JSON.stringify(runtimeFor(lang))); } catch { /* Storage full or unavailable. */ }
      onDone();
      return;
    }
  } catch { /* Offline: tried again below. */ }
  const unavailable = status === 401 || status === 503, again = queue.get(lang) ?? new Set<string>();
  let worst = 0;
  for (const text of texts) {
    const id = lang + '\u0000' + text, count = (failures.get(id) ?? 0) + (unavailable ? 0 : 1);
    failures.set(id, count);
    if (count < maxFailures) { again.add(text); worst = Math.max(worst, count); }
  }
  if (again.size) queue.set(lang, again);
  // Not signed in yet, or not set up on the server: look again in a few minutes.
  waitUntil = Date.now() + (unavailable ? 180000 : 5000 * 2 ** worst);
}
