// The top-view drawing of every piece of furniture, as plain shapes in the piece's own frame (its middle at 0, 0, its back at
// -d/2, centimetres). The 2D editor (canvas) and the plan preview in the app (SVG) both draw these, so they always agree.
import { CATALOG_BY_ID, chairsOf } from './catalog.ts';
import type { DocItem } from './model.ts';

export const FURN_LINE = '#6B6780';
type Style = { fill?: string; stroke?: string; dash?: boolean; heavy?: boolean };
export type Mark = ({ t: 'rect'; x: number; y: number; w: number; h: number; r?: number } | { t: 'oval'; x: number; y: number; rx: number; ry: number } | { t: 'line'; x1: number; y1: number; x2: number; y2: number } | { t: 'shape'; pts: [number, number][] }) & Style;

export function symbolOf(it: Pick<DocItem, 'cat' | 'w' | 'd'>): Mark[] {
  const shape = CATALOG_BY_ID.get(it.cat)?.shape ?? 'box', w = it.w, d = it.d, x = -w / 2, y = -d / 2, out: Mark[] = [], W = '#FFFFFF';
  const box = (bx: number, by: number, bw: number, bh: number, r = 0, s: Style = {}) => { if (bw > 0 && bh > 0) out.push({ t: 'rect', x: bx, y: by, w: bw, h: bh, r: Math.min(r, bw / 2, bh / 2), fill: W, ...s }); };
  const oval = (cx: number, cy: number, rx: number, ry = rx, s: Style = {}) => out.push({ t: 'oval', x: cx, y: cy, rx: Math.max(0.5, rx), ry: Math.max(0.5, ry), fill: W, ...s });
  const line = (x1: number, y1: number, x2: number, y2: number, s: Style = {}) => out.push({ t: 'line', x1, y1, x2, y2, ...s });
  const chairs = () => { for (const c of chairsOf({ cat: it.cat, x: 0, y: 0, rot: 0, w, d })) { const s = c.w - 4; box(c.x - s / 2, c.y - s / 2, s, s, 6); } };
  switch (shape) {
    case 'bed': { box(x, y, w, d, 6); const pw = w > 120 ? w / 2 - 12 : w - 16; box(x + 8, y + 8, pw, 32, 8); if (w > 120) box(x + w / 2 + 4, y + 8, pw, 32, 8); box(x + 3, y + d * 0.32, w - 6, d * 0.66, 4, { fill: '#F1ECFC' }); break; }
    case 'sofa': box(x, y, w, d, 8); box(x + 2, y + 2, w - 4, d * 0.28, 6); box(x + 2, y + d * 0.28, 16, d * 0.7, 5); box(x + w - 18, y + d * 0.28, 16, d * 0.7, 5); break;
    case 'chair': box(x, y, w, d, 6); box(x + 3, y + 2, w - 6, d * 0.22, 4); break;
    case 'dining': chairs(); box(x, y, w, d, 4); break;
    case 'round': chairs(); oval(0, 0, w / 2, d / 2); break;
    case 'table': box(x, y, w, d, 4); break;
    case 'wc': box(x + 2, y, w - 4, d * 0.28, 3); oval(0, y + d * 0.62, w / 2 - 2, d * 0.36); break;
    case 'basin': box(x, y, w, d, 4); oval(0, 4, w * 0.34, d * 0.3); break;
    case 'shower': box(x, y, w, d); line(x, y, x + w, y + d); line(x + w, y, x, y + d); oval(0, 0, 5); break;
    case 'tub': box(x, y, w, d, 10); box(x + 8, y + 8, w - 16, d - 16, 18); break;
    case 'counter': box(x, y, w, d); line(x, y + d - 6, x + w, y + d - 6); break;
    case 'stove': { box(x, y, w, d, 3); const n = Math.max(2, Math.min(3, Math.round(w / 32))); for (let k = 0; k < n; k++) oval(x + (k + 0.5) * w / n, 0, Math.min(w / n, d) * 0.3); break; }
    case 'fridge': box(x, y, w, d, 3); line(x, y + d - 10, x + w, y + d - 10); break;
    case 'sink': box(x, y, w, d, 3); if (w >= 75) { box(x + 6, y + 8, w / 2 - 9, d - 16, 5); box(3, y + 8, w / 2 - 9, d - 16, 5); } else box(x + 8, y + 8, w - 16, d - 16, 5); break;
    case 'wardrobe': box(x, y, w, d); line(0, y, 0, y + d); line(x, y + d / 2, x + w, y + d / 2, { dash: true }); break;
    case 'shelf': { box(x, y, w, d); const n = Math.max(2, Math.round(w / 30)); for (let k = 1; k < n; k++) line(x + k * w / n, y, x + k * w / n, y + d); break; }
    case 'tv': box(x, y, w, d, 3); line(x + w * 0.15, y + d * 0.35, x + w * 0.85, y + d * 0.35, { heavy: true }); break;
    case 'plant': { const s: Style = { fill: '#DDF0DA', stroke: '#6C9E68' }; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; oval(Math.cos(a) * w * 0.27, Math.sin(a) * d * 0.27, w * 0.22, d * 0.22, s); } oval(0, 0, w * 0.15, d * 0.15, s); break; }
    case 'car': box(x, y, w, d, 30); box(x + 14, y + d * 0.22, w - 28, d * 0.16, 10, { fill: '#E6E3F0' }); box(x + 14, y + d * 0.62, w - 28, d * 0.12, 10, { fill: '#E6E3F0' }); break;
    case 'pooja': box(x, y, w, d, 3); out.push({ t: 'shape', pts: [[0, y + 6], [w * 0.22, y + d - 8], [-w * 0.22, y + d - 8]], fill: '#FFF4C2' }); break;
    case 'washer': box(x, y, w, d, 4); oval(0, 4, Math.min(w, d) * 0.3); break;
    case 'rug': box(x, y, w, d, 10, { fill: '#F1EAFB' }); box(x + 8, y + 8, w - 16, d - 16, 6, { fill: '#F1EAFB', dash: true }); break;
    case 'seats': { const n = Math.max(1, Math.round(w / 55)), s = w / n; for (let k = 0; k < n; k++) { box(x + k * s + 3, y + 10, s - 6, d - 12, 8, { fill: '#F3DCE1' }); box(x + k * s + 3, y, s - 6, 16, 5, { fill: '#E3BBC4' }); } break; }
    case 'bay': box(x, y, w, d, 6, { fill: '#E4EDFB', stroke: '#4A78C2', dash: true }); oval(-4, d * 0.1, 22, 22, { stroke: '#4A78C2' }); oval(-4, -d * 0.2, 7, 7, { stroke: '#4A78C2', fill: '#4A78C2' }); line(-4, -d * 0.14, -4, d * 0.1, { stroke: '#4A78C2' }); line(-4, d * 0.1, 18, d * 0.1, { stroke: '#4A78C2' }); break;
    case 'screen': box(x, y, w, d, 0, { fill: '#CFC6E8' }); line(x, y + d, x + w, y + d, { heavy: true }); break;
    case 'reception': box(x, y, w, d, 6); box(x, y + d - 18, w, 18, 6, { fill: '#EADCCB' }); break;
    case 'cubicle': box(x, y, w, d); box(-18, y + 4, 36, 18, 3); oval(0, y + 42, 17, 23); line(x, y + d, x + w, y + d, { heavy: true }); break;
    case 'gym': box(x, y, w, d, 8); box(x + 12, y + 34, w - 24, d - 42, 4, { fill: '#ECEAF3' }); line(x + 8, y + 18, x + w - 8, y + 18, { heavy: true }); break;
    case 'bench': box(x, y, w, d, 10); box(x + 10, y + 8, w - 20, 26, 8); break;
    case 'sump': box(x, y, w, d, 4, { fill: '#DCEEFA', stroke: '#3F86B5', dash: true }); oval(0, 0, Math.min(w, d) * 0.16, undefined, { stroke: '#3F86B5' }); break;
    case 'tank': oval(0, 0, w / 2, d / 2, { fill: '#DDE1EA', dash: true }); oval(0, 0, w * 0.16, d * 0.16); break;
    case 'fountain': oval(0, 0, w / 2, d / 2, { fill: '#E9EBF1' }); oval(0, 0, w * 0.38, d * 0.38, { fill: '#D5ECFA', stroke: '#3F86B5' }); oval(0, 0, w * 0.1, d * 0.1); break;
    default: box(x, y, w, d, 3);
  }
  return out;
}
