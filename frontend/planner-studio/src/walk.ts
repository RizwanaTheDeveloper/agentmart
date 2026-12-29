// Walking through the house in 3D at eye level: the walls of a floor stop the walker, its doorways let them through, and
// the stairs carry them from floor to floor.
// Pure geometry (no three.js), so it can be tested. Plan units are centimetres.
import { floorWalls, isWalled, polygonArea, pointInPolygon, projectOnSegment, type DocFloor, type PlanDoc, type Pt } from '../../buyer/src/planner/model.ts';
import { roomStairs, type StairPlan } from '../../buyer/src/planner/stairs.ts';

export type Blocker = { a: Pt; b: Pt; r: number }; // a wall piece and half its thickness
export const WALKER = 20; // the walker's radius

function distToSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

// The floor's walls, broken at every door (a doorway is open to walk through; windows are not).
export function walkBlockers(f: DocFloor): Blocker[] {
  const out: Blocker[] = [];
  for (const s of floorWalls(f)) {
    const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    if (len < 1) continue;
    const cuts = f.openings.filter(o => o.kind === 'door').map(o => ({ o, q: projectOnSegment(o, s.a, s.b) })).filter(c => c.q.d < 3)
      .map(c => [c.q.t * len - c.o.width / 2, c.q.t * len + c.o.width / 2] as [number, number]).sort((p, q) => p[0] - q[0]);
    const at = (t: number): Pt => ({ x: s.a.x + (s.b.x - s.a.x) * t / len, y: s.a.y + (s.b.y - s.a.y) * t / len });
    let from = 0;
    for (const [lo, hi] of cuts) { if (lo > from) out.push({ a: at(from), b: at(Math.min(lo, len)), r: s.t / 2 }); from = Math.max(from, hi); }
    if (from < len) out.push({ a: at(from), b: s.b, r: s.t / 2 });
  }
  return out;
}

// How far the walker standing at p is from touching a wall (negative: touching it).
export function clearance(bl: Blocker[], p: Pt, radius = WALKER) {
  return bl.reduce((m, w) => Math.min(m, distToSeg(p, w.a, w.b) - w.r - radius), Infinity);
}

// One step from `from` towards `to`: the whole step if it is clear, else the part along one axis that is (sliding along the
// wall), else no move. A walker already touching a wall may always step away from it.
export function walkMove(bl: Blocker[], from: Pt, to: Pt, radius = WALKER): Pt {
  const now = clearance(bl, from, radius), ok = (p: Pt) => { const c = clearance(bl, p, radius); return c >= 0 || c > now; };
  if (ok(to)) return to;
  const sx = { x: to.x, y: from.y }, sy = { x: from.x, y: to.y };
  if (ok(sx)) return sx;
  if (ok(sy)) return sy;
  return from;
}

// Where a walk starts on a floor: just inside the main door looking into the house, or else in the middle of the floor's
// biggest room. yaw: the plan angle looked along (0 = east, 90° = south), in radians.
export function walkStart(f: DocFloor): { p: Pt; yaw: number } {
  const rooms = f.rooms.filter(isWalled), inside = (p: Pt) => rooms.some(r => pointInPolygon(p, r.pts));
  const main = f.openings.find(o => o.kind === 'door' && o.style === 'main');
  if (main) {
    const a = main.angle * Math.PI / 180, n = { x: -Math.sin(a), y: Math.cos(a) };
    for (const s of [1, -1]) { const p = { x: main.x + n.x * s * 90, y: main.y + n.y * s * 90 }; if (inside(p)) return { p, yaw: Math.atan2(n.y * s, n.x * s) }; }
  }
  const big = rooms.filter(r => r.kind !== 'stairs').sort((p, q) => polygonArea(q.pts) - polygonArea(p.pts))[0] ?? rooms[0];
  if (!big) return { p: { x: 0, y: 0 }, yaw: 0 };
  const c = big.pts.reduce((m, p) => ({ x: m.x + p.x / big.pts.length, y: m.y + p.y / big.pts.length }), { x: 0, y: 0 });
  return { p: c, yaw: -Math.PI / 2 };
}

// ---- Walking between floors ----
// What the walker can stand on: each floor's slab where a walled room is (open over the stair well cut for the stair coming
// up from below) and the treads and landing of every stair. A step goes to the surface nearest the walker's height and
// within one stride up or down (MAX_STEP), so flights are climbed riser by riser while the side of a flight, or the edge
// of a stair well, stops them. A tread low enough to stand in the way (under HEADROOM) covers the slab beneath it.
export const MAX_STEP = 25, HEADROOM = 200;
export type WalkWorld = { levels: number[]; blockers: Blocker[][]; walled: Pt[][][]; wells: Pt[][][]; stairs: { floor: number; sp: StairPlan }[] };
export type Walker = { p: Pt; z: number; floor: number }; // z: height above the ground floor's surface (cm)

export function walkWorld(doc: PlanDoc): WalkWorld {
  const levels: number[] = [];
  let at = 0;
  for (const f of doc.floors) { levels.push(at); at += f.height; }
  const stairs = doc.floors.flatMap((f, k) => f.rooms.filter(r => r.kind === 'stairs').map(r => roomStairs(doc, k, r)).filter((sp): sp is StairPlan => !!sp).map(sp => ({ floor: k, sp })));
  return {
    levels, stairs,
    blockers: doc.floors.map(walkBlockers),
    walled: doc.floors.map((f, k) => f.rooms.filter(r => isWalled(r) || k > 0).map(r => r.pts)), // balconies and terraces upstairs can be walked on
    wells: doc.floors.map((_, k) => stairs.filter(s => s.floor === k - 1).map(s => s.sp.well)),
  };
}

const inRect = (p: Pt, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x - 1e-6 && p.x <= r.x + r.w + 1e-6 && p.y >= r.y - 1e-6 && p.y <= r.y + r.h + 1e-6;

// Every surface at p: its height above the ground floor and the floor whose walls are around it.
export function surfacesAt(w: WalkWorld, p: Pt): { z: number; floor: number }[] {
  const out: { z: number; floor: number }[] = [];
  w.levels.forEach((lv, j) => {
    let covered = false;
    for (const s of w.stairs) {
      if (s.floor !== j) continue;
      for (const st of s.sp.landing ? [...s.sp.steps, s.sp.landing] : s.sp.steps) if (inRect(p, st)) { out.push({ z: lv + st.top, floor: j }); if (st.top <= HEADROOM) covered = true; }
    }
    if (!covered && w.walled[j].some(pts => pointInPolygon(p, pts)) && !w.wells[j].some(pts => pointInPolygon(p, pts))) out.push({ z: lv, floor: j });
  });
  return out;
}

// One step towards `to`, sliding along a wall when the straight step is blocked; the walker's height and floor follow the
// surface stepped onto.
export function walkStep(w: WalkWorld, from: Walker, to: Pt, radius = WALKER): Walker {
  const bl = w.blockers[from.floor] ?? [], now = clearance(bl, from.p, radius);
  const at = (q: Pt): Walker | null => {
    const c = clearance(bl, q, radius);
    if (!(c >= 0 || c > now)) return null;
    const s = surfacesAt(w, q).filter(x => Math.abs(x.z - from.z) <= MAX_STEP).sort((a, b) => Math.abs(a.z - from.z) - Math.abs(b.z - from.z))[0];
    return s ? { p: q, z: s.z, floor: s.floor } : null;
  };
  return at(to) ?? at({ x: to.x, y: from.p.y }) ?? at({ x: from.p.x, y: to.y }) ?? from;
}
