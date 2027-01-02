// Furnishes a room from its real shape: the clear rectangle inside the walls and the actual doors and windows in them.
// Every piece is tried at many positions and is only placed where it passes the same rules the design check uses
// (validate.ts): inside the room, clear of doors and their swing, of windows it would cover and of other pieces, with floor
// left to use it and a way through between the doors. A piece that fits nowhere is replaced by a smaller one or left out:
// it is never squeezed in. The same room always gets the same furniture. Pure functions. Lengths in centimetres.
import { CATALOG_BY_ID } from './catalog.ts';
import type { RoomKind } from './engine.ts';
import { frameOf, sideFaces, zoneAt, type Zone } from './compass.ts';
import { newId, type DocItem, type DocOpening } from './model.ts';
import { seatPlan } from './seating.ts';
import { VASTU_PROFILES, type VastuRule } from './vastu-rules.ts';
import { BED_SIDE, bedSides, boxCorners, boxIn, boxesOverlap, coversGlass, doorZones, doorsConnected, heightOf, isFlat, itemBoxes, mayOverlap, shapeOf, frontZone, windowZone, type Box } from './validate.ts';

export type Side = 'N' | 'E' | 'S' | 'W';
// The doors and windows round a room: where they are (at), or only which sides have one. screen: the side an audience faces.
export type RoomOpenings = { doors?: Side[]; windows?: Side[]; at?: DocOpening[]; screen?: Side; compass?: number }; // compass: true north of the plan (compass.ts) when shops are set out by Vastu
export type Area = { x: number; y: number; w: number; h: number };
const SIDES: Side[] = ['N', 'E', 'S', 'W'], ROT: Record<Side, number> = { N: 0, E: 90, S: 180, W: 270 };
const opposite = (s: Side) => SIDES[(SIDES.indexOf(s) + 2) % 4];
const NEVER = 1e6; // a score for places that are not wanted at all
const GAP = 5; // cm between a piece and the wall behind it
export const KITCHEN_DEPTH = 60, KITCHEN_SILL = 110, KITCHEN_SILL_HEIGHT = 100;

type Size = { w?: number; d?: number };
type Score = (side: Side, t: number, it: DocItem) => number; // t: 0 to 1 along the wall; lower is better
const solid = (it: DocItem) => !isFlat(it), wayIn = (it: DocItem) => solid(it) && shapeOf(it) !== 'shower'; // a level shower can be walked over

