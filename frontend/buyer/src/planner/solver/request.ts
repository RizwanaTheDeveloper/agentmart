// The Home Planner's side of the OR-Tools solver, on the way in: a home's plot and rooms as a SolveRequest (shared/layout-contract.ts), and the
// planner's own layouts as places for the solver to begin from. Pure functions, no network.
import { LAYOUT_CONTRACT_VERSION, type SolveRequest, type SolveRoom, type SolveStart, type StartRect } from '../../../../shared/layout-contract.ts';
import { SOLVER_LIMITS } from '../../../../shared/layout-solver-rules.ts';
import { SHARED_LIFT_RULE, SHARED_ROOM_RULES, SHARED_STAIR_RULE, sharedRoomMinimum, type SharedRoomType } from '../../../../shared/room-rules.ts';
import { laidOut } from '../ai-layout.ts';
import { typedRooms } from '../architect.ts';
import { PLAN_CONFIG, arrangementIds, isProgram, isTurned, probePlan, programOf, zoneOfRect, type Plan, type PlanInput, type Rect, type Room } from '../engine.ts';
import { NEIGHBOURS, SOLVER_TYPES, STAND_INS, isSpareRoom, typicalSize, wishedZones } from './rules.ts';
import type { RoomLook, SavedLayout } from './saved.ts';

// Why a home is not sent to the solver. Fixed sentences, so that they are translated.
export const NOT_FOR_SOLVER = {
  type: 'This kind of building is laid out by the planner itself.',
  shape: 'This search works for rectangular plots only.',
  floors: 'This search works for homes of up to 3 floors.',
  cars: 'This search can place up to two covered car spaces, and your home has more.',
  rooms: 'This home has a room this search cannot place yet, such as a courtyard or stairs to the terrace.',
  many: 'This search works for homes with up to 40 rooms.',
} as const;
export type NotForSolver = keyof typeof NOT_FOR_SOLVER;
export type Asked = Pick<SavedLayout, 'looks' | 'outside' | 'ground'> & { request: SolveRequest; rooms: Map<string, Room>; standIns: Set<string> };
export type AskedResult = ({ ok: true } & Asked) | { ok: false; reason: NotForSolver };

// Everything that shapes the layout. A saved solver layout is only used while this stays the same.
export const solvedKey = (i: PlanInput) => JSON.stringify([i.width, i.depth, i.shape, i.facing, i.front, i.rear, i.left, i.right, i.levels, i.bedrooms, i.bathrooms, i.parking, i.style, i.type, i.arch, i.customSizes, i.program, i.balcony, i.utilityRoom, i.terraceStairs, i.duplex, i.vastu, i.variant, ...(i.north ? [i.north] : [])].map(v => v ?? null));
// Whether the planner screen offers the search at all for this kind of building.
export const solverPlans = (i: PlanInput) => SOLVER_TYPES[i.type || 'house'].solver;

const round = (n: number) => Math.round(n * 100) / 100;
const walls = PLAN_CONFIG.extWall / 2 + PLAN_CONFIG.intWall / 2;
const CIRCULATION = ['stairs', 'lift', 'parking', 'open', 'garden', 'pool'];
// The share of the ground rooms can fill once walls and passages are taken off, and what stairs and a car porch need (sq ft).
const FILL = 0.8, STAIRS = 100, LIFT = 50, PORCH = 160;

