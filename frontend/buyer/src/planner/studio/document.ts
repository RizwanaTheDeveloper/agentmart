import studio from './studio.json';

// The Planner Studio page: the bundled editor (built from frontend/planner-studio by `npm run build:studio`) in one HTML string.
// It has no network access of its own and talks to the app only through the channel's messages.
export function studioDocument(channel: string) {
  const script = (s: string) => s.replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`
    + `<title>Plan editor</title><style>${studio.css.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="studio"></div>`
    + `<script>window.STUDIO_CHANNEL=${JSON.stringify(channel).replace(/</g, '\\u003c')};</script><script>${script(studio.js)}</script></body></html>`;
}