class Room {
  c: Area; doors: DocOpening[]; windows: DocOpening[]; items: DocItem[]; zones: Box[]; glass: Box[];
  constructor(c: Area, doors: DocOpening[], windows: DocOpening[], items: DocItem[] = []) {
    this.c = c; this.doors = doors; this.windows = windows; this.items = items; this.zones = doors.flatMap(doorZones); this.glass = windows.map(windowZone);
  }
  copy() { return new Room(this.c, this.doors, this.windows, [...this.items]); }
  get area() { return this.c.w * this.c.h / 10000; } // sq m
  sideOf(o: DocOpening): Side { const c = this.c, d: [Side, number][] = [['N', Math.abs(o.y - c.y)], ['S', Math.abs(o.y - c.y - c.h)], ['W', Math.abs(o.x - c.x)], ['E', Math.abs(o.x - c.x - c.w)]]; const across = Math.abs(o.angle % 180) < 45 || Math.abs(o.angle % 180) > 135; return d.filter(([s]) => across === (s === 'N' || s === 'S')).sort((a, b) => a[1] - b[1])[0][0]; }
  has(side: Side, kind: 'door' | 'window' = 'door') { return (kind === 'door' ? this.doors : this.windows).some(o => this.sideOf(o) === side); }
  len(side: Side) { return side === 'N' || side === 'S' ? this.c.w : this.c.h; }
  deep(side: Side) { return side === 'N' || side === 'S' ? this.c.h : this.c.w; }
  // How far a point is from the nearest door.
  fromDoor(p: { x: number; y: number }) { return Math.min(2000, ...this.doors.map(o => Math.hypot(o.x - p.x, o.y - p.y))); }
  inside(b: Box, by = 0.5) { const c = this.c; return boxCorners(b).every(p => p.x > c.x - by && p.x < c.x + c.w + by && p.y > c.y - by && p.y < c.y + c.h + by); }
  make(cat: string, x: number, y: number, rot: number, size: Size = {}): DocItem | null { const c = CATALOG_BY_ID.get(cat); return c ? { id: '', cat, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, rot: ((rot % 360) + 360) % 360, w: size.w ?? c.w, d: size.d ?? c.d } : null; }
  // Against a wall, `at` cm along it (to the piece's middle), `off` cm from it.
  against(cat: string, side: Side, at: number, size: Size = {}, off = GAP) {
    const c = this.c, d = (size.d ?? CATALOG_BY_ID.get(cat)?.d ?? 0) / 2 + off;
    const [x, y] = side === 'N' ? [c.x + at, c.y + d] : side === 'S' ? [c.x + at, c.y + c.h - d] : side === 'W' ? [c.x + d, c.y + at] : [c.x + c.w - d, c.y + at];
    return this.make(cat, x, y, ROT[side], size);
  }
  // Whether a piece may stand there. way: also keep a walkable way between the doors and to everything that is used.
  ok(it: DocItem, way = true): boolean {
    const boxes = itemBoxes(it);
    if (!boxes.every(b => this.inside(b))) return false;
    if (!solid(it)) return true;
    if (boxes.some(b => this.zones.some(z => boxesOverlap(b, z, 2)))) return false;
    if (coversGlass(it) && this.windows.some((o, k) => heightOf(it) > (o.sill ?? 90) + 10 && boxesOverlap(it, this.glass[k], 4))) return false;
    const others = this.items.filter(solid), use = frontZone(it), chair = shapeOf(it) === 'chair';
    if (use && !this.inside(use, 3)) return false;
    for (const o of others) {
      if (mayOverlap(it, o)) continue;
      const ob = itemBoxes(o);
      if (boxes.some(a => ob.some(b => boxesOverlap(a, b, 1)))) return false;
      if (use && shapeOf(o) !== 'chair' && ob.some(b => boxesOverlap(b, use, 3))) return false;
      const u2 = frontZone(o); if (u2 && !chair && boxes.some(b => boxesOverlap(b, u2, 3))) return false;
    }
    const all = [...others, it];
    for (const bed of all) if (shapeOf(bed) === 'bed' && bedSides(bed).every(z => !this.inside(z, 4) || all.some(o => o !== bed && shapeOf(o) !== 'box' && itemBoxes(o).some(b => boxesOverlap(b, z, 3))))) return false;
    if (!way || !this.doors.length) return true;
    // Everything used has to be reachable from the door: the middle of the floor in front of it counts as another door.
    const goals: DocOpening[] = all.flatMap(o => { const z = frontZone(o) ?? (shapeOf(o) === 'bed' ? bedSides(o).find(q => this.inside(q, 4) && !all.some(x => x !== o && shapeOf(x) !== 'box' && boxesOverlap(x, q, 3))) : null); return z ? [{ ...this.doors[0], x: z.x, y: z.y, width: 60 }] : []; });
    return doorsConnected(this.c, [...this.doors, ...goals], all.filter(wayIn).flatMap(itemBoxes));
  }
  put(it: DocItem | null, way = true) { if (!it || !this.ok(it, way)) return null; this.items.push(it); return it; }
  // The best allowed place along the walls.
  wall(cat: string, score: Score = () => 0, size: Size = {}, sides: Side[] = SIDES, way = true) {
    const w = size.w ?? CATALOG_BY_ID.get(cat)!.w, tries: { it: DocItem; s: number }[] = [];
    for (const side of sides) {
      const lo = GAP + w / 2, hi = this.len(side) - GAP - w / 2; if (hi < lo) continue;
      const n = Math.max(1, Math.ceil((hi - lo) / 12)), spots = new Set([lo, hi, (lo + hi) / 2]); for (let k = 0; k <= n; k++) spots.add(lo + (hi - lo) * k / n);
      for (const at of spots) { const it = this.against(cat, side, at, size); if (it) tries.push({ it, s: score(side, hi - lo < 1 ? 0.5 : (at - lo) / (hi - lo), it) }); }
    }
    for (const { it, s } of tries.sort((a, b) => a.s - b.s)) { if (s >= NEVER) break; if (this.put(it, way)) return it; }
    return null;
  }
  // The first of several sizes that fits.
  wallAny(list: [string, Size?][], score?: Score, sides?: Side[]) { for (const [cat, size] of list) { const it = this.wall(cat, score, size, sides); if (it) return it; } return null; }
  // The best allowed place anywhere on the floor. pull: extra floor kept behind the chairs of a table.
  floor(cat: string, score: (it: DocItem) => number, size: Size = {}, rots = [0, 90], pull = 0) {
    const c = this.c, tries: { it: DocItem; s: number }[] = [], step = Math.max(15, Math.min(40, Math.sqrt(c.w * c.h) / 22));
    for (const rot of rots) for (let x = c.x + c.w / 2 - Math.floor(c.w / 2 / step) * step; x < c.x + c.w; x += step) for (let y = c.y + c.h / 2 - Math.floor(c.h / 2 / step) * step; y < c.y + c.h; y += step) { const it = this.make(cat, x, y, rot, size); if (it && this.inside(it)) tries.push({ it, s: score(it) }); }
    for (const { it } of tries.sort((a, b) => a.s - b.s)) {
      if (pull && !this.roomRound(it, pull)) continue;
      if (this.put(it)) return it;
    }
    return null;
  }
  roomRound(it: DocItem, pull: number) { const seat = shapeOf(it) === 'round' ? 28 : 35, z: Box = { x: it.x, y: it.y, rot: it.rot, w: it.w + (shapeOf(it) === 'round' ? 2 * (seat + pull) : 0), d: it.d + 2 * (seat + pull) }; return this.inside(z) && !this.items.some(o => solid(o) && itemBoxes(o).some(b => boxesOverlap(b, z, 2))); }
  // Fills walls with a row of the same piece, up to n of them.
  row(cat: string, n: number, sides: Side[], size: Size = {}, space = 0) {
    const w = size.w ?? CATALOG_BY_ID.get(cat)!.w; let got = 0;
    for (const side of sides) for (let at = GAP + w / 2; at <= this.len(side) - GAP - w / 2 + 0.1 && got < n;) if (this.put(this.against(cat, side, at, size))) { got++; at += w + space + 1; } else at += 10;
    return got;
  }
  plant(n = 1) { for (let k = 0; k < n; k++) if (!this.wall('plant', (_, t, it) => Math.min(t, 1 - t) * 100 - this.fromDoor(it) / 100)) break; }
  has1(re: RegExp) { return this.items.some(i => re.test(i.cat)); }
}
// The best of several whole arrangements of the same room.
function best(room: Room, tries: ((r: Room) => number)[]) {
  let top = -Infinity, items = room.items;
  for (const f of tries) { const r = room.copy(), s = f(r); if (s > top + 1e-6) { top = s; items = r.items; } }
  room.items = items; return top;
}
const corner = (t: number) => Math.min(t, 1 - t);

