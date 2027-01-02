// The Home Planner's side of the OR-Tools solver, on the way out: its rectangles become a Plan like the generator's own, with walls, doors, windows,
// areas and the Vastu review. From there everything is as before: planToDoc (convert.ts) furnishes it, and the 2D drawing, the editor and the 3D view
// open it. Every layout is checked here again by rules that know nothing of the solver; one that breaks any of them is never shown.
import { LINK_WALL, checkLayout, sharedWall, type LayoutRect, type SolveRequest, type SolvedLayout } from '../../../../shared/layout-contract.ts';
import { SIZE_CLOSE, layoutOf, zoneStep } from '../ai-layout.ts';
import { planToDoc } from '../convert.ts';
import { emergencyExit } from '../exit-door.ts';
import { ARCH_STYLES, PLAN_CONFIG, SIDE_OF, buildableRect, catOf, isDarkRoom, isProgram, isWalledRoom, plotAreaOf, plotExtent, setbackSides, sideContact, validate, vastuReview, zoneOfRect, zoneOn, type Door, type Floor, type Opening, type Plan, type PlanInput, type Rect, type Room } from '../engine.ts';
import { validateDoc } from '../validate.ts';
import { solvedKey } from './request.ts';
import type { SavedLayout } from './saved.ts';

const C = PLAN_CONFIG, EPS = 1e-6, SIDES = ['N', 'E', 'S', 'W'] as const;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-5, sum = (list: number[]) => list.reduce((n, x) => n + x, 0), sizeOf = (r: Rect) => r.w * r.h;
const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// ---- Drawing ----
const EXTRAS = { stairs: { name: 'Stairs', kind: 'stairs' }, passage: { name: 'Passage', kind: 'open', transit: true }, porch: { name: 'Car porch', kind: 'parking' }, dress: { name: 'Dress', kind: 'room' }, yard: { name: 'Open terrace', kind: 'garden', outdoor: true }, lift: { name: 'Lift', kind: 'lift' } } as const;

// The stretch of wall two spaces share.
function stretch(a: Rect, b: Rect) {
  for (const [wall, at, touch] of [['v', b.x, near(a.x + a.w, b.x)], ['v', a.x, near(b.x + b.w, a.x)], ['h', b.y, near(a.y + a.h, b.y)], ['h', a.y, near(b.y + b.h, a.y)]] as const) if (touch) {
    const [lo, hi] = wall === 'v' ? [Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)] : [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
    if (hi - lo > EPS) return { wall, at, lo, hi };
  }
  return null;
}
// The ground inside the margins that the house and the pool leave free, in rectangles at least 2 ft wide.
function freeGround(build: Rect, taken: LayoutRect[]): Rect[] {
  let free: Rect[] = [build];
  for (const t of taken) free = free.flatMap(r => {
    if (over(r, t) < EPS) return [r];
    const x0 = Math.max(r.x, t.x), x1 = Math.min(r.x + r.w, t.x + t.w), y0 = Math.max(r.y, t.y), y1 = Math.min(r.y + r.h, t.y + t.h);
    return [{ x: r.x, y: r.y, w: r.w, h: y0 - r.y }, { x: r.x, y: y1, w: r.w, h: r.y + r.h - y1 }, { x: r.x, y: y0, w: x0 - r.x, h: y1 - y0 }, { x: x1, y: y0, w: r.x + r.w - x1, h: y1 - y0 }].filter(q => q.w > EPS && q.h > EPS);
  });
  return free.filter(r => Math.min(r.w, r.h) >= 2);
}

