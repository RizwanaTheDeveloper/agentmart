// Compass directions on a plan: the 3 × 3 zones and the 9 × 9 Vastu Purusha Mandala, laid over a building or plot by true north.
// The drawing's own axes are x to the right and y down. `north` is how far true north is turned clockwise from the top of the
// drawing, in degrees (0: north is up). Any length unit. Pure functions.
import type { CompassZone } from '../../../shared/room-rules.ts';

export type Zone = CompassZone;
type P = { x: number; y: number };
export const ZONES: Zone[] = ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'];
export const ZONE_WORDS: Record<Zone, string> = { NW: 'north-west', N: 'north', NE: 'north-east', W: 'west', C: 'centre', E: 'east', SW: 'south-west', S: 'south', SE: 'south-east' };
const ROUND: Zone[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// Kept between -45 and 45 degrees: the side the road is on covers the rest of the circle.
export const NORTH_MAX = 45;
export const cleanNorth = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? Math.max(-NORTH_MAX, Math.min(NORTH_MAX, Math.round(v))) || 0 : 0;
// The true bearing (0 north, 90 east) of a direction on the drawing, and its nearest compass point.
export const bearingOf = (v: P, north = 0) => ((Math.atan2(v.x, -v.y) * 180 / Math.PI - north) % 360 + 360) % 360;
export const pointOf = (bearing: number): Zone => ROUND[Math.round((bearing % 360 + 360) % 360 / 45) % 8];
export const directionOf = (v: P, north = 0) => pointOf(bearingOf(v, north) + 1e-9);
const OUT = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
export const sideFaces = (side: keyof typeof OUT, north = 0) => directionOf(OUT[side], north);

// The square-to-the-compass box round a footprint: x0, y0, w, h are in compass coordinates (x east, y south).
export type Frame = { cos: number; sin: number; x0: number; y0: number; w: number; h: number };
export const toCompass = (p: P, f: Pick<Frame, 'cos' | 'sin'>): P => ({ x: p.x * f.cos + p.y * f.sin, y: -p.x * f.sin + p.y * f.cos });
export const fromCompass = (p: P, f: Pick<Frame, 'cos' | 'sin'>): P => ({ x: p.x * f.cos - p.y * f.sin, y: p.x * f.sin + p.y * f.cos });
export function frameOf(pts: P[], north = 0): Frame {
  const a = north * Math.PI / 180, turn = { cos: Math.cos(a), sin: Math.sin(a) }, q = pts.map(p => toCompass(p, turn)), xs = q.map(p => p.x), ys = q.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { ...turn, x0, y0, w: Math.max(1e-6, Math.max(...xs) - x0), h: Math.max(1e-6, Math.max(...ys) - y0) };
}
const cell = (v: number, from: number, size: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v - from) / size * n + 1e-9)));
export function zoneAt(p: P, f: Frame): Zone { const q = toCompass(p, f); return ZONES[cell(q.y, f.y0, f.h, 3) * 3 + cell(q.x, f.x0, f.w, 3)]; }