function bedroom(room: Room, label: string) {
  const main = /main|master/.test(label), hotel = /^guest room/.test(label), a = room.area;
  const cats = main || hotel ? ['bed-king', 'bed-double', 'bed-single'] : ['bed-double', 'bed-single'];
  const vastu: Record<Side, number> = { S: 0, E: 1, W: 2, N: 4 }; // head to the south or east first
  const tryBed = (cat: string, side: Side, t0: number) => (r: Room) => {
    const w = CATALOG_BY_ID.get(cat)!.w, L = r.len(side), lo = GAP + w / 2, hi = L - lo; if (hi < lo) return -Infinity;
    const at = lo + (hi - lo) * t0, bed = r.put(r.against(cat, side, at)); if (!bed) return -Infinity;
    let s = (cat === cats[0] ? 40 : cat === 'bed-single' ? 10 : 30) - vastu[side] - (r.has(side) ? 6 : 0) - (r.has(side, 'window') ? 4 : 0) - Math.abs(t0 - 0.5) * 6;
    if (r.deep(side) - bed.d - GAP < 60) s -= 12; // no way round the foot
    if (bedSides(bed).every(z => r.inside(z, 4))) s += 8;
    const sizes: [string, Size?][] = (main && a > 14 ? [240, 180, 150, 120, 90] : [150, 120, 90]).map(n => ['wardrobe', { w: n }]);
    const rob = r.wallAny(sizes, (sd, t) => corner(t) * 20 + (r.has(sd, 'window') ? 6 : 0) + (sd === side ? 8 : 0)); if (rob) s += 14 + rob.w / 30;
    for (const k of [-1, 1]) { const b = boxIn(bed, k * (bed.w / 2 + 25), -bed.d / 2 + 20, 45, 40); if (r.put(r.make('side-table', b.x, b.y, bed.rot))) s += 2; }
    if (a >= 13 && (main || hotel) && r.wall('tv-unit', (sd, t) => (sd === opposite(side) ? 0 : 50) + Math.abs(t * r.len(sd) - at) / 20, { w: 120 }, [opposite(side)])) s += 2;
    if (!main && a >= 10 && desk(r)) s += 2;
    if ((main || hotel) && a >= 12 && r.wallAny([['dresser'], ['dresser', { w: 80 }]], (_, t) => corner(t) * 5)) s += 2;
    if (hotel && a >= 16 && r.wall('armchair', (sd, t) => (r.has(sd, 'window') ? 0 : 20) + corner(t) * 10)) s += 1;
    return s;
  };
  // The biggest bed that leaves room for a wardrobe wins.
  // Other places along the wall are tried only when the middle and the ends leave no wardrobe.
  for (const cat of cats) { const done = [[0.5, 0, 1], [0.25, 0.75]].some(ts => { const r = room.copy(); if (best(r, SIDES.flatMap(side => ts.map(t => tryBed(cat, side, t)))) === -Infinity) return false; if (!room.items.length || r.has1(/wardrobe/)) room.items = r.items; return r.has1(/wardrobe/); }); if (done) break; }
  const bed = room.items.find(i => shapeOf(i) === 'bed');
  if (bed && a >= 11) { const b = boxIn(bed, 0, bed.d / 2 + 5, bed.w + 50, 100); room.put(room.make('rug', b.x, b.y, bed.rot, { w: b.w, d: b.d })); }
  if (a >= 12) room.plant();
}
// A desk against a wall with its chair in front.
function desk(r: Room, size: Size = {}, sides: Side[] = SIDES, score?: Score) {
  const w = size.w ?? 120, tries: { d: DocItem; s: number }[] = [];
  for (const side of sides) for (let at = GAP + w / 2; at <= r.len(side) - GAP - w / 2 + 0.1; at += 15) { const d = r.against('desk', side, at, size); if (d) tries.push({ d, s: score ? score(side, at / r.len(side), d) : (r.has(side, 'window') ? -10 : 0) + corner(at / r.len(side)) * 5 }); }
  for (const { d } of tries.sort((a, b) => a.s - b.s)) if (seated(r, d)) return d;
  return null;
}
function seated(r: Room, d: DocItem) {
  const n = r.items.length; if (!r.put(d)) return false;
  const b = boxIn(d, 0, d.d / 2 + 22, 55, 55);
  if (r.put(r.make('office-chair', b.x, b.y, d.rot + 180))) return true;
  r.items.length = n; return false;
}

