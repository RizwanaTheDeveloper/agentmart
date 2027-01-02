// Stairs outside the house, from the ground to the roof terrace. They stand in the open margin against an outer wall and are
// worked out from the plan document, so the 2D plan, the editor and the 3D view always show the same flights.
// Straight: one run along the wall with landings, about 3 ft wide. Dog-leg: two flights side by side, about 6 ft wide and
// short, stacked storey over storey. Never on the road side, across a door, or where the top does not meet the roof.
// Plan units are centimetres; heights are measured from the ground, which is PLINTH below the ground floor.
import { bounds, dist, floorWalls, isWalled, pointInPolygon, rectPts, type PlanDoc, type Pt, type Side } from './model.ts';

export const PLINTH = 45; // the ground floor stands 1½ ft above the ground
export type OutsideRect = { x: number; y: number; w: number; h: number };
// storey: the floor the piece is beside. top: height of its surface above the ground.
export type OutsidePiece = OutsideRect & { top: number; storey: number };
export type OutsideRail = { a: Pt; b: Pt; za: number; zb: number; storey: number };
export type OutsideStairs = {
  kind: 'straight' | 'dogleg'; side: Side; rect: OutsideRect; width: number; rise: number; risers: number; tread: number; height: number;
  steps: OutsidePiece[]; landings: OutsidePiece[]; rails: OutsideRail[];
  ups: Pt[][]; // the walking line of each storey, for the 2D arrows
  gate: { a: Pt; b: Pt }; // the opening in the roof parapet, along the wall's outer face
};

const RISE = 18, TREADS = [27, 25, 24], MIN_TREAD = 24, GAP = 10, MID = 80, TOP = 90, FOOT = 70, PASSAGE = 60;
const WALL_CLEAR = 8; // half the compound wall, which stands on the plot's edge
const WIDEST = 100, NARROWEST = 75;

// The risers of each storey's two flights.
type Flights = { h: number; r1: number; r2: number; rise: number }[];
const flightsOf = (heights: number[]): Flights => heights.map((floor, k) => { const h = floor + (k ? 0 : PLINTH), n = Math.max(4, Math.ceil(h / RISE - 1e-6)), r1 = Math.ceil(n / 2); return { h, r1, r2: n - r1, rise: h / n }; });
const straightLength = (fl: Flights, tread: number) => fl.reduce((n, f) => n + (f.r1 + f.r2 - 2) * tread + MID + TOP, 0);
const doglegLength = (fl: Flights, tread: number) => TOP + Math.max(...fl.flatMap(f => [f.r1, f.r2])) * tread - tread + MID;

// What a margin needs to hold the stairs of a home with these floor heights (cm): its width, and the length along the wall.
export function outsideStairNeeds(heights: number[]) {
  const fl = flightsOf(heights);
  return { straight: { width: 91.44, length: straightLength(fl, MIN_TREAD), foot: FOOT }, dogleg: { width: 182.88, length: doglegLength(fl, MIN_TREAD), foot: 0 }, passage: PASSAGE };
}

// The stair in its own frame: u along the wall from the foot, v out from the wall.
type Local = { u0: number; u1: number; v0: number; v1: number; top: number; storey: number };
type Line = { u0: number; v0: number; u1: number; v1: number; za: number; zb: number; storey: number };
type Shape = { kind: OutsideStairs['kind']; length: number; across: number; width: number; tread: number; steps: Local[]; landings: Local[]; rails: Line[]; ups: [number, number][][]; gate: [number, number] };

function straight(fl: Flights, tread: number, w: number): Shape {
  const steps: Local[] = [], landings: Local[] = [], rails: Line[] = [], ups: Shape['ups'] = [];
  let u = 0, z = 0;
  fl.forEach((f, storey) => {
    const from = u;
    for (const [risers, land] of [[f.r1, MID], [f.r2, TOP]] as const) {
      const u0 = u, z0 = z;
      for (let k = 1; k < risers; k++) { steps.push({ u0: u, u1: u + tread, v0: 0, v1: w, top: z0 + k * f.rise, storey }); u += tread; }
      z = z0 + risers * f.rise;
      rails.push({ u0, v0: w, u1: u, v1: w, za: z0 + f.rise, zb: z, storey }, { u0: u, v0: w, u1: u + land, v1: w, za: z, zb: z, storey });
      landings.push({ u0: u, u1: u + land, v0: 0, v1: w, top: z, storey }); u += land;
    }
    ups.push([[from + tread / 2, w / 2], [u - TOP / 2, w / 2]]);
  });
  rails.push({ u0: u, v0: 0, u1: u, v1: w, za: z, zb: z, storey: fl.length - 1 });
  return { kind: 'straight', length: u, across: w, width: w, tread, steps, landings, rails, ups, gate: [u - TOP + 5, u - 5] };
}

