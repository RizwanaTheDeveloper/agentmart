// Generates app/dark-theme.generated.css from Seller Studio's light stylesheets.
// Every colour in a background, text or border declaration is mapped to a dark counterpart that keeps its hue,
// so the dark theme follows the light design automatically. Hand-tuned rules live in app/dark-theme.css.
// Run after changing seller.css, redesign.css or seller-settings.css:  node scripts/generate-dark-theme.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const sources = ['seller.css', 'redesign.css', 'seller-settings.css'];
const scope = 'html[data-theme="dark"]';

const named = { white: '#ffffff', black: '#000000' };
const colorToken = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/gi;

function parse(token) {
  const t = named[token.toLowerCase()] || token;
  if (t.startsWith('#')) {
    let h = t.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    const n = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: n };
  }
  const parts = t.slice(t.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
}
function toHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
function format({ h, s, l }, a) {
  const round = n => Math.round(n * 10) / 10;
  return a < 1 ? `hsl(${round(h)} ${round(s * 100)}% ${round(l * 100)}% / ${Math.round(a * 100) / 100})` : `hsl(${round(h)} ${round(s * 100)}% ${round(l * 100)}%)`;
}

// Light surfaces become dark ones (cards stay a step lighter than the page); dark text becomes light text;
// light borders become subtle dark borders. Brand colours, already-dark surfaces and white text are kept.
// Neutral greys and white take Seller Studio's purple tint, so dark surfaces match the RingMitra design.
const tint = c => c.s < .06 ? { ...c, h: 280, s: .18 } : c;
const maps = {
  bg: c => { const { h, s, l } = tint(c); return l >= .8 ? { h, s: Math.min(s, .22), l: .085 + (l - .8) * .35 } : l >= .55 ? { h, s: Math.min(s, .45), l: l * .4 } : null; },
  fg: c => { const { h, s, l } = tint(c); return l <= .6 ? { h, s: Math.min(s, .5), l: .95 - l * .75 } : null; },
  border: c => { const { h, s, l } = tint(c); return l >= .7 ? { h, s: Math.min(s, .18), l: .22 + (l - .7) * .2 } : null; },
};
function kind(prop) {
  if (/^(background|background-color|--.*(bg|surface|page|soft|sage|mint|champagne))$/.test(prop)) return 'bg';
  if (/^(color|fill|caret-color|-webkit-text-fill-color|--.*(ink|text|muted))$/.test(prop)) return 'fg';
  if (/^(border|border-(top|right|bottom|left)(-color)?|border-color|outline|outline-color|--.*line)$/.test(prop)) return 'border';
  return '';
}

let rules = 0;
const out = postcss.root();
for (const file of sources) {
  const root = postcss.parse(readFileSync(new URL(`../app/${file}`, import.meta.url), 'utf8'), { from: file });
  root.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
    const decls = [];
    rule.each(decl => {
      if (decl.type !== 'decl') return;
      const k = kind(decl.prop);
      if (!k || /url\(/.test(decl.value)) return;
      let changed = false;
      const value = decl.value.replace(colorToken, token => {
        const c = parse(token);
        if (c.a < .2) return token; // faint overlays are drawn on whatever is beneath them
        const mapped = maps[k](toHsl(c));
        if (!mapped) return token;
        changed = true;
        return format(mapped, c.a);
      });
      // A plain colour in the `background` shorthand would reset background-image/repeat/position set elsewhere
      // (for example the select arrow), so only the colour is changed.
      const prop = decl.prop === 'background' && !/gradient|\s/.test(value.replace(/\s*\/\s*/g, '/').replace(/\(([^)]*)\)/g, m => m.replace(/\s/g, ''))) ? 'background-color' : decl.prop;
      if (changed) decls.push(postcss.decl({ prop, value, important: decl.important }));
    });
    if (!decls.length) return;
    const selector = rule.selectors.map(sel => sel.trim() === ':root' || sel.trim() === 'html' ? scope : sel.trim().startsWith('html') ? sel.replace(/^html/, scope) : `${scope} ${sel}`).join(',');
    const copy = postcss.rule({ selector });
    decls.forEach(d => copy.append(d));
    // Keep media queries around rules that were inside them.
    let target = out;
    const chain = [];
    for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent) chain.unshift(p);
    for (const at of chain) { const wrapper = postcss.atRule({ name: at.name, params: at.params }); target.append(wrapper); target = wrapper; }
    target.append(copy);
    rules++;
  });
}
const header = '/* Generated by scripts/generate-dark-theme.mjs from ' + sources.join(', ') + '. Do not edit; change app/dark-theme.css instead. */\n';
writeFileSync(new URL('../app/dark-theme.generated.css', import.meta.url), header + out.toString().replace(/\n{3,}/g, '\n\n') + '\n');
console.log(`dark-theme.generated.css: ${rules} rules`);