function bathroom(room: Room, label: string) {
  if (/toilet/.test(label) && room.area >= 5) {
    // A public washroom: a row of cubicles, the basins on another wall.
    const long = [...SIDES].sort((a, b) => Number(room.has(a)) - Number(room.has(b)) || room.len(b) - room.len(a));
    best(room, long.map(side => (r: Room) => { const n = r.row('cubicle', Math.max(2, Math.floor(r.area / 3.2)), [side]), b = r.row('basin', Math.max(1, Math.ceil(n / 2)), long.filter(s => s !== side), {}, 25); return Math.min(n, 12) * 4 + b * 3 - (r.has(side) ? 10 : 0); }));
    if (room.has1(/cubicle/)) return;
    room.items = [];
  }
  const doorSides = SIDES.filter(s => room.has(s)).length;
  best(room, SIDES.flatMap(side => [0, 1, 0.5, 0.25, 0.75].map(t => (r: Room) => {
    if (doorSides < 4 && r.has(side)) return -Infinity; // the WC never backs onto the wall with the door
    const w = CATALOG_BY_ID.get('wc')!.w, wc = r.put(r.against('wc', side, GAP + w / 2 + (r.len(side) - 2 * GAP - w) * t)); if (!wc) return -Infinity;
    let s = 20 + Math.min(3, r.fromDoor(wc) / 100) - corner(t);
    if (r.area >= 6.5 && r.wall('bathtub', (sd, u, it) => (corner(u) > 0.01 ? NEVER : 0) - r.fromDoor(it) / 50)) s += 2;
    // The wet corner is far from the door, the basin near it.
    if (r.wallAny([['shower'], ['shower', { w: 80, d: 80 }], ['shower', { w: 75, d: 75 }]], (_, u, it) => (corner(u) > 0.01 ? NEVER : 0) - r.fromDoor(it) / 50)) s += 9;
    if (r.wallAny([['basin'], ['basin', { w: 45, d: 35 }], ['basin', { w: 40, d: 30 }]], (sd, _, it) => r.fromDoor(it) / 50 + (r.has(sd) ? 2 : 0))) s += 10;
    return s;
  })));
}

// The Indian kitchen platform: a 60 cm deep granite counter along one wall (the sink on it, under the window when there is
// one) and, where the room allows, a return along the next wall with the hob, an L that leaves the cook facing east when the
// doors allow it (Vastu). The runs keep off walls with a door and stop short of any door swing; the fridge stands clear.
function kitchen(room: Room, label: string) {
  const D = KITCHEN_DEPTH, anyWall = SIDES.every(s => room.has(s));
  // The longest stretch of a wall where the platform is clear of the doors.
  const stretch = (side: Side): [number, number] | null => {
    if (room.has(side) && !anyWall) return null;
    let top: [number, number] | null = null, from = -1; const L = room.len(side);
    for (let a = GAP; a <= L - GAP + 0.01; a += 5) {
      const cell = room.against('counter', side, a + 2.5, { w: 5 })!, front = boxIn(cell, 0, D / 2 + 2, 5, 4), free = a + 5 <= L - GAP + 0.01 && room.inside(cell) && ![cell, front].some(q => room.zones.some(z => boxesOverlap(q, z, 0.5)));
      if (free && from < 0) from = a; if (!free && from >= 0) { if (!top || a - from > top[1] - top[0]) top = [from, a]; from = -1; }
    }
    if (from >= 0 && (!top || L - GAP - from > top[1] - top[0])) top = [from, L - GAP];
    return top && top[1] - top[0] >= 90 ? top : null;
  };
  const on = (r: Room, cat: string, run: DocItem, u: number, size: Size = {}) => { const b = boxIn(run, u, 0, 1, 1), it = r.make(cat, b.x, b.y, run.rot, size); return !!it && !!r.put(it); };
  const tries: ((r: Room) => number)[] = [];
  for (const side of SIDES) { const st = stretch(side); if (!st) continue;
    for (const turn of [null, 'lo', 'hi'] as const) for (const cap of [360, 300, 240, 180, 120]) tries.push(r => {
      const L = r.len(side); let [a, b] = st; const len = Math.min(cap, b - a); if (cap > 120 && b - a < cap - 59) return -Infinity;
      if (turn === 'hi') a = b - len; else if (turn === 'lo') b = a + len; else { const glass = r.windows.find(o => r.sideOf(o) === side), mid = glass ? (side === 'N' || side === 'S' ? glass.x - r.c.x : glass.y - r.c.y) : (a + b) / 2; a = Math.max(a, Math.min(b - len, mid - len / 2)); b = a + len; }
      const main = r.put(r.against('counter', side, (a + b) / 2, { w: b - a }), false); if (!main) return -Infinity;
      const dir = side === 'N' || side === 'E' ? 1 : -1; // u of the run against the direction along the wall
      const uAt = (at: number) => { const p = r.against('counter', side, at, { w: 1 })!; return Math.round(((p.x - main.x) * Math.cos(main.rot * Math.PI / 180) + (p.y - main.y) * Math.sin(main.rot * Math.PI / 180)) * 10) / 10; };
      let s = Math.min(main.w, 300) / 10 + (r.has(side, 'window') ? 4 : 0), hob = false; void dir;
      if (turn) {
        if (turn === 'lo' ? a > GAP + 1 : b < L - GAP - 1) return -Infinity;
        const next: Side = side === 'N' || side === 'S' ? (turn === 'lo' ? 'W' : 'E') : turn === 'lo' ? 'N' : 'S', q = stretch(next); if (!q) return -Infinity;
        // The return starts where the main run's depth ends.
        const fromLow = side === 'N' || side === 'W', edge = GAP + D, lo = fromLow ? Math.max(q[0], edge) : Math.max(q[0], q[1] - 240, GAP), hi = fromLow ? Math.min(q[1], edge + 240) : Math.min(q[1], r.len(next) - edge);
        const touching = fromLow ? lo <= edge + 1 : hi >= r.len(next) - edge - 1; if (!touching || hi - lo < 90) return -Infinity;
        const from = fromLow ? lo : Math.max(lo, hi - 240), ret = r.put(r.against('counter', next, (from + (fromLow ? hi : hi)) / 2, { w: Math.floor((hi - from) * 10 - 1) / 10 }), false); if (!ret) return -Infinity;
        hob = on(r, 'stove', ret, 0); if (!hob) return -Infinity;
        s += 14 + Math.min(ret.w, 180) / 20 + (next === 'E' ? 14 : 0); // facing east is preferred for cooking (Vastu)
      }
      const glass = r.windows.find(o => r.sideOf(o) === side), keep = (u: number, w: number) => Math.max(-main.w / 2 + w / 2 + 2, Math.min(main.w / 2 - w / 2 - 2, u));
      const sinkU = glass ? keep(uAt(side === 'N' || side === 'S' ? glass.x - r.c.x : glass.y - r.c.y), 80) : keep(turn ? 0 : -main.w * 0.25, 80);
      if (!hob) { const u = main.w < 160 ? 0 : keep(sinkU > 0 ? -main.w * 0.28 : main.w * 0.28, 60); hob = on(r, 'stove', main, u); s += side === 'E' ? 3 : 0; }
      if (hob) s += 12;
      if (on(r, 'kitchen-sink', main, sinkU) || on(r, 'kitchen-sink', main, keep(turn ? 0 : -main.w * 0.25, 80)) || on(r, 'kitchen-sink', main, keep(-main.w, 60), { w: 60 }) || on(r, 'kitchen-sink', main, keep(main.w, 60), { w: 60 })) s += 8;
      if (r.wallAny([['fridge'], ['fridge', { w: 60, d: 65 }]], (_, t, it) => r.items.some(k => k.cat === 'counter' && boxesOverlap(it, k, 0.01)) ? NEVER : corner(t) * 10 + Math.hypot(it.x - main.x, it.y - main.y) / 100 + (it.rot === main.rot ? 0 : 1), SIDES.filter(x => anyWall || !r.has(x)))) s += 6;
      if (/dining/.test(label) && dining(r)) s += 14;
      // The cook has to reach the hob and the sink from the door.
      if (!r.ok(r.items[r.items.length - 1])) { const last = r.items.pop()!; if (!r.ok(last)) s -= 20; r.items.push(last); }
      return s;
    });
  }
  best(room, tries);
}