function floorOf(saved: SavedLayout, input: PlanInput, level: number): Floor {
  const { request, layout } = saved, f = layout.floors[level], road = request.roadSide, shell = layout.footprint, flat = road === 'N' || road === 'S', te = C.extWall, ti = C.intWall;
  const rooms: Room[] = [], asked = new Map(request.rooms.map(r => [r.id, r]));
  const put = (r: LayoutRect & { id: string }, look: Pick<Room, 'name' | 'kind'> & Partial<Room>) => rooms.push({ ...look, id: r.id, x: r.x, y: r.y, w: r.w, h: r.h, cat: catOf(look.name, look.kind), zone: 'C', vz: 'C', inner: { x: r.x, y: r.y, w: r.w, h: r.h }, area: 0 });
  for (const r of f.rooms) { const { type } = asked.get(r.id)!, { name, kind } = saved.looks[r.id]; put(r, { name, kind, ...(type === 'balcony' ? { outdoor: true } : {}), ...(['living', 'dining', 'foyer'].includes(type) ? { transit: true } : {}) }); }
  const dressing = f.extras.filter(r => r.role === 'dress');
  for (const r of f.extras) { const look = EXTRAS[r.role]; put(r, { ...look, ...(r.role === 'porch' && request.parking.cars > 1 ? { name: `Garage (${request.parking.cars} cars)` } : r.role === 'yard' && !level ? { name: 'Open court' } : dressing.length > 1 && r.role === 'dress' ? { name: `Dress ${dressing.indexOf(r) + 1}` } : {}) }); }
  if (!level) {
    saved.outside.forEach((r, k) => put({ ...r, id: `outside-${k}` }, { name: r.name, kind: r.kind, outdoor: true, outside: true }));
    if (saved.ground) freeGround(request.buildable, [shell, ...saved.outside]).forEach((r, k) => put({ ...r, id: `ground-${k}` }, { name: saved.ground!, kind: 'garden', outdoor: true, outside: true }));
  }
  for (const r of rooms) {
    const e = sideContact(r, rooms), cut = (c: string) => c === 'outer' ? te : c === 'partial' ? te / 2 : ti / 2;
    if (isWalledRoom(r)) r.inner = { x: r.x + cut(e.W), y: r.y + cut(e.N), w: Math.max(0, r.w - cut(e.W) - cut(e.E)), h: Math.max(0, r.h - cut(e.N) - cut(e.S)) };
    r.area = sizeOf(r.inner); r.vz = zoneOn(r, shell, input.north); r.zone = zoneOfRect(r, shell);
  }
  const at = new Map(rooms.map(r => [r.id, r]));
  const doors = f.doors.map((d): Door => {
    const r = at.get(d.to)!, w = d.from === null ? C.mainDoor : r.kind === 'bath' ? C.bathDoor : C.door;
    if (d.from === null) {
      const [lo, hi] = flat ? [r.x, r.x + r.w] : [r.y, r.y + r.h], c = Math.max(lo + w / 2 + 0.5, Math.min(hi - w / 2 - 0.5, layout.entry)), line = road === 'N' ? shell.y : road === 'S' ? shell.y + shell.h : road === 'W' ? shell.x : shell.x + shell.w;
      r.entry = true;
      return { id: 'entry', room: r.id, from: null, x: flat ? c : line, y: flat ? line : c, wall: flat ? 'h' : 'v', width: w, t: te, swing: { x: road === 'W' ? 1 : road === 'E' ? -1 : 0, y: road === 'N' ? 1 : road === 'S' ? -1 : 0 }, hinge: 'lo', entry: true };
    }
    const from = at.get(d.from)!, s = stretch(from, r);
    if (!s) throw Error(`No wall between ${from.name} and ${r.name}`);
    if (from.kind === 'bed' && !r.outdoor) r.attach = from.name;
    // A door to a balcony stands at one end of the wall, which leaves the rest of it for the window.
    const end = r.outdoor ? te + 0.5 : 0.5, lo = s.lo + end + w / 2, hi = s.hi - end - w / 2, c = hi < lo ? (s.lo + s.hi) / 2 : lo + (hi - lo) * (r.outdoor ? 0 : saved.place);
    const [a, b] = s.wall === 'v' ? [r.y, r.y + r.h] : [r.x, r.x + r.w], side = (s.wall === 'v' ? r.x : r.y) >= s.at - EPS ? 1 : -1;
    return { id: `d-${r.id}`, room: r.id, from: d.from, x: s.wall === 'v' ? s.at : c, y: s.wall === 'v' ? c : s.at, wall: s.wall, width: w, t: ti, swing: s.wall === 'v' ? { x: side, y: 0 } : { x: 0, y: side }, hinge: c - w / 2 - a <= b - c - w / 2 ? 'lo' : 'hi' };
  });
  const exit = level ? null : emergencyExit({ type: input.type, rooms, doors, shell, ...plotExtent(input), road, width: C.door, extWall: te });
  if (exit) doors.push(exit);
  // A window in every side with enough free wall: clear of the corners, of the walls that meet the side and of doors. As wide as the style wants.
  const windows: Opening[] = [], glass = ARCH_STYLES[input.arch || 'contemporary'].window;
  for (const r of rooms) {
    if (!isWalledRoom(r) || r.kind === 'open' || r.kind === 'lift' || isDarkRoom(r.name)) continue;
    const small = r.kind === 'bath' || r.kind === 'stairs' || /^(Utility|Store|Pantry|Foyer|Dress|Walk-in)/.test(r.name), want = r.kind === 'kitchen' ? C.kitchenWindow * glass : small ? C.smallWindow : C.window * glass;
    let got = 0;
    for (const side of SIDES) {
      const h = side === 'N' || side === 'S', [lo, hi] = h ? [r.x, r.x + r.w] : [r.y, r.y + r.h], line = side === 'N' ? r.y : side === 'S' ? r.y + r.h : side === 'W' ? r.x : r.x + r.w;
      const taken: [number, number][] = [[lo - 9, lo + te], [hi - te, hi + 9]];
      for (const o of rooms) if (o !== r && isWalledRoom(o)) { const s = stretch(r, o); if (s && s.wall === (h ? 'h' : 'v') && near(s.at, line)) taken.push([s.lo - te, s.hi + te]); }
      for (const d of doors) if (d.wall === (h ? 'h' : 'v') && near(h ? d.y : d.x, line)) { const c = h ? d.x : d.y; if (c > lo && c < hi) taken.push([c - d.width / 2 - 0.75, c + d.width / 2 + 0.75]); }
      taken.sort((a, b) => a[0] - b[0]);
      let end = lo, best: [number, number] = [lo, lo];
      for (const [a, b] of taken) { if (a - end > best[1] - best[0]) best = [end, a]; end = Math.max(end, b); }
      const free = best[1] - best[0];
      if (free < (small ? 1.5 : 3)) continue;
      const c = (best[0] + best[1]) / 2;
      windows.push({ id: `w-${r.id}-${side}`, room: r.id, x: h ? c : line, y: h ? line : c, wall: h ? 'h' : 'v', width: Math.min(want, free - 0.5), t: te, type: 'window' }); got++;
    }
    if (!got && small) windows.push({ id: `v-${r.id}`, room: r.id, x: r.inner.x + r.inner.w / 2, y: r.inner.y + r.inner.h / 2, wall: 'h', width: 1, t: 0, type: 'vent' });
  }
  const inside = rooms.filter(r => !r.outside), part = (way: boolean) => sum(inside.filter(r => (r.cat === 'circulation') === way).map(r => r.area)), gross = sizeOf(shell);
  return { label: level ? `Floor ${level}` : 'Ground', rooms, doors, windows, area: { gross, usable: part(false), circulation: part(true), walls: gross - part(true) - part(false) } };
}