// The planner may leave an open terrace on one floor with rooms of the floor above standing over it. Two ways to put that right, nothing else moves:
// a room of the same size comes down into the terrace, which goes up in its place; or the terrace goes up through the floor above as well, and the
// rooms of that row share what is left of it. Whether they are still large enough is for the solver to see.
export function settled(plan: Plan): Plan {
  const close = (a: number, b: number) => Math.abs(a - b) < 0.6, floors = plan.floors.map(f => ({ ...f, rooms: [...f.rooms] })), over = (a: Rect, b: Rect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.1;
  const place = (r: Room, to: Rect): Room => ({ ...r, ...to, inner: { x: to.x + r.inner.x - r.x, y: to.y + r.inner.y - r.y, w: r.inner.w + to.w - r.w, h: r.inner.h + to.h - r.h }, zone: zoneOfRect(to, plan.shell), vz: zoneOfRect(to, plan.shell) });
  let moved = false;
  for (let f = 2; f < floors.length; f++) floors[f - 1].rooms.forEach((low, i) => {
    const up = floors[f].rooms, above = up.filter(r => r.kind !== 'garden' && !r.outside && over(r, low)), high = above[0], rect = { x: low.x, y: low.y, w: low.w, h: low.h };
    if (low.kind !== 'garden' || low.outside || !high || above.some(r => CIRCULATION.includes(r.kind))) return;
    if (above.length === 1 && (['x', 'y', 'w', 'h'] as const).every(k => close(high[k], low[k])) && !up.some(r => r.attach === high.name || r.attach === high.id) && !floors[f].doors.some(d => d.from === high.id)) {
      floors[f - 1].rooms[i] = { ...place(high, rect), id: low.id }; up[up.indexOf(high)] = { ...place(low, { x: high.x, y: high.y, w: high.w, h: high.h }), id: high.id }; moved = true;
      return;
    }
    // The row of rooms the terrace ends: everything between the same two walls, from one end of the house or the stairs to the other.
    for (const [x, y, w, h] of [['x', 'y', 'w', 'h'], ['y', 'x', 'h', 'w']] as const) {
      const inside = up.filter(r => !r.outside && !CIRCULATION.includes(r.kind) && r[y] > low[y] - 0.1 && r[y] + r[h] < low[y] + low[h] + 0.1);
      // One room, or several one behind the other, from wall to wall.
      const row = inside.filter(r => close(inside.filter(q => close(q[x], r[x]) && close(q[w], r[w])).reduce((n, q) => n + q[h], 0), low[h]));
      if (!above.every(r => row.includes(r))) continue;
      // Only the rooms that follow each other without a gap from the terrace's end of the row.
      const first = close(Math.min(...above.map(r => r[x])), low[x]), ends = [...row].sort((p, q) => first ? p[x] - q[x] : q[x] + q[w] - p[x] - p[w]), run: Room[] = [];
      let at = first ? low[x] : low[x] + low[w];
      for (const r of ends) { if (first ? r[x] > at + 0.1 : r[x] + r[w] < at - 0.1) break; run.push(r); at = first ? Math.max(at, r[x] + r[w]) : Math.min(at, r[x]); }
      const from = first ? low[x] : at, to = first ? at : low[x] + low[w], scale = (to - from - low[w]) / (to - from), start = first ? from + low[w] : from;
      if (!above.every(r => run.includes(r)) || scale < 0.5) continue;
      for (const r of run) up[up.indexOf(r)] = place(r, { ...{ x: r.x, y: r.y, w: r.w, h: r.h }, [x]: start + (r[x] - from) * scale, [w]: r[w] * scale });
      up.push({ ...low, id: `${low.id}-up${f}` }); moved = true;
      return;
    }
  });
  return moved ? { ...plan, floors } : plan;
}

// A home as the solver is asked for it. The rooms are those of the planner's own layout, each on its floor, so nothing asked for is lost.
export function askedOf(input: PlanInput, drawnPlan: Plan): AskedResult {
  const plan = settled(drawnPlan), no = (reason: NotForSolver): AskedResult => ({ ok: false, reason });
  if (!solverPlans(input)) return no('type');
  if (input.shape) return no('shape');
  if (plan.floors.length > SOLVER_LIMITS.floors) return no('floors');
  const program = isProgram(input) ? programOf(input) : [], vastu = input.vastu !== false && !isTurned(input), road = plan.roadSide;
  // A garage is planned for the cars it was drawn for, never for fewer.
  const space = (name: string) => Number(/\((\d+) cars\)/.exec(name)?.[1] ?? 1), spaces = program.filter(s => s.kind === 'parking' && s.zone !== 'outdoor').reduce((n, s) => n + s.count * space(s.name), 0);
  const cars = Math.max(spaces, ...plan.floors[0].rooms.filter(r => r.kind === 'parking' && !r.outside).map(r => space(r.name)), input.parking ? 1 : 0), lifts = plan.floors[0].rooms.filter(r => r.kind === 'lift').length;
  if (cars > SOLVER_LIMITS.cars) return no('cars');
  if (lifts > 1) return no('rooms');
  if (program.some(s => s.kind === 'garden' && s.zone !== 'outdoor') || plan.floors.length === 1 && plan.floors[0].rooms.some(r => r.kind === 'stairs')) return no('rooms');

  const found: { room: Room; floor: number; type: SharedRoomType; least: { width: number; area: number }; window: boolean; standIn: boolean }[] = [];
  const typed = plan.floors.map((_, floor) => typedRooms(plan, floor).typed), master = typed.flat().some(t => t.type === 'master_bedroom');
  for (const [floor, { rooms }] of plan.floors.entries()) for (const room of rooms) {
    // A walk-in wardrobe the person's list has is a room of its own; a dressing corner the generator added is not.
    if (room.outside || CIRCULATION.includes(room.kind) || isSpareRoom(room.name)) continue;
    const type = typed[floor].find(t => t.room === room)?.type, other = type ? undefined : STAND_INS.find(s => s.match.test(room.name));
    if (type) found.push({ room, floor, type, least: isProgram(input) ? SHARED_ROOM_RULES[type] : sharedRoomMinimum(type, master), window: SHARED_ROOM_RULES[type].light, standIn: false });
    else if (other) found.push({ room, floor, type: other.as, least: other, window: other.window, standIn: true });
    else if (!/^(Landing|Upper hall|Lift hall)/.test(room.name)) return no('rooms'); // a landing is only the way from the stairs
  }
  if (!found.length || found.length > SOLVER_LIMITS.rooms) return no('many');

  const outside = plan.floors[0].rooms.filter(r => r.outside && r.kind !== 'garden').map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, name: r.name, kind: r.kind })), lawn = plan.floors[0].rooms.find(r => r.outside && r.kind === 'garden')?.name;
  const seen = new Map<string, number>(), rooms: SolveRoom[] = [], looks: Record<string, RoomLook> = {}, drawn = new Map<string, Room>(), standIns = new Set<string>();
  for (const { room, floor, type, least, window, standIn } of found) {
    const group = `${type}-${floor}`, k = seen.get(group) ?? 0, id = `${group}-${k}`, zones = wishedZones(type, road, vastu), asked = program.find(s => s.name === room.name || room.name.replace(/ \d+$/, '') === s.name), typical = typicalSize(type);
    seen.set(group, k + 1);
    // The size to aim for: what the person's room list says, inside the walls; for the automatic home a typical size.
    const [a, b] = asked ? [asked.w - walls, asked.l - walls] : isProgram(input) ? [room.inner.w, room.inner.h] : [typical.w, typical.l];
    const width = Math.max(least.width, Math.min(a, b)), length = Math.max(width, Math.max(a, b), least.area / width);
    // Rooms of one type each wish for the next good zone, so they do not all want the same corner.
    // A walk-in wardrobe opens from its bedroom. A plain store may too, as the box rooms the planner puts behind a bedroom do; a pantry may not.
    const door = type !== 'store' ? undefined : /^Walk-in/.test(room.name) ? 'bedroom' as const : /^Store/.test(room.name) ? 'any' as const : undefined;
    rooms.push({ ...(door ? { door } : {}), id, type, name: room.name, floor, minWidth: least.width, minArea: least.area, needsOuterWall: window, target: { width, length }, zones: zones.map((_, n) => zones[(n + k) % zones.length]), windowSides: [] });
    looks[id] = { name: room.name, kind: room.kind }; drawn.set(id, room); if (standIn) standIns.add(id);
  }
  // Wishes that cannot all fit would only push the rooms about: they are brought down together, never below the smallest size.
  const ground = plan.build.w * plan.build.h - outside.reduce((n, r) => n + r.w * r.h, 0);
  for (let floor = 0; floor < plan.floors.length; floor++) {
    const here = rooms.filter(r => r.floor === floor), want = here.reduce((n, r) => n + r.target!.width * r.target!.length, 0), room = ground * FILL - (plan.floors.length > 1 ? STAIRS + lifts * LIFT : 0) - (floor === 0 ? cars * PORCH : 0), f = Math.sqrt(Math.min(1, Math.max(0.1, room / want)));
    for (const r of here) { const width = Math.max(r.minWidth, r.target!.width * f), length = Math.max(width, r.target!.length * f, r.minArea / width); r.target = { width: round(width + 0.005), length: round(length + 0.005) }; }
  }
  const links: SolveRequest['links'] = [];
  for (let floor = 0; floor < plan.floors.length; floor++) for (const [p, q] of NEIGHBOURS) { const a = rooms.find(r => r.floor === floor && r.type === p), b = rooms.find(r => r.floor === floor && r.type === q); if (a && b) links.push({ a: a.id, b: b.id, kind: 'preferred' }); }
  const wardrobe = rooms.find(r => /^Walk-in/.test(r.name)), bed = wardrobe && rooms.find(r => r.type === 'master_bedroom' && r.floor === wardrobe.floor);
  if (wardrobe && bed) links.push({ a: bed.id, b: wardrobe.id, kind: 'preferred' });
  return {
    ok: true, looks, outside, ground: lawn ? (/lawn/i.test(lawn) ? 'Lawn' : lawn) : null, rooms: drawn, standIns,
    request: {
      version: LAYOUT_CONTRACT_VERSION, seed: 1, timeLimitMs: 0, buildable: { ...plan.build }, blocked: outside.map(({ x, y, w, h }) => ({ x, y, w, h })), roadSide: road, floors: plan.floors.length,
      walls: { outer: PLAN_CONFIG.extWall, inner: PLAN_CONFIG.intWall }, rooms, links, parking: { cars }, vastu: vastu ? 'preferred' : 'off',
      ...(plan.floors.length > 1 ? { stairs: { zones: vastu ? [...SHARED_STAIR_RULE.good] : wishedZones('store', road, false), minWidth: SHARED_STAIR_RULE.width, minArea: SHARED_STAIR_RULE.area } } : {}),
      ...(lifts && plan.floors.length > 1 ? { lift: { minWidth: SHARED_LIFT_RULE.width, minArea: SHARED_LIFT_RULE.area } } : {}),
    },
  };
}