function dining(r: Room, seats = r.area) {
  const list: [string, Size?][] = seats >= 15 ? [['dining-6'], ['dining-4'], ['round-table']] : [['dining-4'], ['round-table'], ['round-table', { w: 90, d: 90 }]];
  const c = r.c, sofas = r.items.filter(i => shapeOf(i) === 'sofa' || shapeOf(i) === 'tv');
  const alone = !sofas.length && !r.items.length, score = (it: DocItem) => alone ? Math.hypot(it.x - c.x - c.w / 2, it.y - c.y - c.h / 2) + ((c.w > c.h) === (it.rot === 0) ? 0 : 25) : -Math.min(300, ...sofas.map(s => Math.hypot(s.x - it.x, s.y - it.y))) + Math.min(it.x - c.x, c.x + c.w - it.x, it.y - c.y, c.y + c.h - it.y) / 3;
  for (const pull of [45, 25, 5]) for (const [cat, size] of list) { const t = r.floor(cat, score, size, [0, 90], pull); if (t) return t; }
  return null;
}
function living(room: Room, label: string) {
  const eat = /dining/.test(label), a = room.area, tries: ((r: Room) => number)[] = [];
  for (const side of SIDES) for (const t of [0.5, 0.25, 0.75, 0.1, 0.9]) for (const near of [false, true]) for (const cat of ['sofa-3', 'sofa-2']) for (const shift of [0, -60, 60, -120, 120]) tries.push(r => {
    const L = r.len(side), sw = CATALOG_BY_ID.get(cat)!.w, sd = CATALOG_BY_ID.get(cat)!.d, lo = GAP + sw / 2, hi = L - lo; if (hi < lo) return -Infinity;
    const at = lo + (hi - lo) * t, deep = r.deep(side), back = deep - 45 - GAP * 2 - sd; // floor between the television and the sofa
    const gap = near ? 260 : back; if (gap < 130 || gap > 420 || (near && back < 300)) return -Infinity;
    const tv = r.put(r.against('tv-unit', side, at, { w: Math.min(160, L - 2 * GAP) })) ?? r.put(r.against('tv-unit', side, at, { w: 120 })); if (!tv) return -Infinity;
    const seat = at + shift; if (seat < lo - 0.1 || seat > hi + 0.1) return -Infinity;
    const other = opposite(side), sofa = r.put(r.against(cat, other, seat, {}, near ? back - gap + GAP : GAP)); if (!sofa) return -Infinity;
    let s = 30 + (cat === 'sofa-3' ? 8 : 3) - Math.abs(t - 0.5) * 6 - (near ? 5 : 0) - (r.has(side, 'window') ? 4 : 0) - Math.abs(gap - 280) / 60 - Math.abs(shift) / 12;
    if (eat) { const table = dining(r, a * 0.6), view: Box = { x: (tv.x + sofa.x) / 2, y: (tv.y + sofa.y) / 2, rot: sofa.rot, w: 70, d: gap }; if (table && itemBoxes(table).some(b => boxesOverlap(b, view, 4))) return -Infinity; if (table) s += 25; }
    const mid = boxIn(sofa, 0, sofa.d / 2 + 65, 110, 60);
    if (r.put(r.make('coffee-table', mid.x, mid.y, sofa.rot, gap < 210 ? { w: 80, d: 45 } : {}))) s += 5;
    for (const k of [-1, 1]) if (a >= 14) { const b = boxIn(sofa, k * (sofa.w / 2 + 55), sofa.d / 2 + 65, 80, 80); if (r.put(r.make('armchair', b.x, b.y, sofa.rot + (k < 0 ? 270 : 90)))) s += 3; }
    return s;
  });
  best(room, tries);
  const sofa = room.items.find(i => shapeOf(i) === 'sofa');
  if (!sofa) { const s = room.wallAny([['sofa-3'], ['sofa-2'], ['armchair']], (sd, t) => corner(t) * -5 + (room.has(sd, 'window') ? 1 : 0)); if (s) room.wallAny([['tv-unit', { w: 120 }]], sd => sd === opposite(SIDES[Math.round(s.rot / 90) % 4]) ? 0 : NEVER); if (eat) dining(room); }
  else { const m = boxIn(sofa, 0, sofa.d / 2 + 50, 0, 0); room.put(room.make('rug', m.x, m.y, sofa.rot, { w: sofa.w + 40, d: 140 })); }
  if (a >= 24) room.wall('bookshelf', (sd, t) => (room.has(sd, 'window') ? 10 : 0) + corner(t) * 5);
  room.plant(a >= 18 ? 2 : 1);
}
// Rows of seats facing the screen (seating.ts), with wheelchair spaces.
function audience(room: Room, screen: Side, own: boolean) {
  const across = room.len(screen), deep = room.deep(screen), plan = seatPlan(across, deep);
  if (own) room.put(room.against('screen', screen, across / 2, { w: Math.min(across * 0.7, 800), d: 12 }), false);
  // u runs along the wall in the direction `against` counts, v away from it.
  for (const q of plan.rows) room.put(room.against('seat-row', screen, q.u, { w: q.seats * 55, d: 65 }, q.v - 32.5), false);
  for (const b of plan.bays) room.put(room.against('seat-bay', screen, b.u, { w: 106, d: 130 }, b.v - 32.5), false);
  for (const it of room.items) if (it.cat === 'seat-row') it.rot = (it.rot + 180) % 360; // facing the screen
}
const screenSide = (room: Room): Side => { const wide = [...room.doors].sort((a, b) => b.width - a.width)[0]; return wide && wide.style === 'opening' && wide.width > 250 ? room.sideOf(wide) : opposite(wide ? room.sideOf(wide) : 'S'); };

