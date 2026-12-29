// Zooming and moving a floor plan with the fingers, for the plan card and the full-screen viewer. Only the sums are here
// (tested by frontend/scripts/test-planner-pinch.cjs); FloorPlan.tsx draws the result.

export const MIN_ZOOM = 1, MAX_ZOOM = 5;

// How the plan lies in its window at 100% zoom: `fit` pixels per foot, with a margin that keeps its size at any zoom.
export type Frame = { w: number; h: number; plotE: number; plotN: number; fit: number; pad: number; foot: number; maxDrawn: number };
// drawn: the zoom the drawing was last made at; scale: how much that drawing is enlarged on screen; x, y: its top left corner.
export type PlanView = { drawn: number; scale: number; x: number; y: number };
export type Finger = { identifier: number | string; locationX: number; locationY: number };
export type Gesture = { fingers: string; mid: { x: number; y: number }; spread: number; from: PlanView; last: PlanView };

export const zoomOf = (v: PlanView) => v.drawn * v.scale;
export const drawnSize = (f: Frame, zoom: number) => ({ w: f.pad * 2 + f.plotE * f.fit * zoom, h: f.pad * 2 + f.plotN * f.fit * zoom + f.foot });
const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Keeps the plan in its window: in the middle when it is smaller, never leaving a gap at an edge when it is larger.
export function settle(f: Frame, v: PlanView): PlanView {
  const { w, h } = drawnSize(f, v.drawn), W = w * v.scale, H = h * v.scale;
  return { ...v, x: W <= f.w ? (f.w - W) / 2 : limit(v.x, f.w - W, 0), y: H <= f.h ? (f.h - H) / 2 : limit(v.y, f.h - H, 0) };
}
export const wholePlan = (f: Frame): PlanView => settle(f, { drawn: 1, scale: 1, x: 0, y: 0 });

// Draws the plan afresh at the zoom reached, so lines and labels are sharp, with the spot of the plan at `at` staying there.
// Past `maxDrawn` the drawing is enlarged instead: a phone cannot hold a picture of the whole plan at that size.
export function redrawAt(f: Frame, v: PlanView, zoom: number, at: { x: number; y: number }): PlanView {
  const z = limit(zoom, MIN_ZOOM, MAX_ZOOM), drawn = Math.min(z, Math.max(1, f.maxDrawn)), scale = z / drawn;
  const move = (p: number, from: number) => p - (f.pad + ((p - from) / v.scale - f.pad) * drawn / v.drawn) * scale;
  return settle(f, { drawn, scale, x: move(at.x, v.x), y: move(at.y, v.y) });
}

// One step of a drag (one finger) or a pinch (two). Whenever the fingers on the plan change, the gesture starts again from
// what is on screen, so lifting or adding a finger never makes the plan jump.
export function follow(f: Frame, g: Gesture | null, touches: readonly Finger[], shown: PlanView): Gesture {
  const [a, b] = touches, fingers = b ? `${a.identifier},${b.identifier}` : `${a.identifier}`;
  const mid = b ? { x: (a.locationX + b.locationX) / 2, y: (a.locationY + b.locationY) / 2 } : { x: a.locationX, y: a.locationY };
  const spread = b ? Math.max(1, Math.hypot(a.locationX - b.locationX, a.locationY - b.locationY)) : 1;
  if (!g || g.fingers !== fingers) { const from = g ? g.last : shown; return { fingers, mid, spread, from, last: from }; }
  const { from } = g, scale = limit(zoomOf(from) * spread / g.spread, MIN_ZOOM, MAX_ZOOM) / from.drawn, k = scale / from.scale;
  return { ...g, last: settle(f, { drawn: from.drawn, scale, x: mid.x - (g.mid.x - from.x) * k, y: mid.y - (g.mid.y - from.y) * k }) };
}

// The largest zoom whose drawing stays within `pixels` screen pixels.
export function maxDrawnZoom(f: Pick<Frame, 'plotE' | 'plotN' | 'fit' | 'pad' | 'foot'>, density: number, pixels: number): number {
  for (let z = MAX_ZOOM; z > 1; z -= 0.1) { const { w, h } = drawnSize(f as Frame, z); if (w * h * density * density <= pixels) return z; }
  return 1;
}