// One car fits either way round; two stand side by side, each driving in from the road.
const garageFits = (p: Rect, cars: number, flat: boolean) => cars > 1 ? (flat ? p.w : p.h) >= cars * C.bayW + 0.5 - EPS && (flat ? p.h : p.w) >= C.bayLen - EPS : Math.min(p.w, p.h) >= C.bayW + 0.5 - EPS && Math.max(p.w, p.h) >= C.bayLen - EPS;

// The chosen layout as a Plan, with everything the screens read from one. Throws when the rectangles do not join up.
function draw(saved: SavedLayout, input: PlanInput): Plan {
  const { request, layout } = saved, build = buildableRect(input), shell = { ...layout.footprint }, road = SIDE_OF[input.facing], program = isProgram(input), { plotE, plotN } = plotExtent(input);
  const floors = layout.floors.map((_, level) => floorOf(saved, input, level)), door = floors[0].doors.find(d => d.entry) ?? null, { checks, entrance } = vastuReview({ floors, shell, build, program, roadSide: road, facing: input.facing, door, north: input.north });
  const footprint = sizeOf(shell), plotArea = plotAreaOf(input), porch = floors[0].rooms.find(r => r.kind === 'parking'), total = (k: 'walls' | 'usable' | 'circulation') => sum(floors.map(f => f.area[k]));
  // Dimension chains: the rooms along the road, and those along the side of the house.
  const ground = floors[0].rooms.filter(r => !r.outside), flat = road === 'N' || road === 'S', edges = (list: Room[], k: 'x' | 'y') => [...new Set(list.flatMap(r => [r[k], r[k] + (k === 'x' ? r.w : r.h)]).map(v => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const top = ground.filter(r => flat ? (road === 'N' ? near(r.y, shell.y) : near(r.y + r.h, shell.y + shell.h)) : near(r.y, shell.y)), left = ground.filter(r => flat ? near(r.x, shell.x) : road === 'W' ? near(r.x, shell.x) : near(r.x + r.w, shell.x + shell.w));
  return {
    plotE, plotN, build, shell, type: input.type || 'house', program, setbacks: setbackSides(input.facing, input), roadSide: road, entrance, door: door ? { x: door.x, y: door.y } : { x: build.x + build.w / 2, y: build.y + build.h / 2 },
    floors, checks, issues: [], alternative: null, warnings: [], cols: edges(top, 'x'), rows: edges(left, 'y'),
    parking: request.parking.cars && porch ? { x: porch.x, y: porch.y, w: porch.w, h: porch.h, fits: garageFits(porch, request.parking.cars, flat) } : null,
    footprint, grossBuiltUp: footprint * floors.length, plotArea, openArea: plotArea - footprint, wallsTotal: total('walls'), usableTotal: total('usable'), circulationTotal: total('circulation'),
  };
}

// ---- Checking ----
// Every hard rule a drawn plan breaks, in short codes. rooms: the drawn room of each asked one.
export function problemsOf(request: SolveRequest, plan: Plan, input: PlanInput, rooms: Map<string, Room>, full = true): string[] {
  const out = checkLayout(request, layoutOf(plan, rooms)).map(p => `${p.code}:${p.name}`);
  plan.floors.forEach((f, level) => {
    // Ground inside the house that belongs to no room and cannot be reached, and rooms standing over an open court.
    if (sizeOf(plan.shell) - sum(f.rooms.filter(r => !r.outside).map(r => over(r, plan.shell))) > 2) out.push('dead-space:');
    if (level) for (const r of f.rooms) if (isWalledRoom(r) && plan.floors[level - 1].rooms.some(y => y.kind === 'garden' && over(r, y) > 1)) out.push(`overhang:${r.name}`);
  });
  if (request.parking.cars) {
    const p = plan.floors[0].rooms.find(r => r.kind === 'parking'), s = plan.shell, [a, b] = !p ? [0, 1] : plan.roadSide === 'N' ? [p.y, s.y] : plan.roadSide === 'S' ? [p.y + p.h, s.y + s.h] : plan.roadSide === 'W' ? [p.x, s.x] : [p.x + p.w, s.x + s.w];
    if (!near(a, b) || !(plan.parking?.fits && p && garageFits(p, request.parking.cars, plan.roadSide === 'N' || plan.roadSide === 'S'))) out.push('parking:');
  }
  if (request.lift) {             // one shaft, over itself on every floor
    const shafts = plan.floors.map(f => f.rooms.filter(r => r.kind === 'lift')), { minWidth, minArea } = request.lift;
    if (shafts.some(s => s.length !== 1 || (['x', 'y', 'w', 'h'] as const).some(k => Math.abs(s[0][k] - shafts[0][0][k]) > 0.05) || Math.min(s[0].inner.w, s[0].inner.h) < minWidth - 0.05 || sizeOf(s[0].inner) < minArea - 0.5)) out.push('lift:');
  }
  // The drawing itself, with its furniture, as the editor reviews it.
  if (full) out.push(...validateDoc(planToDoc(plan, input)).filter(f => f.level === 'error').map(f => `drawing:${f.code}`));
  return out;
}
// A door needs its width and half a foot at each end of the wall its two rooms share; towards the open air the thickness of the outer walls there.
function tightDoors(plan: Plan): string[] {
  return plan.floors.flatMap(f => f.doors.filter(d => {
    const v = d.wall === 'v', at = v ? d.x : d.y, c = v ? d.y : d.x, span = (q: Rect) => v ? [q.y, q.y + q.h] : [q.x, q.x + q.w], on = f.rooms.filter(q => !q.outside && (v ? [q.x, q.x + q.w] : [q.y, q.y + q.h]).some(n => near(n, at)) && span(q)[0] < c && span(q)[1] > c);
    const free = Math.min(c - d.width / 2 - Math.max(...on.map(q => span(q)[0])), Math.min(...on.map(q => span(q)[1])) - c - d.width / 2);
    return on.length < (d.entry || d.exit ? 1 : 2) || free < (on.some(q => q.outdoor) ? C.extWall : 0.5) - EPS;
  }).map(d => `door:${d.id}`));
}

const roomsById = (request: SolveRequest, plan: Plan) => { const all = new Map(plan.floors.flatMap(f => f.rooms).map(r => [r.id, r])); return new Map(request.rooms.flatMap(r => { const q = all.get(r.id); return q ? [[r.id, q] as const] : []; })); };
// A saved layout drawn and checked, or null when it breaks any rule.
function sound(saved: SavedLayout, input: PlanInput, full: boolean): Plan | null {
  try {
    const plan = draw(saved, input);
    return tightDoors(plan).length || problemsOf(saved.request, plan, input, roomsById(saved.request, plan), full).length ? null : plan;
  } catch { return null; } // a room, a door or a wall that is not there
}
// The solver's answer as a layout the app can keep. The doors go in the middle of their walls; where that leaves no place for the furniture they are
// tried nearer the ends. The rooms are never touched.
export function acceptLayout(made: Omit<SavedLayout, 'version' | 'key' | 'place' | 'layout'>, layout: SolvedLayout, input: PlanInput): { saved: SavedLayout; plan: Plan; rooms: Map<string, Room> } | null {
  for (const place of [0.5, 0, 1, 0.25, 0.75]) {
    const saved: SavedLayout = { version: 1, key: solvedKey(input), request: made.request, looks: made.looks, outside: made.outside, ground: made.ground, layout, place }, plan = sound(saved, input, true);
    if (plan) return { saved, plan, rooms: roomsById(made.request, plan) };
  }
  return null;
}

// ---- Comparing ----
export type Count = { met: number; of: number };
export type Rating = { score: number; zones: Count; sizes: Count; links: Count; vastu: Count };
const WEIGHT = { zone: 3, size: 1.5, link: 1, vastu: 1.5 };
// How well a plan follows the wishes of the request. The same measure for the planner's layouts and the solver's.
export function ratePlan(request: SolveRequest, plan: Plan, rooms: Map<string, Room>): Rating {
  const count = (): Count => ({ met: 0, of: 0 }), zones = count(), sizes = count(), links = count();
  let score = 0;
  const mark = (c: Count, ok: boolean) => { c.of++; if (ok) c.met++; }, zone = (r: Room, want: Room['vz']) => { const step = zoneStep(r.zone, want); score += WEIGHT.zone * (step === 0 ? 1 : step === 1 ? 0.4 : 0); mark(zones, step === 0); };
  for (const r of request.rooms) {
    const room = rooms.get(r.id)!, want = r.target!.width * r.target!.length, gap = Math.abs(room.area - want) / want;
    zone(room, r.zones![0]); score += WEIGHT.size * Math.max(0, 1 - gap); mark(sizes, gap <= SIZE_CLOSE);
  }
  for (const l of request.links) { const ok = sharedWall(rooms.get(l.a)!, rooms.get(l.b)!) >= LINK_WALL; if (ok) score += WEIGHT.link; mark(links, ok); }
  const stairs = plan.floors[0].rooms.find(r => r.kind === 'stairs');
  if (request.stairs && stairs) zone(stairs, request.stairs.zones[0]);
  const judged = plan.checks.filter(c => c.status !== 'na'), vastu = { met: judged.filter(c => c.status === 'pass').length, of: judged.length };
  if (request.vastu !== 'off') score += WEIGHT.vastu * vastu.met;
  return { score, zones, sizes, links, vastu };
}

// ---- The plan a project shows ----
// The solver layout the person chose, while it still belongs to this plot and these rooms and keeps every rule; otherwise null.
export function solvedPlan(input: PlanInput): Plan | null {
  const s = input.solved;
  if (!s || s.key !== solvedKey(input) || input.shape || validate(input)) return null;
  const b = buildableRect(input), r = s.request.buildable;
  return near(b.x, r.x) && near(b.y, r.y) && near(b.w, r.w) && near(b.h, r.h) && s.request.roadSide === SIDE_OF[input.facing] ? sound(s, input, false) : null;
}
