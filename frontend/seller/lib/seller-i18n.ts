import { tr } from './translations';
import { uiTranslations } from './ui-translations';
import { ta } from './lang/ta';
import { kn } from './lang/kn';
import { bn } from './lang/bn';
import { ml } from './lang/ml';
import { gu } from './lang/gu';
import { mr } from './lang/mr';
import { pa } from './lang/pa';
import { or } from './lang/or';
import { as_ } from './lang/as';
import { ur } from './lang/ur';
import { sa } from './lang/sa';

// One dictionary per language: the dashboard translations used by t() in studio.tsx, plus the full screen text.
const dictionaries: Record<string, Record<string, string>> = {
  te: { ...uiTranslations.te, ...tr.te },
  hi: { ...uiTranslations.hi, ...tr.hi },
  ta, kn, bn, ml, gu, mr, pa, or, as: as_, ur, sa,
};

// Entries such as "New enquiry from {name}" match text that includes a name or number.
type Pattern = { match: RegExp; replace: string };
const patterns: Record<string, Pattern[]> = {};
for (const [lang, dictionary] of Object.entries(dictionaries)) {
  patterns[lang] = Object.entries(dictionary).filter(([key]) => /\{\w+\}/.test(key)).map(([key, value]) => {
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

// Returns the text in the chosen language, keeping its surrounding spaces, or null when there is no translation.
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
  if (hit === undefined) return null;
  const start = text.length - text.trimStart().length, end = text.trimEnd().length;
  return text.slice(0, start) + hit + text.slice(end);
}
