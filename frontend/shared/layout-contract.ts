// The agreement between whoever asks for a floor plan and whoever makes one. The Home Planner's own generator makes them
// (buyer/src/planner/engine.ts), and so does the OR-Tools solver (backend/solver), which the app reaches through LayoutSolver
// (buyer/src/planner/solver/). Every layout, whoever made it, passes checkLayout, which knows nothing about how it was made.
// Plain types and pure functions: no UI, no network.
// Lengths are feet. x runs east and y runs south from the plot's north-west corner. Floor 0 is the ground floor.
import { PASSAGE_MIN_WIDTH, type CompassZone, type SharedRoomType } from './room-rules';

export const LAYOUT_CONTRACT_VERSION = 1;
export type LayoutRect = { x: number; y: number; w: number; h: number };
export type LayoutSide = 'N' | 'E' | 'S' | 'W';
export type SolveRoom = {
  id: string; type: SharedRoomType; name: string; floor: number;
  minWidth: number; minArea: number; needsOuterWall: boolean; // hard: the smallest clear size, and a window
  target?: { width: number; length: number }; zones?: CompassZone[]; windowSides?: LayoutSide[]; // wishes
  door?: 'bedroom' | 'any'; // a store room: 'bedroom' opens from a bedroom only (a walk-in wardrobe), 'any' from a bedroom too; without it, from a hall or the kitchen
};
export type SolveRequest = {
  version: typeof LAYOUT_CONTRACT_VERSION; seed: number; timeLimitMs: number; // for a solver: the same seed gives the same answer
  buildable: LayoutRect; blocked: LayoutRect[]; roadSide: LayoutSide; floors: number; walls: { outer: number; inner: number };
  rooms: SolveRoom[]; links: { a: string; b: string; kind: 'required' | 'preferred' }[]; // rooms that share a wall
  stairs?: { zones: CompassZone[]; minWidth: number; minArea: number }; lift?: { minWidth: number; minArea: number }; parking: { cars: number }; vastu: 'off' | 'preferred' | 'strict';
};
// A finished layout the solver may begin from. halls, dressing and yards: the most passages, dressing rooms and open courts of a floor.
export const START_ROLES = ['room', 'stairs', 'passage', 'porch', 'yard', 'dress', 'lift'] as const;
export type StartRect = LayoutRect & { role: (typeof START_ROLES)[number]; id?: string }; // id: of the asked room, for role 'room'
export type SolveStart = { start: { house: LayoutRect; floors: StartRect[][] }; halls: number; dressing: number; yards: number };
// extras: what nobody asks for by name but a home needs. They and the rooms fill the footprint exactly.
export const EXTRA_ROLES = ['stairs', 'passage', 'porch', 'yard', 'dress', 'lift'] as const;
export type SolvedFloor = {
  floor: number; rooms: (LayoutRect & { id: string })[];
  extras: (LayoutRect & { id: string; role: (typeof EXTRA_ROLES)[number] })[]; doors: { from: string | null; to: string }[]; // from null: the main door
};
export type SolvedLayout = { footprint: LayoutRect; entry: number; floors: SolvedFloor[] }; // entry: the middle of the main door, along the road wall
export type SolveResult =
  | ({ status: 'optimal' | 'feasible'; relaxed: string[]; ms: number } & SolvedLayout)
  | { status: 'infeasible'; conflicts: string[] } // no layout keeps every hard rule; what stands in the way, in words
  | { status: 'timeout' } // none was found in time, which does not mean that there is none
  | { status: 'busy' } | { status: 'unavailable' } // not now: too many at once; not set up or not reachable
  | { status: 'error' };
export interface LayoutSolver { solve(request: SolveRequest, starts: SolveStart[], signal?: AbortSignal): Promise<SolveResult> }

// ---- A finished layout, with what is needed to check it ----
// rect: the space with its share of the walls, so neighbours touch; clear: inside its walls.
// role: 'room' was asked for (id is its request ID), 'other' is enclosed but was not, 'open' has no walls of its own (a lawn, a porch).
// openAir: no walls towards the outside (a balcony), so a window may look onto it.
export type LaidSpace = { id: string; name: string; role: 'room' | 'passage' | 'stairs' | 'other' | 'open'; rect: LayoutRect; clear: LayoutRect; windows: LayoutSide[]; openAir?: boolean };
export type LaidFloor = { floor: number; spaces: LaidSpace[]; doors: { from: string | null; to: string }[] }; // from null: from outside
export type LaidOut = { footprint: LayoutRect; floors: LaidFloor[] };
export type LayoutProblemCode = 'floors' | 'missing' | 'extra' | 'boundary' | 'blocked' | 'overlap' | 'size' | 'window' | 'passage' | 'access' | 'bath' | 'link' | 'stairs';
export type LayoutProblem = { code: LayoutProblemCode; floor: number; name: string };

