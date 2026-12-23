// Plots that are not plain rectangles. Three kinds, each described the way a sale deed or a site sketch gives it:
//  - four unequal sides: the frontage on the road, the rear width and the two side lengths, one front corner square to the road;
//  - a corner cut: a rectangle with one corner cut off on the slant (a corner plot's splay at a road junction), a ft along the
//    front or rear and b ft along the side;
//  - a notch: a rectangle with a rectangular bite out of one corner (an L-shaped plot), w ft across and d ft deep.
// Each edge keeps the margin of the side it faces: an edge facing the road keeps the front margin, one facing the back the
// rear margin, and so on (a slanting edge goes with the way it faces most). The setbacks move each boundary in (the front margin from the
// road edge, the side margins from the slanting sides, measured square to them), and the house goes in the largest
// rectangle, square to the road, that fits in what is left.
// Local frame, the engine's: x across the frontage from the right-hand corner as seen from inside the plot looking at the
// road (the side the right margin is on), y inwards from the road. Feet.

export type PlotCorner = 'front-left' | 'front-right' | 'rear-left' | 'rear-right';
export type FourSided = { kind?: 'four'; rear: number; left: number; right: number; square?: 'left' | 'right' };
export type CutCorner = { kind: 'cut'; depth: number; corner: PlotCorner; a: number; b: number };
export type Notched = { kind: 'notch'; depth: number; corner: PlotCorner; w: number; d: number };
export type PlotShape = FourSided | CutCorner | Notched;
export const CORNER_WORDS: Record<PlotCorner, string> = { 'front-left': 'front left', 'front-right': 'front right', 'rear-left': 'rear left', 'rear-right': 'rear right' };
export type LPt = { x: number; y: number };
export type LRect = { x: number; y: number; w: number; h: number };
// pts: from the front-right corner along the front, moved so the outline starts at x = 0 (four sides: front-right, front-left,
// rear-left, rear-right). w, d: its extent. notch: the bite of a notched plot (its corner and size).
export type Outline = { pts: LPt[]; w: number; d: number; area: number; notch?: { corner: PlotCorner; w: number; d: number } };

export const polygonAreaFt = (pts: LPt[]) => Math.abs(signedArea(pts));
function signedArea(pts: LPt[]) { let s = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }

// Where two circles meet, the point further from the road (larger y), or null when they do not meet.
function meet(a: LPt, ra: number, b: LPt, rb: number): LPt | null {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > ra + rb + 1e-9 || d < Math.abs(ra - rb) - 1e-9) return null;
  const t = (ra * ra - rb * rb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ra * ra - t * t));
  const mx = a.x + dx * t / d, my = a.y + dy * t / d, p = { x: mx - dy * h / d, y: my + dx * h / d }, q = { x: mx + dy * h / d, y: my - dx * h / d };
  return p.y >= q.y ? p : q;
}

// The plot from its four sides, or a message saying why those sides do not make a plot.
export function plotOutline(front: number, s: PlotShape): Outline | string {
  if (s.kind === 'cut' || s.kind === 'notch') return cornerOutline(front, s);
  const { rear, left, right } = s, square = s.square ?? 'left';
  if (![front, rear, left, right].every(v => Number.isFinite(v) && v > 0)) return 'Enter all four sides of the plot.';
  const FR = { x: 0, y: 0 }, FL = { x: front, y: 0 };
  let RL: LPt | null, RR: LPt | null;
  if (square === 'right') { RR = { x: 0, y: right }; RL = meet(FL, left, RR, rear); }
  else { RL = { x: front, y: left }; RR = meet(FR, right, RL, rear); }
  const bad = 'These four sides do not close into a plot. Check the lengths: the rear width has to fit between the two sides.';
  if (!RL || !RR || RL.y <= 0.5 || RR.y <= 0.5) return bad;
  const raw = [FR, FL, RL, RR];
  // A plot with a corner bent inwards (not convex) is not supported.
  const turn = raw.map((p, k) => { const q = raw[(k + 1) % 4], r = raw[(k + 2) % 4]; return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x); });
  if (!(turn.every(t => t > 1e-6) || turn.every(t => t < -1e-6))) return bad;
  const minX = Math.min(...raw.map(p => p.x)), pts = raw.map(p => ({ x: p.x - minX, y: p.y }));
  return { pts, w: Math.max(...pts.map(p => p.x)), d: Math.max(...pts.map(p => p.y)), area: polygonAreaFt(pts) };
}