function dogleg(fl: Flights, tread: number, w: number): Shape {
  const steps: Local[] = [], landings: Local[] = [], rails: Line[] = [], ups: Shape['ups'] = [], W = 2 * w + GAP, B = w + GAP;
  const length = doglegLength(fl, tread), far = length - MID;
  let z = 0;
  fl.forEach((f, storey) => {
    // Up beside the wall to the far landing, and back on the outer side to the landing at this storey's top.
    const s1 = far - (f.r1 - 1) * tread, s2 = far - (f.r2 - 1) * tread, zl = z + f.r1 * f.rise, top = z + f.h, next = fl[storey + 1];
    for (let k = 1; k < f.r1; k++) steps.push({ u0: s1 + (k - 1) * tread, u1: s1 + k * tread, v0: 0, v1: w, top: z + k * f.rise, storey });
    for (let k = 1; k < f.r2; k++) steps.push({ u0: far - k * tread, u1: far - (k - 1) * tread, v0: B, v1: W, top: zl + k * f.rise, storey });
    landings.push({ u0: far, u1: length, v0: 0, v1: W, top: zl, storey });
    const s3 = next ? far - (next.r1 - 1) * tread : TOP; // where the flight above starts
    landings.push({ u0: 0, u1: TOP, v0: 0, v1: W, top, storey });
    if (s2 > TOP + 0.5) landings.push({ u0: TOP, u1: s2, v0: B, v1: W, top, storey });
    if (s3 > TOP + 0.5) landings.push({ u0: TOP, u1: s3, v0: 0, v1: w, top, storey });
    rails.push({ u0: s1, v0: w, u1: far, v1: w, za: z + f.rise, zb: zl, storey }, { u0: far, v0: W, u1: s2, v1: W, za: zl, zb: top, storey }, { u0: far, v0: B, u1: s2, v1: B, za: zl, zb: top, storey },
      { u0: length, v0: 0, u1: length, v1: W, za: zl, zb: zl, storey }, { u0: far, v0: W, u1: length, v1: W, za: zl, zb: zl, storey }, // round the far landing
      { u0: 0, v0: W, u1: s2, v1: W, za: top, zb: top, storey }, { u0: 0, v0: 0, u1: 0, v1: W, za: top, zb: top, storey }); // round the landing at the top
    if (!next) rails.push({ u0: TOP, v0: 0, u1: TOP, v1: B, za: top, zb: top, storey });
    ups.push([[s1 + tread / 2, w / 2], [far + MID / 2, w / 2], [far + MID / 2, B + w / 2], [s2 - 10, B + w / 2]]);
    z = top;
  });
  return { kind: 'dogleg', length, across: W, width: w, tread, steps, landings, rails, ups, gate: [5, TOP - 5] };
}

