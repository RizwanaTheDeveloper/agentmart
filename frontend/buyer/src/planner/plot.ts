// Irregular (four-sided) plots, described the way a sale deed gives them: the frontage on the road, the rear width and the
// two side lengths, with one front corner square to the road. The setbacks move each boundary in (the front margin from the
// road edge, the side margins from the slanting sides, measured square to them), and the house goes in the largest
// rectangle, square to the road, that fits in what is left.
// Local frame, the engine's: x across the frontage from the right-hand corner as seen from inside the plot looking at the
// road (the side the right margin is on), y inwards from the road. Feet.

export type PlotShape = { rear: number; left: number; right: number; square?: 'left' | 'right' };
export type LPt = { x: number; y: number };
export type LRect = { x: number; y: number; w: number; h: number };
// pts: front-right, front-left, rear-left, rear-right, moved so the outline starts at x = 0. w, d: its extent.
export type Outline = { pts: LPt[]; w: number; d: number; area: number };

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