// The drawn room of every asked one in another layout of the same home, or null when that layout has other rooms.
export function roomsIn({ request, standIns }: Asked, plan: Plan): Map<string, Room> | null {
  const has = (id: string) => !standIns.has(id), usual: SolveRequest = { ...request, rooms: request.rooms.filter(r => has(r.id)), links: request.links.filter(l => has(l.a) && has(l.b)) };
  const laid = laidOut(usual, plan);
  if (!laid) return null;
  const out = new Map(laid.rooms), used = new Set<Room>();
  for (const r of request.rooms) if (standIns.has(r.id)) {
    const room = plan.floors[r.floor]?.rooms.find(q => q.name === r.name && !used.has(q));
    if (!room) return null;
    used.add(room); out.set(r.id, room);
  }
  // Rooms of one type are told apart by their names: a pantry is not the store, though both are store rooms. Of the same name, the nearest in size.
  const groups = new Map<string, SolveRoom[]>();
  for (const r of request.rooms) { const key = `${r.floor} ${r.type} ${standIns.has(r.id)}`; groups.set(key, [...(groups.get(key) ?? []), r]); }
  for (const group of groups.values()) {
    const have = group.map(r => out.get(r.id)!), names = (list: { name: string }[]) => list.map(r => r.name).sort().join('|');
    if (group.length < 2 || names(group) !== names(have)) continue;
    const gap = (r: SolveRoom, q: Room) => Math.abs(q.area - r.target!.width * r.target!.length), free = new Set(have);
    for (const r of group) { const q = [...free].filter(q => q.name === r.name).sort((a, b) => gap(r, a) - gap(r, b))[0]; free.delete(q); out.set(r.id, q); }
  }
  return out;
}

