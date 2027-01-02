// Connects the AI planning advice to the drawing. The AI only wishes for areas, sizes, windows and neighbours; it gives no positions. This file
// reads its plan with suspicion, looks through the layouts the planner's own generator can make for the same rooms, drops every one that breaks
// a hard rule (shared/layout-contract.ts), and offers the one that follows the most wishes. It draws nothing and changes nothing: the answer is a
// PlanInput the person may choose to use, which opens in the 2D editor and the 3D view like any other. No AI, no network, no coins.
import { LAYOUT_CONTRACT_VERSION, LINK_WALL, checkLayout, sharedWall, type LaidOut, type LaidSpace, type LayoutProblem, type LayoutProblemCode, type LayoutSide, type SolveRequest } from '../../../shared/layout-contract.ts';
import { SHARED_ROOM_RULES, SHARED_STAIR_RULE, sharedRoomMinimum, type CompassZone } from '../../../shared/room-rules.ts';
import { ROOM_LABELS, typedRooms, type RoomType } from './architect.ts';
import { planToDoc } from './convert.ts';
import { PLAN_CONFIG, arrangementIds, buildPlan, isProgram, probePlan, programOf, zoneOfRect, type Plan, type PlanInput, type Room, type Space } from './engine.ts';
import { validateDoc } from './validate.ts';

const SIDES: LayoutSide[] = ['N', 'E', 'S', 'W'], ZONES: CompassZone[] = ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'];
const ROAD = { North: 'N', East: 'E', South: 'S', West: 'W' } as const;
const MAX_FLOORS = 4, MAX_ROOMS = 30, MAX_ARRANGEMENTS = 240, NEAR = 0.1;

// Why the design stays as it is. Fixed sentences, so that they are translated.
export const KEPT = {
  unreadable: 'This plan could not be read safely, so it cannot be drawn.',
  impossible: 'This plan asks for rooms that cannot fit this home, so it cannot be drawn.',
  changed: 'This plan was made for a different plot or different rooms, so it cannot be drawn here.',
  unsafe: 'No layout with these rooms passes every safety check on this plot.',
  vastu: 'Every layout closer to this plan breaks more Vastu rules than yours, and you asked for strict Vastu.',
  closest: 'Your layout already follows this plan as closely as the planner can on this plot.',
} as const;
export type KeptReason = keyof typeof KEPT;
// The hard rules a person can do something about, in words, for when no layout passes them all.
export const PROBLEM_WORDS: Partial<Record<LayoutProblemCode, string>> = {
  size: 'A room would be smaller than its smallest size.', window: 'A room that needs daylight would have no window.', passage: 'A passage would be too narrow.',
  access: 'A room could not be reached without going through a private room.', bath: 'An attached bathroom would not open from a bedroom.',
};

// ---- Reading the plan ----
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const listOf = <T extends string>(v: unknown, all: readonly T[]): v is T[] => Array.isArray(v) && v.every(x => (all as readonly unknown[]).includes(x));
const near = (a: unknown, b: number) => num(a) && Math.abs(a - b) <= NEAR;
type Read = { ok: true; request: SolveRequest } | { ok: false; reason: 'unreadable' | 'impossible' };

