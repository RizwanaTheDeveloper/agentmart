import { colors, isDarkTheme } from '../palette';

// The Map, Legal and CRDA tools are web pages with their own fixed light colours. In the dark theme their CSS is rewritten:
// light backgrounds become dark surfaces, dark text becomes light, pale borders become subtle dark lines. Hues are kept,
// so the green accents stay green. Colours set through var(--…) already come from the app's palette and are left alone.

type Rgba = [number, number, number, number];

function parse(color: string): Rgba | null {
  if (color === 'white') return [255, 255, 255, 1];
  if (color === 'black') return [0, 0, 0, 1];
  if (color[0] === '#') {
    let hex = color.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map(c => c + c).join('');
    if (hex.length !== 6 && hex.length !== 8) return null;
    const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  const m = color.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return [+m[1], +m[2], +m[3], a];
}

function toHsl([r, g, b]: Rgba) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function css(h: number, s: number, l: number, a: number) {
  const out = `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  return a < 1 ? `${out} / ${Math.round(a * 100) / 100})` : `${out})`;
}

type Role = 'background' | 'text' | 'border';
function convert(color: string, role: Role) {
  const rgba = parse(color.toLowerCase());
  if (!rgba) return color;
  const [h, s, l] = toHsl(rgba), a = rgba[3];
  if (role === 'background') return l > 0.6 ? css(h, Math.min(s, 0.3), 0.11 + (1 - l) * 0.45, a) : color; // white → dark surface, tints stay tinted
  if (role === 'border') return l > 0.6 ? css(h, Math.min(s, 0.25), 0.22 + (1 - l) * 0.3, a) : color;
  return l < 0.5 ? css(h, Math.min(s, 0.55), 0.9 - l * 0.35, a) : color; // dark text → light; light text (e.g. on buttons) stays
}

const colorToken = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;

// Rewrites colour declarations in a stylesheet for the dark theme. Light theme: returned unchanged.
export function themeCss(sheet: string) {
  if (!isDarkTheme()) return sheet;
  return sheet.replace(/([{;\s])((?:background|background-color|color|fill|stroke|border|border-(?:top|right|bottom|left)|border-color|outline|accent-color)\s*:\s*)([^;}]+)/g,
    (match, lead: string, prop: string, value: string) => {
      if (value.includes('url(')) return match;
      const name = prop.split(':')[0].trim();
      const role: Role = name.startsWith('background') || name === 'fill' ? 'background' : name === 'color' || name === 'accent-color' ? 'text' : 'border';
      return lead + prop + value.replace(colorToken, token => convert(token, role));
    });
}

// Extra dark rules for parts styled outside these pages (the Leaflet map controls) and for native form controls.
export function darkExtras() {
  if (!isDarkTheme()) return '';
  // --navy is near-black in the dark palette but the tools use it for prices and counts too: the app green reads well as text and as a fill.
  return `:root{color-scheme:dark;--navy:${colors.green};--green:${colors.green}}
  .leaflet-container{background:${colors.background}}
  .leaflet-bar a,.leaflet-bar a:hover,.leaflet-control-attribution,.leaflet-control-scale-line,.leaflet-popup-content-wrapper,.leaflet-popup-tip,.leaflet-control-layers{background:${colors.surface}!important;color:${colors.ink}!important;border-color:${colors.line}!important}
  .leaflet-control-attribution a{color:${colors.green}!important}
  input,select,textarea{background:${colors.surface};color:${colors.ink}}
  ::placeholder{color:${colors.muted}}`;
}

// Applies the dark theme to every <style> block of a tools page. Light theme: returned unchanged.
export function darkStyles(html: string) {
  if (!isDarkTheme()) return html;
  let first = true;
  return html.replace(/<style>([\s\S]*?)<\/style>/g, (_, sheet: string) => { const extra = first ? darkExtras() : ''; first = false; return `<style>${themeCss(sheet)}${extra}</style>`; });
}