// A rectangle front × depth with one corner cut on the slant or notched out.
function cornerOutline(front: number, s: CutCorner | Notched): Outline | string {
  const D = s.depth, along = s.kind === 'cut' ? s.a : s.w, deep = s.kind === 'cut' ? s.b : s.d;
  if (![front, D, along, deep].every(v => Number.isFinite(v) && v > 0)) return s.kind === 'cut' ? 'Enter the plot size and both lengths of the corner cut.' : 'Enter the plot size and the width and depth of the notch.';
  if (along >= front - 1e-9 || deep >= D - 1e-9) return s.kind === 'cut' ? 'The corner cut has to be shorter than the side it is cut from.' : 'The notch has to be smaller than the plot: narrower than its width and shallower than its depth.';
  // Corners in order: front-right, front-left, rear-left, rear-right.
  const names: PlotCorner[] = ['front-right', 'front-left', 'rear-left', 'rear-right'], rect = [{ x: 0, y: 0 }, { x: front, y: 0 }, { x: front, y: D }, { x: 0, y: D }];
  const k = names.indexOf(s.corner), c = rect[k], prev = rect[(k + 3) % 4], next = rect[(k + 1) % 4];
  // Each way from the corner: along the front or rear (x) the cut runs `along` ft, along a side (y) `deep` ft.
  const toward = (q: LPt) => { const dx = Math.sign(q.x - c.x), dy = Math.sign(q.y - c.y); return { x: dx * along, y: dy * deep }; };
  const tp = toward(prev), tn = toward(next), p1 = { x: c.x + tp.x, y: c.y + tp.y }, p2 = { x: c.x + tn.x, y: c.y + tn.y };
  const mid = s.kind === 'notch' ? [p1, { x: c.x + tp.x + tn.x, y: c.y + tp.y + tn.y }, p2] : [p1, p2];
  const pts = [...rect.slice(0, k), ...mid, ...rect.slice(k + 1)];
  return { pts, w: front, d: D, area: polygonAreaFt(pts), ...(s.kind === 'notch' ? { notch: { corner: s.corner, w: s.w, d: s.d } } : {}) };
}

// The margin each edge keeps, from the way it faces: [front, left, rear, right] margins in.
// Local frame: the road is at y = 0 (the front faces -y), the left side is at the far x (it faces +x).
export function edgeSetbacks(pts: LPt[], m: { front: number; left: number; rear: number; right: number }): number[] {
  const ccw = signedArea(pts) > 0;
  return pts.map((a, k) => {
    const b = pts[(k + 1) % pts.length], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = ccw ? { x: (b.y - a.y) / len, y: -(b.x - a.x) / len } : { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }; // outward
    if (Math.abs(Math.abs(n.x) - Math.abs(n.y)) < 1e-6) return Math.max(n.y < 0 ? m.front : m.rear, n.x > 0 ? m.left : m.right); // a 45° splay keeps the larger
    return Math.abs(n.y) > Math.abs(n.x) ? (n.y < 0 ? m.front : m.rear) : (n.x > 0 ? m.left : m.right);
  });
}

// What is left to build on inside the margins, and the largest rectangle square to the road in it. A notched plot's
// buildable area is the rectangle inside the outer margins less the notch grown by the margins of its two inner edges
// (measured square to them, so the inner corner stays square); every other outline is convex and is moved in edge by edge.
export function buildArea(o: Outline, m: { front: number; left: number; rear: number; right: number }): { inset: LPt[]; rect: LRect | null } {
  if (!o.notch) { const inset = insetPolygon(o.pts, edgeSetbacks(o.pts, m)); return { inset, rect: largestRect(inset) }; }
  const { corner, w, d } = o.notch, W = o.w, D = o.d;
  const x0 = m.right, x1 = W - m.left, y0 = m.front, y1 = D - m.rear;
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return { inset: [], rect: null };
  const front = corner.startsWith('front'), left = corner.endsWith('left');
  // The notch grown by the margins of its inner edges: the inner side edge faces the way the notch's outer side does, the
  // inner cross edge faces the way its front or rear does.
  const nx = left ? W - w - m.left : w + m.right, ny = front ? d + m.front : D - d - m.rear;
  // Part of the rectangle clear of the grown notch, across (cx) and in depth (cy).
  const cxLo = left ? x0 : Math.max(x0, nx), cxHi = left ? Math.min(x1, nx) : x1, cyLo = front ? Math.max(y0, ny) : y0, cyHi = front ? y1 : Math.min(y1, ny);
  const full: LRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  // The grown notch misses the rectangle: the whole rectangle is free.
  if ((left ? nx >= x1 : nx <= x0) || (front ? ny <= y0 : ny >= y1)) return { inset: rectPts(full), rect: full };
  const wide: LRect | null = cyHi - cyLo > 0 ? { x: x0, y: cyLo, w: x1 - x0, h: cyHi - cyLo } : null; // full width, short of the notch
  const deepR: LRect | null = cxHi - cxLo > 0 ? { x: cxLo, y: y0, w: cxHi - cxLo, h: y1 - y0 } : null; // full depth, beside the notch
  const pick = [wide, deepR].filter((r): r is LRect => !!r).sort((p, q) => q.w * q.h - p.w * p.h || p.y - q.y);
  // Nearest the road among the two when within 2% (as largestRect does).
  const best = pick.length > 1 && pick[1].w * pick[1].h >= pick[0].w * pick[0].h * 0.98 && pick[1].y < pick[0].y ? pick[1] : pick[0] ?? null;
  // The L outline: the rectangle's corners with the corner at the notch replaced by three points.
  const rc = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], names: PlotCorner[] = ['front-right', 'front-left', 'rear-left', 'rear-right'], k = names.indexOf(corner);
  const cx = left ? x1 : x0, cy = front ? y0 : y1, ix = Math.max(x0, Math.min(x1, nx)), iy = Math.max(y0, Math.min(y1, ny));
  const atPrev = k % 2 === 0 ? { x: cx, y: iy } : { x: ix, y: cy }, atNext = k % 2 === 0 ? { x: ix, y: cy } : { x: cx, y: iy };
  const inset = [...rc.slice(0, k), atPrev, { x: ix, y: iy }, atNext, ...rc.slice(k + 1)].filter((p, j, a) => j === 0 || Math.hypot(p.x - a[j - 1].x, p.y - a[j - 1].y) > 1e-9);
  return { inset, rect: best };
}
const rectPts = (r: LRect): LPt[] => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];

