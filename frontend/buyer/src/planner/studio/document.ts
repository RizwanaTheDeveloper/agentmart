import { getAppPrefs } from '../../app-preferences';
import { storedTranslation } from '../../i18n';
import { pageTranslator } from '../../master-plan/translate-page';
import studio from './studio.json';

// The editor's texts in the chosen language (empty for English). A sentence with values is looked up with numbers in their place.
function editorDictionary() {
  const dictionary: Record<string, string> = {};
  if (getAppPrefs().language === 'en') return dictionary;
  for (const text of studio.strings) {
    let hit = storedTranslation(text);
    if (hit === undefined && /\{v\d\}/.test(text)) {
      hit = storedTranslation(text.replace(/\{v(\d)\}/g, '700$1'));
      hit = hit?.replace(/700(\d)/g, '{v$1}');
      if (hit && [...text.matchAll(/\{v\d\}/g)].some(found => !hit!.includes(found[0]))) hit = undefined;
    }
    if (hit !== undefined && hit !== text) dictionary[text] = hit;
  }
  return dictionary;
}

// The Planner Studio page: the bundled editor (built from frontend/planner-studio by `npm run build:studio`) in one HTML string.
// It has no network access of its own and talks to the app only through the channel's messages.
export function studioDocument(channel: string) {
  const script = (s: string) => s.replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html><html lang="${getAppPrefs().language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`
    + `<title>Plan editor</title><style>${studio.css.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="studio"></div>`
    + `<script>${script(pageTranslator)}(${JSON.stringify(editorDictionary()).replace(/</g, '\\u003c')});</script>`
    + `<script>window.STUDIO_CHANNEL=${JSON.stringify(channel).replace(/</g, '\\u003c')};</script><script>${script(studio.js)}</script></body></html>`;
}