const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };
// Whether a rectangle lies inside the plot: its corners do, and no corner of the plot is inside it.
function inPlot(doc: PlanDoc, r: OutsideRect) {
  const { w, h, pts } = doc.plot, E = 0.5;
  if (r.x < -E || r.y < -E || r.x + r.w > w + E || r.y + r.h > h + E) return false;
  if (!pts) return true;
  const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }, pull = (p: Pt) => ({ x: p.x + Math.sign(c.x - p.x) * E, y: p.y + Math.sign(c.y - p.y) * E });
  return rectPts(r.x, r.y, r.w, r.h).every(p => pointInPolygon(pull(p), pts)) && !pts.some(p => p.x > r.x + E && p.x < r.x + r.w - E && p.y > r.y + E && p.y < r.y + r.h - E);
}
const meets = (a: OutsideRect, b: OutsideRect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

// The best place for outside stairs, or null when the plan has none (doc.outsideStairs is not set) or no wall has the room.
export function outsideStairs(doc: PlanDoc): OutsideStairs | null {
  if (!doc.outsideStairs) return null;
  const walls = doc.floors.map(f => floorWalls(f)), last = doc.floors.length - 1, ground = doc.floors[0], roof = doc.floors[last];
  // The building's outer faces. Lawns and pools on the ground are not part of it; porches and balconies are.
  const faces = { N: Infinity, W: Infinity, S: -Infinity, E: -Infinity };
  doc.floors.forEach((f, k) => f.rooms.forEach(r => {
    if (k === 0 && r.outdoor && (r.kind === 'garden' || r.kind === 'pool')) return;
    const b = bounds(r.pts), t = isWalled(r) ? f.ext / 2 : 0;
    faces.N = Math.min(faces.N, b.y - t); faces.S = Math.max(faces.S, b.y + b.h + t); faces.W = Math.min(faces.W, b.x - t); faces.E = Math.max(faces.E, b.x + b.w + t);
  }));
  if (!Number.isFinite(faces.N) || !roof.rooms.some(isWalled)) return null;

  const { plot } = doc, road = plot.road, fl = flightsOf(doc.floors.map(f => f.height)), levels: number[] = [];
  doc.floors.reduce((z, f) => { levels.push(z); return z + f.height; }, PLINTH);
  const space = { N: faces.N, W: faces.W, S: plot.h - faces.S, E: plot.w - faces.E };
  const pools = ground.rooms.filter(r => r.outdoor && r.kind === 'pool').map(r => bounds(r.pts)), lawns = ground.rooms.filter(r => r.outdoor && r.kind === 'garden').map(r => bounds(r.pts));
  // Trees and garden furniture in the way: only what stands outside the building.
  const pieces = ground.items.filter(it => it.x < faces.W || it.x > faces.E || it.y < faces.N || it.y > faces.S).map(it => { const s = Math.max(it.w, it.d); return { x: it.x - s / 2, y: it.y - s / 2, w: s, h: s }; });
  const shapes = new Map<string, Shape>();
  const shapeFor = (kind: OutsideStairs['kind'], tread: number, w: number) => { const key = `${kind}${tread}/${w}`, had = shapes.get(key); if (had) return had; const s = (kind === 'straight' ? straight : dogleg)(fl, tread, w); shapes.set(key, s); return s; };

  let best: { cost: number; side: Side; s: Shape; foot: number; dir: 1 | -1 } | null = null;
  for (const side of ['S', 'W', 'N', 'E'] as Side[]) {
    if (side === road || space[side] < NARROWEST + WALL_CLEAR) continue;
    const flat = side === 'N' || side === 'S', out = side === 'S' || side === 'E' ? 1 : -1, face = faces[side];
    const [lowSide, highSide]: [Side, Side] = flat ? ['W', 'E'] : ['N', 'S'];
    // Beside the house the foot is at the road end. Behind it, the foot is at a corner that can be walked to from the front.
    const dirs: (1 | -1)[] = side === OPPOSITE[road] ? [...(space[lowSide] >= PASSAGE ? [1 as const] : []), ...(space[highSide] >= PASSAGE ? [-1 as const] : [])] : [road === lowSide ? 1 : -1];
    // Doors, windows and the top floor's wall along this face, as stretches along it.
    const along = (p: Pt) => flat ? p.x : p.y, off = (p: Pt) => Math.abs((flat ? p.y : p.x) - face);
    const openings = doc.floors.flatMap((f, k) => f.openings.filter(o => off(o) <= f.ext + 3 && Math.abs(Math.sin(o.angle * Math.PI / 180)) < 0.5 === flat)
      .map(o => ({ door: o.kind === 'door', lo: along(o) - o.width / 2, hi: along(o) + o.width / 2, z0: levels[k] + (o.kind === 'door' ? 0 : o.sill ?? 90), z1: levels[k] + (o.kind === 'door' ? 0 : o.sill ?? 90) + o.height })));
    const wells = roof.rooms.filter(r => r.kind === 'stairs').map(r => { const b = bounds(r.pts); return flat ? [b.x, b.x + b.w] : [b.y, b.y + b.h]; });
    const tops = walls[last].filter(q => q.ext && !q.manual && off(q.a) <= roof.ext / 2 + 3 && off(q.b) <= roof.ext / 2 + 3).map(q => [Math.min(along(q.a), along(q.b)), Math.max(along(q.a), along(q.b))]);
    if (!tops.length) continue;
    const size = flat ? plot.w : plot.h;
    for (const kind of ['straight', 'dogleg'] as const) for (const [n, tread] of TREADS.entries()) {
      const room = space[side] - WALL_CLEAR, w = Math.floor(Math.min(WIDEST, kind === 'straight' ? room : (room - GAP) / 2) * 2) / 2;
      if (w < NARROWEST) continue;
      for (let width = w; width >= NARROWEST; width -= 5) {
        const s = shapeFor(kind, tread, width), ahead = kind === 'straight' ? FOOT : 0;
        let found = false;
        for (const dir of dirs) for (let foot = dir > 0 ? ahead : size - ahead; dir > 0 ? foot + s.length <= size + 0.5 : foot - s.length >= -0.5; foot += dir * 15) {
          const at = (u: number) => foot + dir * u, span = (a: number, b: number) => { const p = at(a), q = at(b); return [Math.min(p, q), Math.max(p, q)]; };
          const box = (a: number, b: number, v: number): OutsideRect => { const [lo, hi] = span(a, b), c0 = out > 0 ? face : face - v; return flat ? { x: lo, y: c0, w: hi - lo, h: v } : { x: c0, y: lo, w: v, h: hi - lo }; };
          const [g0, g1] = span(...s.gate);
          if (!tops.some(([lo, hi]) => lo <= g0 - 1 && hi >= g1 + 1) || wells.some(([lo, hi]) => lo < g1 && hi > g0)) continue; // steps off onto the roof, clear of the stair headroom there
          const whole = box(-ahead, s.length, s.across), [lo, hi] = span(-ahead, s.length);
          if (openings.some(o => o.door && o.lo < hi && o.hi > lo) || !inPlot(doc, box(-ahead, s.length, s.across + WALL_CLEAR)) || pools.some(p => meets(p, whole)) || pieces.some(p => meets(p, whole))) continue;
          found = true;
          // Better: fewer windows behind the flights, a wider and gentler stair, and away from the north-east.
          let cost = n * 4 + (WIDEST - width) * 0.3 + (lawns.some(p => meets(p, whole)) ? 30 : 0) + (side === 'N' || side === 'E' ? 15 : 0);
          const mid = (lo + hi) / 2 / size; if ((side === 'N' && mid > 2 / 3) || (side === 'E' && mid < 1 / 3)) cost += 60;
          for (const o of openings) if (!o.door) for (const q of [...s.steps, ...s.landings]) {
            if (q.v0 > 1 || q.top <= o.z0 || q.top - 33 >= o.z1) continue;
            const [a, b] = span(q.u0, q.u1); cost += Math.max(0, Math.min(b, o.hi) - Math.max(a, o.lo));
          }
          if (!best || cost < best.cost - 1e-6) best = { cost, side, s, foot, dir };
        }
        if (found) break; // narrower only where the full width has no place
      }
    }
  }
  if (!best) return null;
  const { side, s, foot, dir } = best, flat = side === 'N' || side === 'S', out = side === 'S' || side === 'E' ? 1 : -1;
  const pt = (u: number, v: number): Pt => { const a = foot + dir * u, c = faces[side] + out * v; return flat ? { x: a, y: c } : { x: c, y: a }; };
  const rect = (u0: number, u1: number, v0: number, v1: number): OutsideRect => { const p = pt(u0, v0), q = pt(u1, v1); return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) }; };
  const piece = (q: Local): OutsidePiece => ({ ...rect(q.u0, q.u1, q.v0, q.v1), top: q.top, storey: q.storey });
  return {
    kind: s.kind, side, rect: rect(0, s.length, 0, s.across), width: s.width, tread: s.tread, rise: Math.max(...fl.map(f => f.rise)), risers: fl.reduce((n, f) => n + f.r1 + f.r2, 0), height: fl.reduce((n, f) => n + f.h, 0),
    steps: s.steps.map(piece), landings: s.landings.map(piece),
    rails: s.rails.map(r => ({ a: pt(r.u0, r.v0), b: pt(r.u1, r.v1), za: r.za, zb: r.zb, storey: r.storey })).filter(r => dist(r.a, r.b) > 1),
    ups: s.ups.map(line => line.map(([u, v]) => pt(u, v))), gate: { a: pt(s.gate[0], 0), b: pt(s.gate[1], 0) },
  };
}