// The server checked this plan when it was made. It is checked again because it arrives as plain data and may be older than this app.
export function readAdvice(raw: unknown): Read {
  const unreadable: Read = { ok: false, reason: 'unreadable' }, impossible: Read = { ok: false, reason: 'impossible' };
  if (!isObj(raw) || raw.schemaVersion !== 1 || raw.units !== 'ft' || !isObj(raw.buildable) || !Array.isArray(raw.floors) || !Array.isArray(raw.rooms)) return unreadable;
  const b = raw.buildable, floors = raw.floors.length, vastu = isObj(raw.vastu) ? raw.vastu.preference : undefined, road = ROAD[raw.roadSide as keyof typeof ROAD];
  if (!num(b.x) || !num(b.y) || !num(b.w) || !num(b.h) || b.w <= 0 || b.h <= 0 || !road || (vastu !== 'off' && vastu !== 'preferred' && vastu !== 'strict')) return unreadable;
  if (floors < 1 || floors > MAX_FLOORS || !raw.rooms.length || raw.rooms.length > MAX_ROOMS) return unreadable;
  const master = raw.rooms.some(r => isObj(r) && r.type === 'master_bedroom'), long = Math.max(b.w, b.h), short = Math.min(b.w, b.h);
  const rooms: SolveRequest['rooms'] = [], links: SolveRequest['links'] = [], near2 = new Map<string, string[]>();
  for (const r of raw.rooms as unknown[]) {
    if (!isObj(r) || typeof r.id !== 'string' || !r.id || near2.has(r.id) || typeof r.type !== 'string' || !Object.hasOwn(SHARED_ROOM_RULES, r.type) || !Number.isInteger(r.floor) || (r.floor as number) < 0 || (r.floor as number) >= floors) return unreadable;
    if (!ZONES.includes(r.zone as CompassZone) || !listOf(r.windowSides, SIDES) || !Array.isArray(r.adjacentTo) || !isObj(r.target) || !num(r.target.width) || !num(r.target.length)) return unreadable;
    const type = r.type as RoomType, least = sharedRoomMinimum(type, master), { width, length } = r.target, w = Math.min(width, length), l = Math.max(width, length);
    if (w < least.width - NEAR || w * l < least.area - 0.5 || w > short || l > long) return impossible;
    near2.set(r.id, r.adjacentTo.filter((x): x is string => typeof x === 'string'));
    rooms.push({ id: r.id, type, name: typeof r.name === 'string' && r.name ? r.name.slice(0, 60) : ROOM_LABELS[type], floor: r.floor as number, minWidth: least.width, minArea: least.area, needsOuterWall: SHARED_ROOM_RULES[type].light, target: { width: w, length: l }, zones: [r.zone as CompassZone], windowSides: [...new Set(r.windowSides)] });
  }
  for (let f = 0; f < floors; f++) if (rooms.filter(r => r.floor === f).reduce((n, r) => n + r.target!.width * r.target!.length, 0) > b.w * b.h) return impossible;
  const floorOf = new Map(rooms.map(r => [r.id, r.floor]));
  for (const [a, list] of near2) for (const to of list) {
    if (!floorOf.has(to) || to === a || floorOf.get(to) !== floorOf.get(a)) return unreadable;
    // Which rooms touch is a wish: the generator decides which bedroom gets a bathroom. That a bathroom opens from *a* bedroom is a hard rule.
    if (!links.some(l => (l.a === a && l.b === to) || (l.a === to && l.b === a))) links.push({ a, b: to, kind: 'preferred' });
  }
  const s = raw.stairs;
  if (floors > 1 ? !isObj(s) || !ZONES.includes(s.zone as CompassZone) : isObj(s)) return unreadable;
  const cars = isObj(raw.parking) && num(raw.parking.cars) ? raw.parking.cars : 0;
  return { ok: true, request: {
    version: LAYOUT_CONTRACT_VERSION, seed: 0, timeLimitMs: 0, buildable: { x: b.x, y: b.y, w: b.w, h: b.h }, blocked: [], roadSide: road, floors, walls: { outer: PLAN_CONFIG.extWall, inner: PLAN_CONFIG.intWall }, rooms, links,
    ...(isObj(s) ? { stairs: { zones: [s.zone as CompassZone], minWidth: SHARED_STAIR_RULE.width, minArea: SHARED_STAIR_RULE.area } } : {}), parking: { cars }, vastu,
  } };
}

