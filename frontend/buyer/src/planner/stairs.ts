// Stair geometry for a stair room, shared by the 2D plan and the 3D view so both show the same flights.
// A room wide enough for two flights (1.5 m and more) gets the usual Indian dog-leg stair: flight 1 up one half, a half
// landing across the far end, flight 2 back down the other half, arriving next to where flight 1 starts. A narrow room gets
// one straight flight with an arrival landing at the top. Risers stay at or under 19 cm; treads are 22–30 cm when the room
// is long enough (steep marks a room too short for that, so the plan can say so). Plan units are centimetres.
import { bounds, roomClear, type DocFloor, type DocRoom, type PlanDoc, type Pt } from './model.ts';

export type StairRect = { x: number; y: number; w: number; h: number };
// top: height of the tread (or landing) surface above the floor the stair starts from.
export type StairStep = StairRect & { top: number; flight: 1 | 2 };
// A handrail along a flight's open edge: plan points a → b with the nosing heights there (the rail runs 90 cm above).
export type StairRail = { a: Pt; b: Pt; za: number; zb: number };
export type StairPlan = {
  kind: 'dogleg' | 'straight'; risers: number; rise: number; tread: number; steep: boolean; width: number;
  steps: StairStep[]; landing: (StairRect & { top: number }) | null;
  well: Pt[]; // the opening this stair needs in the floor above (the room less the arrival strip)
  arrival: StairRect | null; // where the top flight lands on the floor above, inside the room
  up: Pt[]; // the walking line, from the first step to the top, for the 2D arrow
  rails: StairRail[];
};

export const MAX_RISE = 19, IDEAL_RISE = 17.5, MIN_TREAD = 22, MAX_TREAD = 30, DOGLEG_MIN = 150;
const GAP = 10; // between the two flights (the rail or a thin wall)

