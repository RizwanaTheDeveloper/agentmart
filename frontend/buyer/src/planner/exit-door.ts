// The emergency exit of a villa, mansion, apartment building, shop or theatre: one door on the ground floor from a part of
// the building everybody can reach to the open air, on a side away from the main door. Used by the layout engine (engine.ts)
// and by the layouts of the layout search (solver/plan.ts). Lengths in feet; x runs east, y south. Pure functions.
import { isWalledRoom, sideContact, type Rect, type Side } from './walls.ts';
import type { Door, Room } from './engine.ts';

const EXIT_TYPES = new Set(['villa', 'mansion', 'apartment', 'shop', 'theatre']);
export const needsExit = (type?: string) => EXIT_TYPES.has(type ?? 'house');

const WAY_OUT = 2; // ft of open ground needed outside the door
const APART = 1 / 3; // of the building's diagonal: how far the exit should be from the main door
const WINDOW = 4.3; // ft of the same wall left for the room's window when it has no other outer wall
const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;
const meet = (a: Rect, b: Rect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
const swingBox = (d: Pick<Door, 'x' | 'y' | 'wall' | 'width' | 'swing'>): Rect => d.wall === 'h'
  ? { x: d.x - d.width / 2, y: Math.min(d.y, d.y + d.swing.y * d.width), w: d.width, h: d.width }
  : { x: Math.min(d.x, d.x + d.swing.x * d.width), y: d.y - d.width / 2, w: d.width, h: d.width };

// The rooms an exit may open from, best first. Never through a bedroom, bathroom, flat, shop or store: those can be locked.
function rank(r: Room, type: string): number | null {
  if (!isWalledRoom(r) || ['bed', 'bath', 'unit', 'lift', 'stairs', 'garden', 'pool', 'pooja'].includes(r.kind)) return null;
  if (type === 'theatre' && /^Auditorium/.test(r.name)) return 0; // straight out of the hall
  if (r.entry) return 2;
  if (r.kind === 'open' || /^(Corridor|Passage|Lobby|Lift hall)/.test(r.name)) return 1;
  if (r.kind === 'living') return 3;
  if (r.kind === 'kitchen') return 4;
  return /^Utility/.test(r.name) ? 5 : null;
}

export function emergencyExit(p: { type?: string; rooms: Room[]; doors: Door[]; shell: Rect; plotE: number; plotN: number; road: Side; width: number; extWall: number }): Door | null {
  if (!needsExit(p.type)) return null;
  const { rooms, shell, width: w, extWall: te } = p, main = p.doors.find(d => d.entry), far = Math.hypot(shell.w, shell.h);
  let best: Door | null = null, least = Infinity;
  for (const r of rooms) {
    const order = rank(r, p.type!); if (order === null) continue;
    const contact = sideContact(r, rooms);
    for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
      if (side === p.road || contact[side] !== 'outer') continue;
      const flat = side === 'N' || side === 'S', out = side === 'S' || side === 'E' ? 1 : -1;
      const line = side === 'N' ? r.y : side === 'S' ? r.y + r.h : side === 'W' ? r.x : r.x + r.w, from = flat ? r.x : r.y, to = from + (flat ? r.w : r.h);
      // Clear of the corners: of the outer wall's thickness there, or of a partition beside a corridor.
      const corner = (c: Side) => contact[c] === 'outer' ? te + 0.5 : 0.5, lo = from + corner(flat ? 'W' : 'N') + w / 2, hi = to - corner(flat ? 'E' : 'S') - w / 2;
      if (hi < lo - 1e-9) continue;
      for (const c of [(lo + hi) / 2, lo, hi]) {
        const x = flat ? c : line, y = flat ? line : c;
        const ground = (deep: number): Rect => flat ? { x: c - w / 2, y: out > 0 ? line : line - deep, w, h: deep } : { x: out > 0 ? line : line - deep, y: c - w / 2, w: deep, h: w };
        // Open ground: inside the plot, clear of the building, a parked car and the pool. A lawn is fine; a closed courtyard leads nowhere.
        const free = (deep: number) => { const g = ground(deep); return g.x >= -1e-6 && g.y >= -1e-6 && g.x + g.w <= p.plotE + 1e-6 && g.y + g.h <= p.plotN + 1e-6 && !rooms.some(o => (!o.outside || o.kind === 'pool' || o.kind === 'parking') && meet(g, o)); };
        if (!free(WAY_OUT)) continue;
        // The leaf opens outwards, the way people leave; inwards only where the margin is too narrow for it.
        const turn = free(w) ? out : -out, door: Door = { id: 'exit', room: r.id, from: null, x, y, wall: flat ? 'h' : 'v', width: w, t: te, swing: flat ? { x: 0, y: turn } : { x: turn, y: 0 }, hinge: 'lo', exit: true };
        if (p.doors.some(d => d.wall === door.wall && near(flat ? d.y : d.x, line) && Math.abs((flat ? d.x : d.y) - c) < (d.width + w) / 2 + 0.5)) continue;
        const away = main ? Math.hypot(x - main.x, y - main.y) / far : 1, daylight = r.kind !== 'living' && r.kind !== 'kitchen' || (['N', 'E', 'S', 'W'] as Side[]).some(q => q !== side && contact[q] === 'outer') || Math.max(c - from, to - c) - w / 2 - te >= WINDOW, clash = turn !== out && p.doors.some(d => !d.open && meet(swingBox(d), swingBox(door)));
        const cost = order * 100 + (clash ? 150 : 0) + (daylight ? 0 : 200) + (away < APART ? 250 : 0) - away * 60;
        if (cost < least - 1e-9) { least = cost; best = door; }
      }
    }
  }
  return best;
}
