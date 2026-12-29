import { tr } from './translations';

// Each language's dictionary is loaded only when the seller picks that language, so the first page load does not
// download all thirteen. English needs no dictionary. Until a language has loaded, translateText returns null and the
// English text stays on screen; the page is translated again once the dictionary arrives (see app/appearance.tsx).
type Dictionary = Record<string, string>;
type Pattern = { match: RegExp; replace: string };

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
    const source = key.split(/(\{\w+\})/).map(part => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (name) { names.push(name); return '(.+?)'; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    let replace = value;
    names.forEach((name, index) => { replace = replace.replace(`{${name}}`, `$${index + 1}`); });
    return { match: new RegExp(`^${source}$`), replace };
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
    if (pattern) hit = key.replace(pattern.match, pattern.replace);
  }
  if (hit === undefined) hit = runtime[lang]?.[key];
  if (hit === undefined) return null;
  const start = text.length - text.trimStart().length, end = text.trimEnd().length;
  return text.slice(0, start) + hit + text.slice(end);
}

// Text with no stored translation (new screens, property descriptions, replies) is translated by the server with Gemini,
// remembered on this device, and the page is translated again when the answers arrive.
const runtime: Record<string, Record<string, string>> = {};
const tried = new Set<string>();
const queue = new Map<string, Set<string>>();
let timer = 0, disabled = false;

function runtimeFor(lang: string) {
  if (!runtime[lang]) {
    try { runtime[lang] = JSON.parse(localStorage.getItem('seller-rt-' + lang) || '{}'); } catch { runtime[lang] = {}; }
  }
  return runtime[lang];
}

// True when a text is worth translating: it has words, and is not an email address, link, code or number.
function translatable(key: string) {
  return key.length >= 2 && key.length <= 800 && /[A-Za-z]{2}/.test(key) && !/^[\w.+-]+@[\w.-]+$/.test(key) && !/^(https?:|www\.)/i.test(key) && !/^[A-Z0-9_-]{6,}$/.test(key);
}

export function requestTranslation(text: string, lang: string, onDone: () => void) {
  if (disabled || !loaders[lang]) return;
  const key = text.replace(/\s+/g, ' ').trim();
  runtimeFor(lang);
  const id = lang + '\u0000' + key;
  if (!translatable(key) || tried.has(id) || runtime[lang][key] !== undefined) return;
  tried.add(id);
  (queue.get(lang) ?? queue.set(lang, new Set()).get(lang)!).add(key);
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    let changed = false;
    for (const [language, set] of [...queue]) {
      queue.delete(language);
      const all = [...set];
      for (let i = 0; i < all.length && !disabled; i += 40) {
        const texts = all.slice(i, i + 40);
        try {
          const response = await fetch('/api/buyer/translate', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: language, texts }) });
          if (response.status === 503 || response.status === 401) { disabled = true; break; }
          if (!response.ok) continue;
          const data = await response.json() as { translations?: Record<string, string> };
          Object.assign(runtimeFor(language), data.translations ?? {});
          changed = true;
        } catch { /* Offline: the English text stays. */ }
      }
      try { localStorage.setItem('seller-rt-' + language, JSON.stringify(runtimeFor(language))); } catch { /* Storage full or unavailable. */ }
    }
    if (changed) onDone();
  }, 400);
}