const SLACK = 0.05; // feet: rounding, not a real gap
const overlap = (a: LayoutRect, b: LayoutRect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const inside = (r: LayoutRect, of: LayoutRect) => r.x >= of.x - SLACK && r.y >= of.y - SLACK && r.x + r.w <= of.x + of.w + SLACK && r.y + r.h <= of.y + of.h + SLACK;
// The length of wall two spaces share.
export function sharedWall(a: LayoutRect, b: LayoutRect): number {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return Math.abs(x) <= SLACK && y > SLACK ? y : Math.abs(y) <= SLACK && x > SLACK ? x : 0;
}
export const LINK_WALL = 1; // rooms are "next to each other" when they share at least this much wall

// Every hard rule of the request that the layout breaks. An empty list means it is safe to draw.
export function checkLayout(request: SolveRequest, layout: LaidOut): LayoutProblem[] {
  const out: LayoutProblem[] = [], asked = new Map(request.rooms.map(r => [r.id, r])), stairs: LayoutRect[] = [];
  if (layout.floors.length !== request.floors) out.push({ code: 'floors', floor: 0, name: '' });
  const seen = new Map<string, number>();
  for (const f of layout.floors) {
    const add = (code: LayoutProblemCode, name: string) => { if (!out.some(p => p.code === code && p.floor === f.floor && p.name === name)) out.push({ code, floor: f.floor, name }); };
    const byId = new Map(f.spaces.map(s => [s.id, s]));
    f.spaces.forEach((s, k) => {
      if (![s.rect, s.clear].every(r => [r.x, r.y, r.w, r.h].every(Number.isFinite)) || s.rect.w <= 0 || s.rect.h <= 0) { add('size', s.name); return; }
      if (!inside(s.rect, request.buildable)) add('boundary', s.name);
      if (s.role !== 'open' && request.blocked.some(b => overlap(s.rect, b) > SLACK)) add('blocked', s.name);
      for (const other of f.spaces.slice(k + 1)) if (overlap(s.rect, other.rect) > SLACK) add('overlap', s.name);
      const width = Math.min(s.clear.w, s.clear.h), area = s.clear.w * s.clear.h, tooSmall = (w: number, a: number) => width < w - SLACK || area < a - 0.5;
      if (s.role === 'passage' && width < PASSAGE_MIN_WIDTH - SLACK) add('passage', s.name);
      if (s.role === 'stairs') { stairs.push(s.rect); if (request.stairs && tooSmall(request.stairs.minWidth, request.stairs.minArea)) add('size', s.name); }
      if (s.role !== 'room') return;
      const room = asked.get(s.id);
      if (!room || room.floor !== f.floor || seen.has(s.id)) { add('extra', s.name); return; }
      seen.set(s.id, f.floor);
      if (tooSmall(room.minWidth, room.minArea)) add('size', s.name);
      if (room.needsOuterWall && !s.windows.length) add('window', s.name);
      if ((room.type === 'attached_bathroom' || room.door === 'bedroom') && !f.doors.some(d => d.to === s.id && /bedroom/.test(asked.get(d.from ?? '')?.type ?? ''))) add('bath', s.name);
    });
    // A way in to every space: from the entrance on the ground floor, from the stairs above. Nobody walks through a bedroom, bathroom or
    // kitchen, except to a space that has no other door (its own bathroom, a wash area).
    const next = new Map<string, string[]>(), join = (a: string, b: string) => next.set(a, [...(next.get(a) ?? []), b]);
    for (const d of f.doors) if (d.from !== null) { join(d.from, d.to); join(d.to, d.from); }
    const start = f.floor === 0 ? f.doors.filter(d => d.from === null).map(d => d.to) : f.spaces.filter(s => s.role === 'stairs').map(s => s.id);
    const reached = new Set(start), queue = [...start];
    while (queue.length) {
      const id = queue.shift()!, privateRoom = /bedroom|bathroom|kitchen/.test(asked.get(id)?.type ?? '') && !start.includes(id);
      for (const to of next.get(id) ?? []) if (!reached.has(to) && (!privateRoom || new Set(next.get(to)).size === 1)) { reached.add(to); queue.push(to); }
    }
    for (const s of f.spaces) if (s.role !== 'open' && !reached.has(s.id)) add('access', s.name);
    for (const l of request.links) if (l.kind === 'required' && asked.get(l.a)?.floor === f.floor) { const a = byId.get(l.a), b = byId.get(l.b); if (!a || !b || sharedWall(a.rect, b.rect) < LINK_WALL) add('link', asked.get(l.a)!.name); }
    // A window has to be on a side that is not against another walled space.
    for (const s of f.spaces) for (const side of s.windows) {
      const r = s.rect, vertical = side === 'E' || side === 'W', length = vertical ? r.h : r.w;
      const strip: LayoutRect = side === 'N' ? { ...r, y: r.y - 0.5, h: 0.5 } : side === 'S' ? { ...r, y: r.y + r.h, h: 0.5 } : side === 'W' ? { ...r, x: r.x - 0.5, w: 0.5 } : { ...r, x: r.x + r.w, w: 0.5 };
      const covered = f.spaces.filter(o => o !== s && o.role !== 'open' && !o.openAir && overlap(strip, o.rect) > SLACK).reduce((n, o) => n + (vertical ? Math.min(r.y + r.h, o.rect.y + o.rect.h) - Math.max(r.y, o.rect.y) : Math.min(r.x + r.w, o.rect.x + o.rect.w) - Math.max(r.x, o.rect.x)), 0);
      if (covered > length - 1.5) add('window', s.name);
    }
  }
  for (const r of request.rooms) if (!seen.has(r.id)) out.push({ code: 'missing', floor: r.floor, name: r.name });
  // One staircase, over itself on every floor.
  if (request.floors > 1 && (stairs.length < request.floors || stairs.some(s => (['x', 'y', 'w', 'h'] as const).some(k => Math.abs(s[k] - stairs[0][k]) > SLACK)))) out.push({ code: 'stairs', floor: 0, name: '' });
  return out;
}