function racks(room: Room, name = 'rack', n = 40, heavy: Side[] = []) { const sides = [...SIDES].sort((a, b) => Number(room.has(a)) - Number(room.has(b)) || Number(heavy.includes(b)) - Number(heavy.includes(a)) || room.len(b) - room.len(a)); return room.row(name, n, sides) || room.row(name, 1, sides, { w: 60, d: 30 }) || room.row(name, 1, sides, { w: 45, d: 25 }); }
function tables(room: Room, cats: string[]) {
  const px = 215, py = 245, nx = Math.max(1, Math.floor((room.c.w - 60) / px)), ny = Math.max(1, Math.floor((room.c.h - 60) / py)); let n = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (room.put(room.make(cats[(i + j) % cats.length], room.c.x + room.c.w * (i + 0.5) / nx, room.c.y + room.c.h * (j + 0.5) / ny, 0), room.items.length < 12)) n++;
  return n;
}
// A staffed counter facing the way people come in, the staff's chair behind it.
function frontDesk(room: Room, w = 180) {
  const door = [...room.doors].sort((a, b) => b.width - a.width)[0], side = door ? opposite(room.sideOf(door)) : 'N';
  for (const s of [side, ...SIDES.filter(q => q !== side)]) for (const width of [w, 140, 110]) for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const n = room.items.length, d = room.put(room.against('reception', s, GAP + width / 2 + (room.len(s) - 2 * GAP - width) * t, { w: width }, 95)); if (!d) continue;
    const b = boxIn(d, 0, -d.d / 2 - 35, 55, 55); if (room.put(room.make('office-chair', b.x, b.y, d.rot))) return d; room.items.length = n;
  }
  return room.wall('reception', (s) => (room.has(s) ? 9 : 0), { w: 110 });
}

// A shop's cash counter by Vastu: in its south-west or south, the cashier facing north or east, wherever the doors leave room for it.
function cashCounter(room: Room, w: number, north: number) {
  const { cash, cashFace } = VASTU_PROFILES.commercial.rules, frame = frameOf([{ x: room.c.x, y: room.c.y }, { x: room.c.x + room.c.w, y: room.c.y + room.c.h }], north);
  const cost = (r: VastuRule, z: Zone) => r.good.includes(z) ? 0 : r.ok.includes(z) ? 1 : r.avoid.includes(z) ? 4 : 2.5;
  const tries = SIDES.flatMap(s => [w, 110].flatMap(width => [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1].flatMap(t => {
    const d = room.against('reception', s, GAP + width / 2 + (room.len(s) - 2 * GAP - width) * t, { w: width }, 95); if (!d) return [];
    return [{ d, c: 3 * cost(cash!, zoneAt(d, frame)) + cost(cashFace!, sideFaces(opposite(s), north)) + (width < w ? 1 : 0) }];
  }))).sort((a, b) => a.c - b.c);
  for (const { d } of tries) { const n = room.items.length; if (!room.put(d)) continue; const b = boxIn(d, 0, -d.d / 2 - 35, 55, 55); if (room.put(room.make('office-chair', b.x, b.y, d.rot))) return d; room.items.length = n; }
  return frontDesk(room, w);
}