// The outline with each edge moved in by its own distance (front, left side, rear, right side for a plot outline).
export function insetPolygon(pts: LPt[], d: number[]): LPt[] {
  const ccw = signedArea(pts) > 0;
  let poly = pts.slice();
  for (let k = 0; k < pts.length && poly.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9) continue;
    // Inward normal; keep the side of the moved edge line that faces into the plot.
    const n = ccw ? { x: -(b.y - a.y) / len, y: (b.x - a.x) / len } : { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
    const o = { x: a.x + n.x * (d[k] ?? 0), y: a.y + n.y * (d[k] ?? 0) }, side = (p: LPt) => (p.x - o.x) * n.x + (p.y - o.y) * n.y;
    const out: LPt[] = [];
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j], q = poly[(j + 1) % poly.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); }
    }
    poly = out;
  }
  return poly.length >= 3 && polygonAreaFt(poly) > 1e-6 ? poly : [];
}

// Across a convex outline at depth y: the stretch [lo, hi] inside it, or null.
function span(poly: LPt[], y: number): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    if ((a.y - y) * (b.y - y) > 0) continue;
    if (Math.abs(a.y - b.y) < 1e-9) { lo = Math.min(lo, a.x, b.x); hi = Math.max(hi, a.x, b.x); continue; }
    const x = a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
    lo = Math.min(lo, x); hi = Math.max(hi, x);
  }
  return lo <= hi ? [lo, hi] : null;
}

// The largest rectangle square to the road inside a convex outline, searched on a 3-inch grid of front and back lines.
// Among rectangles within 2% of the largest, the one nearest the road wins (a house set back from the front margin wastes
// the front of the plot). For a convex outline the stretch free across a band is the overlap of the stretches at its two
// edges, so each candidate costs two lookups.
export function largestRect(poly: LPt[], step = 0.25): LRect | null {
  if (poly.length < 3) return null;
  const y0 = Math.min(...poly.map(p => p.y)), y1 = Math.max(...poly.map(p => p.y)), ys: number[] = [];
  for (let y = y0; y < y1 - 1e-9; y += step) ys.push(y);
  ys.push(y1);
  const spans = ys.map(y => span(poly, y));
  const cands: LRect[] = [];
  let best = 0;
  for (let a = 0; a < ys.length; a++) {
    const sa = spans[a]; if (!sa) continue;
    for (let b = a + 1; b < ys.length; b++) {
      const sb = spans[b]; if (!sb) continue;
      const lo = Math.max(sa[0], sb[0]), hi = Math.min(sa[1], sb[1]), area = (hi - lo) * (ys[b] - ys[a]);
      if (hi - lo <= 0 || area < best * 0.98) continue;
      best = Math.max(best, area);
      cands.push({ x: lo, y: ys[a], w: hi - lo, h: ys[b] - ys[a] });
    }
  }
  const good = cands.filter(c => c.w * c.h >= best * 0.98 - 1e-9);
  good.sort((p, q) => p.y - q.y || q.w * q.h - p.w * p.h);
  return good[0] ?? null;
}