// rect: the clear area of the room inside its walls. height: floor to floor. door: where the room is entered (the first step
// goes on the end and the half nearest to it); without one the stair starts at the west or north end.
export function stairPlan(rect: StairRect, height: number, door?: Pt): StairPlan {
  const alongX = rect.w >= rect.h, L = alongX ? rect.w : rect.h, W = alongX ? rect.h : rect.w;
  const du = door ? (alongX ? door.x - rect.x : door.y - rect.y) : 0, dv = door ? (alongX ? door.y - rect.y : door.x - rect.x) : 0;
  const flipU = du > L / 2, flipV = dv > W / 2;
  // Local frame: u along the run from the entry end, v across from the side flight 1 is on.
  const pt = (u: number, v: number): Pt => {
    const a = flipU ? L - u : u, b = flipV ? W - v : v;
    return alongX ? { x: rect.x + a, y: rect.y + b } : { x: rect.x + b, y: rect.y + a };
  };
  const box = (u0: number, u1: number, v0: number, v1: number): StairRect => {
    const p = pt(u0, v0), q = pt(u1, v1), x = Math.min(p.x, q.x), y = Math.min(p.y, q.y);
    return { x, y, w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
  };
  const n = Math.max(2, Math.ceil(height / MAX_RISE), Math.round(height / IDEAL_RISE)), rise = height / n;
  const steps: StairStep[] = [], rails: StairRail[] = [];

  if (W < DOGLEG_MIN) {
    // One straight flight; the last riser lands on an arrival landing at the far end.
    const t = n - 1, arrive = Math.min(100, Math.max(60, L - t * MIN_TREAD));
    const room = (L - arrive) / t, tread = Math.min(MAX_TREAD, room), end = t * tread;
    for (let k = 0; k < t; k++) steps.push({ ...box(k * tread, (k + 1) * tread, 0, W), top: (k + 1) * rise, flight: 1 });
    rails.push({ a: pt(0, W), b: pt(end, W), za: rise, zb: height });
    return {
      kind: 'straight', risers: n, rise, tread, steep: room < MIN_TREAD - 1e-9, width: W, steps, landing: null,
      well: [pt(0, 0), pt(end, 0), pt(end, W), pt(0, W)], arrival: box(end, L, 0, W),
      up: [pt(tread / 2, W / 2), pt(end + Math.min(40, (L - end) / 2), W / 2)], rails,
    };
  }

  const r1 = Math.ceil(n / 2), r2 = n - r1, t1 = r1 - 1, t2 = r2 - 1, fw = (W - GAP) / 2;
  // The half landing is as deep as a flight is wide (75–110 cm); it gives way, down to 75, before treads drop below 22 cm.
  // Flight 2 stops at least 30 cm short of the entry end, so there is a strip to step off onto upstairs.
  let land = Math.max(75, Math.min(110, fw));
  const fit = (lm: number) => Math.min((L - lm) / Math.max(1, t1), t2 > 0 ? (L - lm - 30) / t2 : Infinity);
  if (fit(land) < MIN_TREAD) land = Math.max(75, Math.min(land, L - MIN_TREAD * t1, L - 30 - MIN_TREAD * t2));
  const room = fit(land), tread = Math.min(MAX_TREAD, room), uLand = L - land, s1 = uLand - t1 * tread, s2 = uLand - t2 * tread;
  for (let k = 0; k < t1; k++) steps.push({ ...box(s1 + k * tread, s1 + (k + 1) * tread, 0, fw), top: (k + 1) * rise, flight: 1 });
  for (let k = 0; k < t2; k++) steps.push({ ...box(uLand - (k + 1) * tread, uLand - k * tread, W - fw, W), top: (r1 + 1 + k) * rise, flight: 2 });
  const zl = r1 * rise;
  rails.push({ a: pt(s1, fw), b: pt(uLand, fw), za: rise, zb: zl }, { a: pt(uLand, fw), b: pt(uLand, W - fw), za: zl, zb: zl }, { a: pt(uLand, W - fw), b: pt(s2, W - fw), za: zl, zb: height });
  const arrival = s2 > 1 ? box(0, s2, W - fw, W) : null;
  return {
    kind: 'dogleg', risers: n, rise, tread, steep: room < MIN_TREAD - 1e-9, width: fw, steps,
    landing: { ...box(uLand, L, 0, W), top: zl },
    well: arrival ? [pt(0, 0), pt(L, 0), pt(L, W), pt(s2, W), pt(s2, W - fw), pt(0, W - fw)] : [pt(0, 0), pt(L, 0), pt(L, W), pt(0, W)],
    arrival,
    up: [pt(s1 + tread / 2, fw / 2), pt(uLand + land / 2, fw / 2), pt(uLand + land / 2, W - fw / 2), pt(Math.max(s2 - 10, 5), W - fw / 2)],
    rails,
  };
}

const overlapping = (a: StairRect, b: StairRect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

// The door into a room: a door opening on (or within 30 cm of) its outline.
export function roomDoor(f: DocFloor, r: DocRoom): Pt | undefined {
  const b = bounds(r.pts), m = 30;
  const near = (p: Pt) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m &&
    Math.min(Math.abs(p.x - b.x), Math.abs(p.x - b.x - b.w), Math.abs(p.y - b.y), Math.abs(p.y - b.y - b.h)) <= m;
  const d = f.openings.find(o => o.kind === 'door' && near(o));
  return d ? { x: d.x, y: d.y } : undefined;
}

// The stair in a stair room of floor k, rising to the floor above (or the roof terrace from the top floor). Every floor's
// stair is turned like the one in the lowest floor's stair room under it, so the flights line up storey to storey.
export function roomStairs(doc: PlanDoc, k: number, r: DocRoom): StairPlan | null {
  const f = doc.floors[k];
  if (!f || r.kind !== 'stairs') return null;
  const c = roomClear(f, r).rect;
  if (!c || c.w < 60 || c.h < 60) return null;
  const rb = bounds(r.pts);
  let door: Pt | undefined;
  for (let j = 0; j <= k && !door; j++) {
    const g = doc.floors[j], s = g.rooms.find(q => q.kind === 'stairs' && overlapping(bounds(q.pts), rb));
    if (s) door = roomDoor(g, s);
  }
  return stairPlan(c, f.height, door);
}