// Furniture for one room. c: its clear area. Rotation follows the 2D symbols: at 0 a piece has its back to the north.
export function furnishArea(kind: RoomKind, name: string, x0: number, y0: number, w: number, h: number, open: RoomOpenings = {}): DocItem[] {
  const c = { x: x0, y: y0, w, h }, label = name.toLowerCase();
  if (!(w > 40 && h > 40)) return [];
  // Only the sides known: a usual door or window in the middle of each.
  const guess = (side: Side, kind: 'door' | 'window'): DocOpening => { const across = side === 'N' || side === 'S', base = { id: '', x: across ? x0 + w / 2 : side === 'W' ? x0 : x0 + w, y: across ? (side === 'N' ? y0 : y0 + h) : y0 + h / 2, angle: across ? 0 : 90 }; return kind === 'door' ? { ...base, kind, style: 'single', width: 80, height: 210, flip: side === 'S' || side === 'W' } : { ...base, kind, style: 'standard', width: 90, height: 120, sill: 90 }; };
  const at = open.at ?? [...(open.doors ?? []).map(s => guess(s, 'door')), ...(open.windows ?? []).map(s => guess(s, 'window'))];
  const room = new Room(c, at.filter(o => o.kind === 'door'), at.filter(o => o.kind === 'window')), a = room.area;
  const is = (re: RegExp) => re.test(label);
  if (kind === 'bed') bedroom(room, label);
  else if (kind === 'bath') bathroom(room, label);
  else if (kind === 'kitchen') kitchen(room, label);
  else if (kind === 'pooja') room.wallAny([['pooja-unit'], ['pooja-unit', { w: 75, d: 40 }], ['pooja-unit', { w: 60, d: 35 }], ['pooja-unit', { w: 50, d: 30 }]], (s, t) => ({ E: 0, N: 2, W: 4, S: 6 })[s] + Math.abs(t - 0.5) * 3 + (room.has(s) ? 10 : 0));
  else if (kind === 'parking') { for (const t of is(/2 cars/) || Math.min(w, h) >= 480 ? [0.27, 0.73] : [0.5]) for (const cat of ['car']) { const tall = h >= w; if (room.put(room.make(cat, tall ? x0 + w * t : x0 + w / 2, tall ? y0 + h / 2 : y0 + h * t, tall ? 0 : 90)) === null) room.put(room.make(cat, tall ? x0 + w * t : x0 + w / 2, tall ? y0 + h / 2 : y0 + h * t, tall ? 0 : 90, { w: 165, d: 390 })); } }
  else if (is(/^auditorium/)) audience(room, open.screen ?? screenSide(room), false);
  else if (is(/^(balcony seating|conference)/)) audience(room, open.screen ?? screenSide(room), !is(/^balcony/));
  else if (is(/^screen|stage/)) { const s = opposite(screenSide(room)); room.put(room.against('screen', s === undefined ? 'N' : room.doors.some(d => d.style === 'opening' && d.width > 250) ? s : 'N', room.len(s) / 2, { w: Math.min(room.len(s) * 0.85, 1400), d: 15 }), false); }
  else if (is(/^home theatre/)) { const s = [...SIDES].sort((p, q) => Number(room.has(p)) - Number(room.has(q)) || room.deep(q) - room.deep(p))[0], L = room.len(s); room.put(room.against('screen', s, L / 2, { w: Math.min(L * 0.6, 300), d: 12 }), false); for (let v = 260; v + 90 < room.deep(s) - 40; v += 190) for (const t of L > 520 ? [0.28, 0.72] : [0.5]) { const f = room.against('sofa-3', s, L * t, {}, v); if (f) room.put({ ...f, rot: (f.rot + 180) % 360 }); } }
  else if (is(/^(utility|wash|laundry)/)) { const sides = SIDES.filter(s => !room.has(s)); room.row('washer', is(/laundry/) ? Math.max(1, Math.floor(a / 2.5)) : 1, [...sides].sort((p, q) => room.len(q) - room.len(p))); room.wallAny([['kitchen-sink', { w: 60, d: 50 }], ['basin']], (_, t) => corner(t), sides); }
  else if (is(/walk-in|^dress/)) { const sides = [...SIDES].sort((p, q) => Number(room.has(p)) - Number(room.has(q)) || room.len(q) - room.len(p)); best(room, [150, 120, 90, 75].map(n => (r: Room) => r.row('wardrobe', is(/walk-in/) ? 6 : 2, sides, { w: n, d: n < 90 ? 50 : 55 }) * n)); if (a > 3.5) room.wallAny([['dresser', { w: 80, d: 40 }]], (_, t) => corner(t)); }
  else if (is(/^(store|linen|pantry|shop store|office store)/)) racks(room, 'rack', is(/^(store room|pantry)/) ? 8 : 3);
  else if (is(/^reception/)) { frontDesk(room); room.wallAny([['sofa-3'], ['sofa-2']], (s, t) => (room.has(s) ? 5 : 0) + corner(t)); room.plant(2); }
  else if (is(/^ticket/)) { frontDesk(room, 240); room.wall('rack', (_, t) => corner(t)); }
  else if (is(/restaurant|caf[eé]/)) { frontDesk(room, 140); tables(room, a > 30 ? ['dining-4', 'round-table'] : ['round-table']); room.plant(2); }
  else if (is(/^gym/)) { const lit = [...SIDES].sort((p, q) => Number(room.has(q, 'window')) - Number(room.has(p, 'window'))); room.row('treadmill', Math.min(5, Math.floor(a / 6)), lit, {}, 40); room.row('gym-bench', Math.min(4, Math.floor(a / 7)), lit.reverse(), {}, 60); room.wall('rack', (_, t) => corner(t), { w: 120, d: 40 }); }
  else if (is(/^spa/)) { const sides = [...SIDES].sort((p, q) => Number(room.has(p)) - Number(room.has(q)) || room.len(q) - room.len(p)); room.row('massage-table', Math.max(1, Math.min(4, Math.floor(a / 7))), sides, {}, 90); room.wall('basin', (_, t) => corner(t)); room.wall('rack', (_, t) => corner(t)); room.plant(); }
  else if (is(/shop/)) { if (open.compass === undefined) frontDesk(room, 140); else cashCounter(room, 140, open.compass); racks(room, 'rack', Math.min(30, Math.floor(a / 1.6)), open.compass === undefined ? [] : SIDES.filter(s => /[SW]/.test(sideFaces(s, open.compass)) && !/[NE]/.test(sideFaces(s, open.compass)))); if (Math.min(w, h) > 420) for (let y = y0 + 210; y < y0 + h - 160; y += 230) for (let x = x0 + 230; x < x0 + w - 200; x += 91) { room.put(room.make('rack', x, y - 23, 180), room.items.length < 20); room.put(room.make('rack', x, y + 23, 0), room.items.length < 20); } }
  else if (is(/^admin office|^office|^reception/) && kind !== 'living') office(room);
  else if (is(/study|office|library|security|projection|staff room/)) {
    if (is(/staff room/)) { dining(room, 8); racks(room, 'wardrobe', 1); room.wallAny([['sofa-2']], (_, t) => corner(t)); }
    else { desk(room); if (is(/projection/)) room.wall('projector', (_, t) => Math.abs(t - 0.5)); racks(room, is(/projection|security/) ? 'rack' : 'bookshelf', is(/library/) ? 8 : 2); if (a > 11) room.wall('armchair', (s, t) => (room.has(s, 'window') ? 0 : 5) + corner(t)); }
    if (a > 7) room.plant();
  } else if (is(/^staff|servant|quarters/)) { room.wall('bed-single', (s, t) => corner(t) * 5 + (room.has(s) ? 5 : 0)); room.wallAny([['wardrobe', { w: 120 }], ['wardrobe', { w: 90 }]], (_, t) => corner(t)); dining(room, 6); }
  else if (is(/^green room/)) { room.row('dresser', 2, SIDES.filter(s => !room.has(s)), {}, 40); room.wallAny([['sofa-3'], ['sofa-2']]); room.wallAny([['wardrobe'], ['wardrobe', { w: 90 }]], (_, t) => corner(t)); }
  else if (is(/balcony|open terrace|deck|sit-?out|verandah|veranda|thinnai/)) {
    if (!is(/^foyer/)) for (const s of [70, 60]) { const t = room.floor('round-table', it => Math.hypot(it.x - x0 - w / 2, it.y - y0 - h / 2), { w: s, d: s }, [0]); if (!t) continue; let k = 0; for (const rot of w >= h ? [90, 270, 0, 180] : [0, 180, 90, 270]) { const q = boxIn({ ...t, rot }, 0, -s / 2 - 24, 45, 45); if (k < 2 && room.put(room.make('chair', q.x, q.y, rot))) k++; } break; }
    else entry(room);
    room.plant(a > 8 ? 3 : 2);
  } else if (is(/foyer|entrance|lobby|landing|upper hall/) && kind !== 'living') entry(room);
  else if (kind === 'living' && is(/dining/) && !is(/living|lounge|hall|family/)) { dining(room); if (a > 9) room.wallAny([['dresser', { w: 120, d: 45 }], ['dresser', { w: 90, d: 40 }]], (s, t) => Math.abs(t - 0.5) + (room.has(s) ? 1 : 0)); room.plant(); }
  else if (kind === 'living') living(room, label);
  else if (kind === 'garden') { if (a > 14) { const n = Math.min(4, Math.max(1, Math.floor(a / 25))), long = w >= h; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; room.put(room.make('tree', long ? x0 + w * t : x0 + w * 0.5, long ? y0 + h * 0.5 : y0 + h * t, 0, Math.min(w, h) < 230 ? { w: 120, d: 120 } : {})); } } if (a > 3) room.plant(2); }
  else if (kind === 'hall' && a > 12) audience(room, screenSide(room), true);
  for (const it of room.items) it.id = newId('f');
  return [...room.items.filter(isFlat), ...room.items.filter(solid)]; // rugs first, so they lie under the rest
}
function entry(room: Room) {
  const a = room.area;
  if (room.doors.some(d => d.style === 'main')) room.wallAny([['shoe-rack'], ['shoe-rack', { w: 60, d: 30 }]], (s, t, it) => room.fromDoor(it) / 100 + corner(t));
  if (a >= 9) room.wallAny([['sofa-2'], ['armchair']], (s, t) => (room.has(s) ? 5 : 0) + Math.abs(t - 0.5));
  if (a >= 4) room.plant(a > 14 ? 2 : 1);
}
// An office: a desk and chair for about every 6 sq m along the walls, and a meeting table where the middle stays open.
function office(room: Room) {
  const n = Math.max(1, Math.min(14, Math.floor(room.area / 5.5)));
  if (room.area >= 20) room.floor(room.area >= 30 ? 'meeting-table' : 'round-table', it => Math.hypot(it.x - room.c.x - room.c.w / 2, it.y - room.c.y - room.c.h / 2), {}, [0, 90], 40);
  for (let k = 0; k < n; k++) if (!desk(room, {}, SIDES, (s, t) => (room.has(s) ? 20 : 0) + (room.has(s, 'window') ? 0 : 3) + t)) break;
  room.wall('rack', (_, t) => corner(t)); room.plant();
}
void BED_SIDE;