// Cuts a polygon to one side of a line: keeps points where (along x or y) the value is below or above `at`.
function cut(pts: P[], axis: 'x' | 'y', at: number, below: boolean): P[] {
  const out: P[] = [], inside = (p: P) => below ? p[axis] <= at : p[axis] >= at;
  pts.forEach((a, k) => {
    const b = pts[(k + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (at - a[axis]) / (b[axis] - a[axis]); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  });
  return out;
}
const areaOf = (pts: P[]) => Math.abs(pts.reduce((n, a, k) => { const b = pts[(k + 1) % pts.length]; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
// How much of a room's floor lies in each zone (shares adding up to 1), largest first. The outer zones reach past the frame, so a
// porch or lawn beside the building counts for the side it is on.
export function zoneShares(pts: P[], f: Frame): { zone: Zone; share: number }[] {
  const q = pts.map(p => toCompass(p, f)), out: { zone: Zone; share: number }[] = []; let all = 0;
  for (let row = 0; row < 3; row++) {
    let strip = q;
    if (row > 0) strip = cut(strip, 'y', f.y0 + f.h * row / 3, false);
    if (row < 2) strip = cut(strip, 'y', f.y0 + f.h * (row + 1) / 3, true);
    for (let col = 0; col < 3; col++) {
      let part = strip;
      if (col > 0) part = cut(part, 'x', f.x0 + f.w * col / 3, false);
      if (col < 2) part = cut(part, 'x', f.x0 + f.w * (col + 1) / 3, true);
      const a = part.length > 2 ? areaOf(part) : 0;
      if (a > 1e-9) { out.push({ zone: ZONES[row * 3 + col], share: a }); all += a; }
    }
  }
  return out.map(z => ({ ...z, share: z.share / all })).filter(z => z.share > 0.005).sort((a, b) => b.share - a.share);
}
// The corners of a grid cell (n × n over the frame) on the drawing.
export function cellPts(f: Frame, n: number, col: number, row: number): P[] {
  const x = f.x0 + f.w * col / n, y = f.y0 + f.h * row / n, w = f.w / n, h = f.h / n;
  return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }].map(p => fromCompass(p, f));
}

// ---- The 9 × 9 mandala (Paramasayika, 81 padas) ----
// The 32 outer padas clockwise from the north-east corner. Names and spellings differ between books.
const RING = ['Shikhi', 'Parjanya', 'Jayanta', 'Indra', 'Surya', 'Satya', 'Bhrisha', 'Antariksha', 'Anila', 'Pusha', 'Vitatha', 'Grihakshata', 'Yama', 'Gandharva', 'Bhringaraja', 'Mriga',
  'Pitara', 'Dauvarika', 'Sugriva', 'Pushpadanta', 'Varuna', 'Asura', 'Shosha', 'Papayakshma', 'Roga', 'Naga', 'Mukhya', 'Bhallata', 'Soma', 'Bhujanga', 'Aditi', 'Diti'];
// The padas books most often name for a main door.
const DOOR_PADAS = new Set(['Jayanta', 'Indra', 'Vitatha', 'Grihakshata', 'Sugriva', 'Pushpadanta', 'Mukhya', 'Bhallata', 'Soma']);
export type Pada = { col: number; row: number; name: string; outer: boolean; door: boolean };
export function padaAt(col: number, row: number): Pada {
  const outer = col === 0 || row === 0 || col === 8 || row === 8;
  if (outer) { const k = col === 8 ? row : row === 8 ? 16 - col : col === 0 ? 24 - row : 24 + col, name = RING[k]; return { col, row, name, outer, door: DOOR_PADAS.has(name) }; }
  const band = (n: number) => n < 3 ? 0 : n < 6 ? 1 : 2, name = [['Rudra · Rajayakshma', 'Prithvidhara', 'Apa · Apavatsa'], ['Mitra', 'Brahma', 'Aryaman'], ['Indra · Jaya', 'Vivasvan', 'Savita · Savitra']][band(row)][band(col)];
  return { col, row, name, outer, door: false };
}
export function padaOf(p: P, f: Frame): Pada { const q = toCompass(p, f); return padaAt(cell(q.x, f.x0, f.w, 9), cell(q.y, f.y0, f.h, 9)); }
// The outer pada a door stands in: the one nearest to it on the edge of the mandala.
export function doorPada(p: P, f: Frame): Pada {
  const q = toCompass(p, f), col = cell(q.x, f.x0, f.w, 9), row = cell(q.y, f.y0, f.h, 9), u = (q.x - f.x0) / f.w, v = (q.y - f.y0) / f.h;
  const d = [v, 1 - u, 1 - v, u], k = d.indexOf(Math.min(...d));
  return k === 0 ? padaAt(col, 0) : k === 1 ? padaAt(8, row) : k === 2 ? padaAt(col, 8) : padaAt(0, row);
}