// A layout of the planner as a place to begin from, or null when it has a room the solver knows nothing about.
export function startFrom(asked: Asked, plan: Plan): SolveStart | null {
  const rooms = roomsIn(asked, plan);
  if (!rooms) return null;
  const idOf = new Map([...rooms].map(([id, r]) => [r, id])), floors: StartRect[][] = [];
  for (const f of plan.floors) {
    const out: StartRect[] = [];
    for (const r of f.rooms) {
      if (r.outside) continue;
      const id = idOf.get(r), role = id ? 'room' : r.kind === 'stairs' ? 'stairs' : r.kind === 'lift' ? 'lift' : r.kind === 'parking' ? 'porch' : r.kind === 'garden' ? 'yard' : r.kind === 'open' || /^(Landing|Upper hall|Lift hall)/.test(r.name) ? 'passage' : isSpareRoom(r.name) ? 'dress' : null;
      if (!role) return null;
      out.push({ role, x: r.x, y: r.y, w: r.w, h: r.h, ...(id ? { id } : {}) });
    }
    floors.push(out);
  }
  const { x, y, w, h } = plan.shell, most = (role: StartRect['role']) => Math.max(...floors.map(f => f.filter(r => r.role === role).length));
  return { start: { house: { x, y, w, h }, floors }, halls: most('passage'), dressing: most('dress'), yards: most('yard') };
}

const MAX_ARRANGEMENTS = 240;
// The layouts the solver begins from: the present one first, then the planner's other arrangements of the same rooms, the soundest first.
export function startsFor(asked: Asked, input: PlanInput, plan: Plan, rate: (plan: Plan, rooms: Map<string, Room>) => number): SolveStart[] {
  const first = startFrom(asked, settled(plan)), same = (s: SolveStart) => JSON.stringify(s.start), seen = new Set(first ? [same(first)] : []), found: { start: SolveStart; broken: number; score: number }[] = [], from: PlanInput = { ...input };
  delete from.variant; delete from.solved;
  for (const variant of arrangementIds(from, MAX_ARRANGEMENTS)) {
    const p = settled(probePlan({ ...from, variant })), start = startFrom(asked, p);
    if (!start || seen.has(same(start))) continue;
    seen.add(same(start));
    found.push({ start, broken: p.issues.filter(x => x.level === 'error').length, score: rate(p, roomsIn(asked, p)!) });
  }
  found.sort((a, b) => a.broken - b.broken || b.score - a.score);
  return [...(first ? [first] : []), ...found.map(f => f.start)].slice(0, SOLVER_LIMITS.starts);
}