// ---- A generated plan as a layout of the asked rooms ----
export const zoneStep = (a: CompassZone, b: CompassZone) => { const at = (z: CompassZone) => { const k = ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'].indexOf(z); return [k % 3, Math.floor(k / 3)]; }, [p, q] = [at(a), at(b)]; return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); };
const areaGap = (got: number, want: number) => Math.abs(got - want) / want;
const isBath = (type: RoomType) => type === 'attached_bathroom';

// Gives every asked room one drawn room of the same type and floor, the best placed first. Null when the rooms are not the same.
function matchRooms(request: SolveRequest, plan: Plan): Map<string, Room> | null {
  const out = new Map<string, Room>();
  for (let f = 0; f < request.floors; f++) {
    const drawn = typedRooms(plan, f).typed, asked = request.rooms.filter(r => r.floor === f);
    if (drawn.length !== asked.length) return null;
    // Bathrooms after the bedrooms, so that each goes with its own bedroom where that is possible.
    for (const type of [...new Set(asked.map(r => r.type))].sort((a, b) => Number(isBath(a)) - Number(isBath(b)))) {
      const want = asked.filter(r => r.type === type), have = drawn.filter(d => d.type === type).map(d => d.room);
      if (want.length !== have.length) return null;
      const pairs = want.flatMap(r => have.map(room => {
        const beside = isBath(type) ? request.links.filter(l => l.a === r.id || l.b === r.id).map(l => out.get(l.a === r.id ? l.b : l.a)).filter(x => x !== undefined) : [];
        return { r, room, cost: zoneStep(room.zone, r.zones![0]) + Math.min(1, areaGap(room.area, r.target!.width * r.target!.length)) + (isBath(type) && !beside.some(b => sharedWall(b, room) >= LINK_WALL) ? 3 : 0) };
      })).sort((a, b) => a.cost - b.cost);
      const used = new Set<Room>();
      for (const p of pairs) if (!out.has(p.r.id) && !used.has(p.room)) { out.set(p.r.id, p.room); used.add(p.room); }
    }
  }
  return out;
}

const windowSidesOf = (plan: Plan, floor: number, r: Room): LayoutSide[] => {
  const sides = plan.floors[floor].windows.filter(w => w.room === r.id && w.type === 'window').map((w): LayoutSide => w.wall === 'h' ? (Math.abs(w.y - r.y) < Math.abs(w.y - r.y - r.h) ? 'N' : 'S') : Math.abs(w.x - r.x) < Math.abs(w.x - r.x - r.w) ? 'W' : 'E');
  return SIDES.filter(s => sides.includes(s));
};
// The plan in the shared contract's terms. Exported for the tests.
export function laidOut(request: SolveRequest, plan: Plan): { layout: LaidOut; rooms: Map<string, Room> } | null {
  const rooms = matchRooms(request, plan);
  return rooms && { rooms, layout: layoutOf(plan, rooms) };
}
// rooms: the drawn room of each asked one. Whatever else is drawn is told apart by its kind and name.
export function layoutOf(plan: Plan, rooms: Map<string, Room>): LaidOut {
  const idOf = new Map([...rooms].map(([id, r]) => [r.id, id]));
  return { footprint: plan.shell, floors: plan.floors.map((f, floor) => ({
    floor, doors: f.doors.filter(d => !d.exit).map(d => ({ from: d.from === null ? null : idOf.get(d.from) ?? d.from, to: idOf.get(d.room) ?? d.room })),
    spaces: f.rooms.map((r): LaidSpace => {
      const open = r.outside || r.kind === 'parking' || r.kind === 'garden' || r.kind === 'pool';
      return { id: idOf.get(r.id) ?? r.id, name: r.name, role: idOf.has(r.id) ? 'room' : open ? 'open' : r.kind === 'stairs' ? 'stairs' : /^(Passage|Corridor)/i.test(r.name) ? 'passage' : 'other', rect: { x: r.x, y: r.y, w: r.w, h: r.h }, clear: r.inner, windows: windowSidesOf(plan, floor, r), ...(r.outdoor ? { openAir: true } : {}) };
    }),
  })) };
}

// ---- How well a layout follows the wishes ----
export type Unmet = { room: string; floor: number; kind: 'zone' | 'size' | 'window' | 'link'; want: string; got: string };
export type Match = { zones: Count; sizes: Count; windows: Count; links: Count; vastu: Count; score: number; unmet: Unmet[] };
type Count = { met: number; of: number };
export const SIZE_CLOSE = 0.15; // "close to the suggested size": the clear area within 15%
const WEIGHT = { zone: 3, size: 1.5, window: 1, link: 1, vastu: 1.5 };

function matchOf(request: SolveRequest, plan: Plan, rooms: Map<string, Room>): Match {
  const unmet: Unmet[] = [], count = (): Count => ({ met: 0, of: 0 }), zones = count(), sizes = count(), windows = count(), links = count();
  let score = 0;
  const mark = (c: Count, ok: boolean, miss: Unmet) => { c.of++; if (ok) c.met++; else unmet.push(miss); };
  const zone = (name: string, floor: number, want: CompassZone, got: CompassZone) => { const step = zoneStep(got, want); score += WEIGHT.zone * (step === 0 ? 1 : step === 1 ? 0.4 : 0); mark(zones, step === 0, { room: name, floor, kind: 'zone', want, got }); };
  for (const r of request.rooms) {
    const room = rooms.get(r.id)!, want = r.target!.width * r.target!.length, gap = areaGap(room.area, want), sides = windowSidesOf(plan, r.floor, room);
    // The compass area is that of the house, as in the Vastu review, also where the house is smaller than the ground it may stand on.
    zone(r.name, r.floor, r.zones![0], room.zone);
    score += WEIGHT.size * Math.max(0, 1 - gap); mark(sizes, gap <= SIZE_CLOSE, { room: r.name, floor: r.floor, kind: 'size', want: String(Math.round(want)), got: String(Math.round(room.area)) });
    if (r.windowSides?.length) { const have = r.windowSides.filter(s => sides.includes(s)); score += WEIGHT.window * have.length / r.windowSides.length; mark(windows, have.length === r.windowSides.length, { room: r.name, floor: r.floor, kind: 'window', want: r.windowSides.filter(s => !have.includes(s)).join(', '), got: '' }); }
  }
  for (const l of request.links) {
    const a = request.rooms.find(r => r.id === l.a)!, ok = sharedWall(rooms.get(l.a)!, rooms.get(l.b)!) >= LINK_WALL;
    if (ok) score += WEIGHT.link;
    mark(links, ok, { room: a.name, floor: a.floor, kind: 'link', want: request.rooms.find(r => r.id === l.b)!.name, got: '' });
  }
  const stairs = plan.floors[0].rooms.find(r => r.kind === 'stairs');
  if (request.stairs && stairs) zone('Stairs', 0, request.stairs.zones[0], zoneOfRect(stairs, plan.shell));
  const judged = plan.checks.filter(c => c.status !== 'na'), vastu = { met: judged.filter(c => c.status === 'pass').length, of: judged.length };
  if (request.vastu !== 'off') score += WEIGHT.vastu * vastu.met;
  return { zones, sizes, windows, links, vastu, score, unmet };
}

// ---- The room sizes the AI suggested, for homes laid out from a list of room sizes ----
// Only where the planner suggested the sizes itself: sizes the person typed are never changed.
function sizedPrograms(input: PlanInput, request: SolveRequest, plan: Plan): Space[][] {
  if (!isProgram(input) || input.program?.length) return [];
  const base = programOf(input), half = (n: number) => Math.round(n * 2) / 2, walls = PLAN_CONFIG.extWall / 2 + PLAN_CONFIG.intWall / 2, typeOf = new Map<string, RoomType>();
  plan.floors.forEach((_, f) => typedRooms(plan, f).typed.forEach(({ room, type }) => typeOf.set(room.name, type)));
  const sized = (part: number) => base.map(s => {
    // Several rooms of one entry share a size, so they get the average of what was suggested for their type.
    const types = new Set([...typeOf].filter(([name]) => name === s.name || name.startsWith(`${s.name} `)).map(([, type]) => type)), want = request.rooms.filter(r => types.has(r.type));
    if (types.size !== 1 || !want.length) return s;
    const mean = (k: 'width' | 'length') => want.reduce((n, r) => n + r.target![k], 0) / want.length + walls, w = mean('width'), l = mean('length'), [sw, sl] = s.w <= s.l ? [w, l] : [l, w];
    return { ...s, w: half(s.w + (sw - s.w) * part), l: half(s.l + (sl - s.l) * part) };
  });
  return [sized(1), sized(0.5)];
}

// ---- The answer ----
export type AiLayout =
  | { ok: true; input: PlanInput; plan: Plan; now: Match; next: Match }
  | { ok: false; reason: KeptReason; now?: Match; problems?: LayoutProblem[] };

export const followed = (m: Match) => m.zones.met + m.sizes.met + m.windows.met + m.links.met;
const errorFree = (p: Plan) => !p.issues.some(x => x.level === 'error');
const failed = (p: Plan) => p.checks.filter(c => c.status === 'fail').length;

export function layoutFromAdvice(input: PlanInput, plan: Plan, raw: unknown): AiLayout {
  const read = readAdvice(raw);
  if (!read.ok) return read;
  const { request } = read, plot = (raw as Obj).plot, b = request.buildable;
  // The plan must be for this plot, these margins and these rooms, whatever the screen believes.
  if (input.shape || !isObj(plot) || !near(plot.w, plan.plotE) || !near(plot.h, plan.plotN) || request.roadSide !== plan.roadSide || request.floors !== plan.floors.length
    || !near(b.x, plan.build.x) || !near(b.y, plan.build.y) || !near(b.w, plan.build.w) || !near(b.h, plan.build.h)) return { ok: false, reason: 'changed' };
  const mine = laidOut(request, plan);
  if (!mine) return { ok: false, reason: 'changed' };
  const now = matchOf(request, plan, mine.rooms), mineSafe = errorFree(plan) && !checkLayout(request, mine.layout).length;

  const base: PlanInput = { ...input }, found: { input: PlanInput; match: Match }[] = [], broken = new Map<LayoutProblemCode, LayoutProblem>();
  delete base.variant;
  let strictLoss = false;
  for (const from of [base, ...sizedPrograms(base, request, plan).map(program => ({ ...base, program }))]) for (const variant of arrangementIds(from, MAX_ARRANGEMENTS)) {
    const next = { ...from, variant }, p = probePlan(next);
    if (!errorFree(p)) continue;
    const laid = laidOut(request, p);
    if (!laid) continue; // a study that became a store, a missing bathroom: not the rooms that were asked for
    const problems = checkLayout(request, laid.layout);
    // A covered car space the design has now is never given up.
    if (problems.length || (plan.parking?.fits && !p.parking?.fits)) { problems.forEach(x => broken.has(x.code) || broken.set(x.code, x)); continue; }
    const match = matchOf(request, p, laid.rooms);
    // Only a layout that follows more of the plan is worth offering, not one that only scores a little better.
    if (mineSafe && (match.score <= now.score || followed(match) <= followed(now))) continue;
    if (request.vastu === 'strict' && failed(p) > failed(plan)) { strictLoss = true; continue; }
    found.push({ input: next, match });
  }
  found.sort((x, y) => y.match.score - x.match.score);
  // What will be drawn is checked too: the same document opens in the 2D editor and the 3D view.
  for (const x of found.slice(0, 6)) {
    const next = buildPlan(x.input);
    if (errorFree(next) && !validateDoc(planToDoc(next, x.input)).some(f => f.level === 'error')) return { ok: true, input: x.input, plan: next, now, next: x.match };
  }
  if (strictLoss) return { ok: false, reason: 'vastu', now };
  return mineSafe ? { ok: false, reason: 'closest', now } : { ok: false, reason: 'unsafe', now, problems: [...broken.values()] };
}
