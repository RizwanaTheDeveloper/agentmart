// Which room sides are outer walls and which are inner walls, from where the rooms are. Shared by the layout engine
// (engine.ts, layout.ts) and the plan document converter (convert.ts), so the generator, the 2D editor and the 3D view agree.
// Lengths in feet; x runs east (or across the frontage), y south (or away from the road). Pure functions.
export type Rect = { x: number; y: number; w: number; h: number };
export type Side = 'N' | 'E' | 'S' | 'W';
type Walled = { kind?: string; outdoor?: boolean; outside?: boolean };
const EPS = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;

// Rooms with walls of their own: not a car porch, lawn, pool or open courtyard.
export const isWalledRoom = (r: Walled) => !r.outdoor && !r.outside && r.kind !== 'parking';
// Which sides of a room are outer walls: sides that no other walled room touches along any of their length.
export function outerSides(r: Rect, rooms: (Rect & Walled)[]): Record<Side, boolean> {
  const c = sideContact(r, rooms);
  return { N: c.N === 'outer', E: c.E === 'outer', S: c.S === 'outer', W: c.W === 'outer' };
}
// How much of each side other walled rooms touch: none (an outer wall, outside face on the side), most of it (an inner wall),
// or less than half (mostly against the outside, for example beside a car porch: an outer wall centred on the side).
// model.ts sideThickness reads the drawn walls the same way, so clear sizes agree.
export type Contact = 'outer' | 'partial' | 'shared';
const TIE = 1; // ft
export function sideContact(r: Rect, rooms: (Rect & Walled)[]): Record<Side, Contact> {
  const others = rooms.filter(o => o !== r && isWalledRoom(o));
  const cover = (lo: number, hi: number, spans: [number, number][]): Contact => {
    const parts = spans.map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)] as [number, number]).filter(([a, b]) => b - a > EPS).sort((p, q) => p[0] - q[0]);
    if (!parts.length) return 'outer';
    let reach = lo, covered = 0;
    for (const [a, b] of parts) { covered += Math.max(0, b - Math.max(a, reach)); reach = Math.max(reach, b); }
    // Mostly open (outer wall) or mostly against rooms (inner walls); within a foot of even, the outer wall's thickness counts,
    // as model.ts sideThickness does (there the outer wall's corner takes a few inches of the inner stretch).
    return covered * 2 < hi - lo + TIE ? 'partial' : 'shared';
  };
  return {
    N: cover(r.x, r.x + r.w, others.filter(o => near(o.y + o.h, r.y)).map(o => [o.x, o.x + o.w])),
    S: cover(r.x, r.x + r.w, others.filter(o => near(o.y, r.y + r.h)).map(o => [o.x, o.x + o.w])),
    W: cover(r.y, r.y + r.h, others.filter(o => near(o.x + o.w, r.x)).map(o => [o.y, o.y + o.h])),
    E: cover(r.y, r.y + r.h, others.filter(o => near(o.x, r.x + r.w)).map(o => [o.y, o.y + o.h])),
  };
}

// The compass ninth (of the building b) that holds most of rectangle r: the zones the Vastu review uses.
export type Zone = 'NW' | 'N' | 'NE' | 'W' | 'C' | 'E' | 'SW' | 'S' | 'SE';
export function zoneOfRect(r: Rect, b: Rect): Zone {
  const grid: Zone[][] = [['NW', 'N', 'NE'], ['W', 'C', 'E'], ['SW', 'S', 'SE']];
  let best: Zone = 'C', bestA = -1;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const x0 = b.x + b.w * col / 3, x1 = b.x + b.w * (col + 1) / 3, y0 = b.y + b.h * row / 3, y1 = b.y + b.h * (row + 1) / 3;
    const a = Math.max(0, Math.min(r.x + r.w, x1) - Math.max(r.x, x0)) * Math.max(0, Math.min(r.y + r.h, y1) - Math.max(r.y, y0));
    if (a > bestA + EPS) { bestA = a; best = grid[row][col]; }
  }
  return best;
}
