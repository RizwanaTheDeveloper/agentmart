import { Platform } from 'react-native';

// Web only: hover, press and keyboard-focus feedback for every button-like element, plus the pastel page background.
// Phones have no hover, so the native apps keep the normal press feedback.
const css = `
[role=button],[role=link],[role=menuitem],[role=tab]{transition:box-shadow .15s ease,filter .15s ease,background-color .15s ease,transform .1s ease;cursor:pointer}
[role=button]:hover,[role=link]:hover,[role=tab]:hover{filter:brightness(1.03)}
[role=menuitem]:hover{background-color:var(--app-hover,#EFE7FB)}
[data-testid=property-card]{transition:box-shadow .15s ease,transform .15s ease}
[data-testid=property-card]:hover{box-shadow:0 8px 24px rgba(15,27,61,.10)!important;transform:translateY(-1px)}
[aria-disabled=true]:hover,[aria-disabled=true]:active{filter:none;box-shadow:none;transform:none;cursor:not-allowed}
html,body{background:var(--app-page,#FDECF3);scroll-behavior:smooth;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;-webkit-tap-highlight-color:transparent}
input,textarea,select{transition:border-color .18s ease,box-shadow .18s ease,background-color .18s ease}
/* Hide the browser's own password eye (Edge), so the app's eye button is the only one. */
input::-ms-reveal,input::-ms-clear{display:none!important}
input:focus,textarea:focus{outline:none;border-color:#6534DC!important;box-shadow:0 0 0 3px rgba(101,52,220,.16)}
[role=button]:focus-visible,[role=link]:focus-visible,[role=menuitem]:focus-visible{outline:3px solid #AD83EB;outline-offset:3px}
[aria-label^="Quick "]:focus,[aria-label^="Quick "]:focus-visible,[aria-label^="Quick "]:active{outline:none!important;box-shadow:none!important;filter:none!important}
img{transition:opacity .25s ease}
@media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
`;

export function installWebStyles() {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.getElementById('agentmart-web-styles')) return;
  const viewport = document.querySelector('meta[name=viewport]');
  const lock = 'width=device-width, initial-scale=1, viewport-fit=cover';
  if (viewport) viewport.setAttribute('content', lock); else { const meta = document.createElement('meta'); meta.name = 'viewport'; meta.content = lock; document.head.appendChild(meta); }
  const style = document.createElement('style');
  style.id = 'agentmart-web-styles';
  style.textContent = css;
  document.head.appendChild(style);
}

// The browser paints its own bars (behind the clock, and the phone's buttons) from the page's theme colour and background.
export function applyWebTheme(dark: boolean) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.content = dark ? '#251D2D' : '#FFFFFF';
  document.documentElement.style.setProperty('--app-page', dark ? '#19131F' : '#FDECF3');
  document.documentElement.style.setProperty('--app-hover', dark ? '#33243D' : '#EFE7FB');
}
