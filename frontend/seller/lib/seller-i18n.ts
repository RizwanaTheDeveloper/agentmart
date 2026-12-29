import { tr } from './translations';

// Each language's dictionary is loaded only when the seller picks that language, so the first page load does not
// download all thirteen. English needs no dictionary. Until a language has loaded, translateText returns null and the
// English text stays on screen; the page is translated again once the dictionary arrives (see app/appearance.tsx).
type Dictionary = Record<string, string>;
type Pattern = { match: RegExp; names: string[]; value: string };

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
const patterns: Record<string, Pattern[]> = {};
const loading: Record<string, Promise<void>> = {};

// Entries such as "New enquiry from {name}" match text that includes a name or number.
function buildPatterns(dictionary: Dictionary): Pattern[] {
  return Object.entries(dictionary).filter(([key]) => /\{\w+\}/.test(key)).map(([key, value]) => {
    const names: string[] = [];
    const source = key.split(/(\{\w+\})/).map((part, index, parts) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      // An ending right after a word (level{v1} for level / levels) may be empty.
      if (name) { names.push(name); return /[a-z]$/.test(parts[index - 1] ?? '') ? '(\\w{0,2})' : '(.+?)'; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return { match: new RegExp(`^${source}$`), names, value };
  });
}

// Loads the dictionary for a language once. English, and unknown languages, need nothing.
export function loadTranslations(lang: string): Promise<void> {
  if (!loaders[lang] || dictionaries[lang]) return Promise.resolve();
  loading[lang] ??= loaders[lang]().then(dictionary => {
    dictionaries[lang] = dictionary;
    patterns[lang] = buildPatterns(dictionary);
  });
  return loading[lang];
}

// Returns the text in the chosen language, keeping its surrounding spaces, or null when there is no translation
// (or the language has not loaded yet).
export function translateText(text: string, lang: string): string | null {
  const dictionary = dictionaries[lang];
  if (!dictionary) return null;
  const key = text.replace(/\s+/g, ' ').trim();
  if (!key || !/[A-Za-z]/.test(key)) return null;
  let hit = dictionary[key];
  if (hit === undefined) {
    // "Bedrooms *", "Status:" and similar: translate the words, keep the marker.
    const marked = /^(.*?)(\s*[*:])$/.exec(key);
    if (marked && dictionary[marked[1]] !== undefined) hit = dictionary[marked[1]] + marked[2];
  }
  if (hit === undefined) {
    const pattern = patterns[lang].find(p => p.match.test(key));
    if (pattern) {
      const found = pattern.match.exec(key)!, parts = Object.fromEntries(pattern.names.map((name, index) => [name, found[index + 1]]));
      // A word inside the sentence ("Plot", "Expected") is translated too when it has a translation of its own.
      hit = pattern.value.replace(/\{(\w+)\}/g, (whole, name: string) => name in parts ? dictionary[parts[name]] ?? parts[name] : whole);
    }
  }
  if (hit === undefined) hit = runtime[lang]?.[key];
  if (hit === undefined) return null;
  const start = text.length - text.trimStart().length, end = text.trimEnd().length;
  return text.slice(0, start) + hit + text.slice(end);
}

// Text with no stored translation (new screens, property descriptions, replies) is translated by the server with Gemini,
// remembered on this device, and the page is translated again when the answers arrive.
const runtime: Record<string, Record<string, string>> = {};
const asked = new Set<string>(), failures = new Map<string, number>();
const queue = new Map<string, Set<string>>();
let timer = 0, busy = false, disabledUntil = 0;

function runtimeFor(lang: string) {
  if (!runtime[lang]) {
    try { runtime[lang] = JSON.parse(localStorage.getItem('seller-rt-' + lang) || '{}'); } catch { runtime[lang] = {}; }
  }
  return runtime[lang];
}

// True when a text is worth translating: it has words, and is not an email address, link, code or number.
function translatable(key: string) {
  // Text that already has Indian-language letters is a translation (it may hold an English word such as EMI): never send it again.
  return key.length >= 2 && key.length <= 800 && !/[\u0600-\u0DFF]/.test(key) && /[A-Za-z]{2}/.test(key) && !/^[\w.+-]+@[\w.-]+$/.test(key) && !/^(https?:|www\.)/i.test(key) && !/^[A-Z0-9_-]{6,}$/.test(key);
}

export function requestTranslation(text: string, lang: string, onDone: () => void) {
  if (!loaders[lang]) return;
  const key = text.replace(/\s+/g, ' ').trim();
  runtimeFor(lang);
  const id = lang + '\u0000' + key;
  if (!translatable(key) || asked.has(id) || runtime[lang][key] !== undefined) return;
  asked.add(id);
  (queue.get(lang) ?? queue.set(lang, new Set()).get(lang)!).add(key);
  schedule(onDone, 400);
}

function schedule(onDone: () => void, wait: number) {
  if (busy || !queue.size) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flush(onDone), Math.max(wait, disabledUntil - Date.now()));
}

const batchSize = 40, maxFailures = 4;
// Sends the waiting texts a few at a time, newest first. A failed batch goes back in the queue and is tried again after a
// pause; before, one failure left its texts in English until the page was reloaded.
async function flush(onDone: () => void) {
  if (busy) return;
  busy = true;
  let wait = 400;
  try {
    while (queue.size) {
      const lang = document.documentElement.lang && queue.has(document.documentElement.lang) ? document.documentElement.lang : [...queue.keys()][0];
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
          continue;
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
      if (unavailable) disabledUntil = Date.now() + 180000;
      else wait = 5000 * 2 ** worst;
      break;
    }
  } finally { busy = false; }
  schedule(onDone, wait);
}
