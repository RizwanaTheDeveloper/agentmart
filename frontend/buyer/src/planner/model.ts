// The editable iSmart Realty house-plan document: what the 2D editor changes, the 3D view draws and the server stores.
// Plain data, no UI. Lengths are centimetres; x runs east, y runs south, (0, 0) is the plot's north-west corner.
// Rooms are polygons. Walls are worked out from the room outlines (a shared edge is one internal wall, an edge with one
// room is an external wall) plus any walls drawn by hand. Doors and windows sit on a wall at a point, so moving a room
// can carry them along. The format is versioned: add optional fields only, so older saves still open.
import type { PlanInput, RoomKind } from './engine.ts';
import { cleanPrefs, type VastuPrefs } from './vastu-rules.ts';
import { cleanNorth } from './compass.ts';

export type Pt = { x: number; y: number };
export type Side = 'N' | 'E' | 'S' | 'W';
export type DocRoom = { id: string; name: string; kind: RoomKind; pts: Pt[]; outdoor?: boolean; walls?: boolean }; // walls: false = no walls (porch, lawn)
export type DocWall = { id: string; a: Pt; b: Pt; t: number };
export type DoorStyle = 'single' | 'double' | 'sliding' | 'opening' | 'main' | 'exit'; // exit: the emergency exit
export type WindowStyle = 'standard' | 'sliding' | 'fixed' | 'french';
// angle: direction of the wall in degrees (0 = east-west, 90 = north-south). The door leaf swings to the wall's left
// (normal = (-sin, cos)) unless flip; it is hinged at the wall's start unless hingeEnd.
export type DocOpening = { id: string; kind: 'door' | 'window'; style: DoorStyle | WindowStyle; x: number; y: number; angle: number; width: number; height: number; sill?: number; flip?: boolean; hingeEnd?: boolean };
export type DocItem = { id: string; cat: string; x: number; y: number; rot: number; w: number; d: number; h?: number; name?: string };
export type DocLabel = { id: string; x: number; y: number; text: string; size?: number };
export type DocDim = { id: string; a: Pt; b: Pt; off: number };
export type DocFloor = { id: string; name: string; level: number; height: number; ext: number; int: number; rooms: DocRoom[]; walls: DocWall[]; openings: DocOpening[]; items: DocItem[]; labels: DocLabel[]; dims: DocDim[] };
// pts: an irregular plot's boundary (w × h is then its extent), with one edge on the road side; inset: its area inside the
// setbacks. A rectangular plot has neither.
export type DocPlot = { w: number; h: number; setbacks: Record<Side, number>; road: Side; road2?: Side; pts?: Pt[]; inset?: Pt[] }; // road2: the second road of a corner plot
export type PlanDoc = { kind: 'ismart-house-plan'; version: 1; name: string; unit: 'ft' | 'm'; plot: DocPlot; floors: DocFloor[]; grid: number; source?: PlanInput; updatedAt?: string;
  outsideStairs?: boolean; // stairs outside the house up to the roof terrace, where a wall has room beside it (outside-stairs.ts)
  north?: number; // degrees true north is turned clockwise from the top of the drawing (compass.ts); none: north is up
  vastu?: VastuPrefs }; // how the person wants the Vastu rules read (vastu-rules.ts)

export const CM_PER_FT = 30.48;
export const SQCM_PER_SQFT = CM_PER_FT * CM_PER_FT;
export const ftToCm = (ft: number) => ft * CM_PER_FT;
export const DEFAULT_EXT = 22.86, DEFAULT_INT = 11.43, DEFAULT_HEIGHT = 304.8; // 9 in and 4.5 in walls, 10 ft floor to floor

let counter = 0;
export const newId = (prefix: 'r' | 'w' | 'o' | 'f' | 'l' | 'd' | 'fl') => `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const ID_KINDS: Record<string, 'room' | 'wall' | 'opening' | 'item' | 'label' | 'dim'> = { r: 'room', w: 'wall', o: 'opening', f: 'item', l: 'label', d: 'dim' };
export const kindOfId = (id: string) => id.startsWith('fl_') ? 'floor' as const : id[1] === '_' ? ID_KINDS[id[0]] ?? null : null;

export function emptyFloor(level: number, name = level === 0 ? 'Ground' : `Floor ${level}`): DocFloor {
  return { id: newId('fl'), name, level, height: DEFAULT_HEIGHT, ext: DEFAULT_EXT, int: DEFAULT_INT, rooms: [], walls: [], openings: [], items: [], labels: [], dims: [] };
}
export function emptyDoc(name = 'My house plan', w = ftToCm(30), h = ftToCm(40)): PlanDoc {
  return { kind: 'ismart-house-plan', version: 1, name, unit: 'ft', plot: { w, h, setbacks: { N: 0, E: 0, S: 0, W: 0 }, road: 'E' }, floors: [emptyFloor(0)], grid: CM_PER_FT / 2 };
}

// ---- Reading a saved or received document safely ----
const num = (v: unknown, d: number) => typeof v === 'number' && Number.isFinite(v) ? v : d;
const pt = (v: unknown): Pt | null => v && typeof v === 'object' && Number.isFinite((v as Pt).x) && Number.isFinite((v as Pt).y) ? { x: (v as Pt).x, y: (v as Pt).y } : null;
const str = (v: unknown, d: string) => typeof v === 'string' ? v.slice(0, 200) : d;
const arr = <T>(v: unknown, f: (x: unknown) => T | null): T[] => Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : [];
const SIDES: Side[] = ['N', 'E', 'S', 'W'];

// Fills defaults and drops anything malformed. Unknown extra fields on the document are kept.
// A closed outline of at least three points, or null.
const outline = (v: unknown): Pt[] | null => { if (!Array.isArray(v) || v.length < 3) return null; const ps = v.map(pt); return ps.every(Boolean) ? ps as Pt[] : null; };
export function normalizeDoc(raw: unknown): PlanDoc | null {
  if (!raw || typeof raw !== 'object' || (raw as PlanDoc).kind !== 'ismart-house-plan') return null;
  const r = raw as PlanDoc, base = emptyDoc();
  const plot = r.plot && typeof r.plot === 'object' ? r.plot : base.plot;
  const floors = arr<DocFloor>(r.floors, f => {
    if (!f || typeof f !== 'object') return null;
    const x = f as DocFloor;
    return {
      ...x, id: str(x.id, newId('fl')), name: str(x.name, 'Floor'), level: num(x.level, 0), height: num(x.height, DEFAULT_HEIGHT), ext: num(x.ext, DEFAULT_EXT), int: num(x.int, DEFAULT_INT),
      rooms: arr(x.rooms, v => { const q = v as DocRoom; const pts = arr(q?.pts, pt); return q && pts.length >= 3 ? { ...q, id: str(q.id, newId('r')), name: str(q.name, 'Room'), kind: (typeof q.kind === 'string' ? q.kind : 'room') as RoomKind, pts } : null; }),
      walls: arr(x.walls, v => { const q = v as DocWall, a = pt(q?.a), b = pt(q?.b); return a && b ? { id: str(q.id, newId('w')), a, b, t: num(q.t, DEFAULT_INT) } : null; }),
      openings: arr(x.openings, v => { const q = v as DocOpening; return q && (q.kind === 'door' || q.kind === 'window') && Number.isFinite(q.x) && Number.isFinite(q.y) ? { ...q, id: str(q.id, newId('o')), angle: num(q.angle, 0), width: num(q.width, 90), height: num(q.height, q.kind === 'door' ? 210 : 120) } : null; }),
      items: arr(x.items, v => { const q = v as DocItem; return q && typeof q.cat === 'string' && Number.isFinite(q.x) && Number.isFinite(q.y) ? { ...q, id: str(q.id, newId('f')), rot: num(q.rot, 0), w: num(q.w, 60), d: num(q.d, 60) } : null; }),
      labels: arr(x.labels, v => { const q = v as DocLabel; return q && Number.isFinite(q.x) && Number.isFinite(q.y) ? { ...q, id: str(q.id, newId('l')), text: str(q.text, 'Label') } : null; }),
      dims: arr(x.dims, v => { const q = v as DocDim, a = pt(q?.a), b = pt(q?.b); return a && b ? { id: str(q.id, newId('d')), a, b, off: num(q.off, 0) } : null; }),
    };
  });
  const out: PlanDoc = {
    ...r, kind: 'ismart-house-plan', version: 1, name: str(r.name, base.name), unit: r.unit === 'm' ? 'm' : 'ft', grid: num(r.grid, base.grid),
    plot: { w: Math.max(100, num(plot.w, base.plot.w)), h: Math.max(100, num(plot.h, base.plot.h)), road: SIDES.includes(plot.road) ? plot.road : 'E', setbacks: { N: num(plot.setbacks?.N, 0), E: num(plot.setbacks?.E, 0), S: num(plot.setbacks?.S, 0), W: num(plot.setbacks?.W, 0) },
      ...(SIDES.includes(plot.road2 as Side) && plot.road2 !== plot.road ? { road2: plot.road2 } : {}),
      ...(outline(plot.pts) ? { pts: outline(plot.pts)! } : {}), ...(outline(plot.pts) && outline(plot.inset) ? { inset: outline(plot.inset)! } : {}) },
    floors: floors.length ? floors : base.floors,
  };
  const north = cleanNorth(r.north); if (north) out.north = north; else delete out.north;
  const prefs = cleanPrefs(r.vastu); if (prefs) out.vastu = prefs; else delete out.vastu;
  return out;
}

// ---- Geometry ----
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export function polygonArea(pts: Pt[]) { let s = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
export function centroid(pts: Pt[]): Pt {
  let a = 0, cx = 0, cy = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length], f = p.x * q.y - q.x * p.y; a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f; }
  if (Math.abs(a) < 1e-9) return { x: pts.reduce((n, p) => n + p.x, 0) / pts.length, y: pts.reduce((n, p) => n + p.y, 0) / pts.length };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}
export function bounds(pts: Pt[]) { const xs = pts.map(p => p.x), ys = pts.map(p => p.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
export function pointInPolygon(p: Pt, pts: Pt[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside; }
  return inside;
}
// Distance from p to segment ab, and the position along it (0 at a, 1 at b).
export function projectOnSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0, q = { x: a.x + dx * t, y: a.y + dy * t };
  return { t, point: q, d: dist(p, q) };
}
export const isRect = (pts: Pt[]) => pts.length === 4 && pts.every((p, k) => { const q = pts[(k + 1) % 4]; return Math.abs(p.x - q.x) < 0.01 || Math.abs(p.y - q.y) < 0.01; });
export const rectPts = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
export const sqft = (sqcm: number) => sqcm / SQCM_PER_SQFT;

// A wall piece to draw and build: from a to b, thickness t. ext: on the outside of the building. manual: the hand-drawn wall it came from.
export type WallSeg = { a: Pt; b: Pt; t: number; ext: boolean; manual?: string };
const KEY = (v: number) => Math.round(v * 10) / 10;

// Walls of one floor: every room outline edge becomes wall, overlapping edges merge (two rooms = internal wall), plus hand-drawn walls.
// ---- Compound wall gates: the plot's wall on the road side has a car gate in front of the car porch and a walk-in gate in
// line with the main door, so the car can come in and out. Positions are along the road edge, from its start point (roadEdge).
export type Gate = { from: number; to: number; kind: 'car' | 'walk' };
export const GATE = { car: 300, carMax: 450, walk: 120, pillar: 30 }; // cm: car gate 10–15 ft, walk-in gate 4 ft, gate pillars 1 ft
export function roadEdge(plot: DocPlot): [Pt, Pt] {
  const { w, h, road } = plot;
  if (plot.pts) {
    // An irregular plot: its edge on the road side of its extent, running the same way as a rectangle's would.
    const on = (p: Pt) => Math.abs(road === 'N' ? p.y : road === 'S' ? p.y - h : road === 'E' ? p.x - w : p.x) < 0.5;
    const k = plot.pts.findIndex((p, j) => on(p) && on(plot.pts![(j + 1) % plot.pts!.length]));
    if (k >= 0) {
      const a = plot.pts[k], b = plot.pts[(k + 1) % plot.pts.length], key = (p: Pt) => road === 'N' ? p.x : road === 'E' ? p.y : road === 'S' ? -p.x : -p.y;
      return key(a) <= key(b) ? [a, b] : [b, a];
    }
  }
  return road === 'N' ? [{ x: 0, y: 0 }, { x: w, y: 0 }] : road === 'E' ? [{ x: w, y: 0 }, { x: w, y: h }] : road === 'S' ? [{ x: w, y: h }, { x: 0, y: h }] : [{ x: 0, y: h }, { x: 0, y: 0 }];
}
// Distance along the road edge from its start.
const alongRoad = (plot: DocPlot, p: Pt) => { const [a, b] = roadEdge(plot), l = dist(a, b) || 1; return ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l; };
export function compoundGates(doc: PlanDoc): Gate[] {
  const plot = doc.plot, [ra, rb] = roadEdge(plot), len = dist(ra, rb), ground = doc.floors[0];
  const fit = (mid: number, width: number, kind: Gate['kind']): Gate => {
    const w = Math.min(width, len - GATE.pillar * 4), c = Math.max(GATE.pillar + w / 2, Math.min(len - GATE.pillar - w / 2, mid));
    return { from: c - w / 2, to: c + w / 2, kind };
  };
  const gates: Gate[] = [];
  // The car gate spans the car porch (or the widest parking space), as wide as the porch allows, 10 to 15 ft.
  const porch = ground?.rooms.filter(r => r.kind === 'parking').map(r => { const t = r.pts.map(q => alongRoad(plot, q)); return { a: Math.min(...t), b: Math.max(...t) }; }).sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
  if (porch) gates.push(fit((porch.a + porch.b) / 2, Math.max(GATE.car, Math.min(GATE.carMax, porch.b - porch.a - 30)), 'car'));
  const door = ground?.openings.find(o => o.kind === 'door' && o.style === 'main');
  const at = door ? alongRoad(plot, door) : len / 2;
  if (!porch) gates.push(fit(at, GATE.car, 'car')); // no porch: one gate wide enough for a car, in line with the door
  else {
    const walk = fit(at, GATE.walk, 'walk'), car = gates[0];
    if (walk.to + GATE.pillar * 2 <= car.from || walk.from - GATE.pillar * 2 >= car.to) gates.push(walk); // the car gate already serves a door beside it
  }
  return gates.sort((a, b) => a.from - b.from);
}

export function floorWalls(f: DocFloor): WallSeg[] {
  const lines = new Map<string, { horizontal: boolean; at: number; spans: [number, number][] }>(), out: WallSeg[] = [];
  for (const r of f.rooms) {
    if (r.walls === false || r.outdoor) continue;
    for (let k = 0; k < r.pts.length; k++) {
      const a = r.pts[k], b = r.pts[(k + 1) % r.pts.length];
      if (dist(a, b) < 1) continue;
      if (Math.abs(a.y - b.y) < 0.05 || Math.abs(a.x - b.x) < 0.05) {
        const horizontal = Math.abs(a.y - b.y) < 0.05, at = KEY(horizontal ? a.y : a.x), key = `${horizontal ? 'h' : 'v'}${at}`;
        const line = lines.get(key) || { horizontal, at, spans: [] };
        line.spans.push(horizontal ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)]);
        lines.set(key, line);
      } else out.push({ a, b, t: f.ext, ext: true }); // a slanted edge is its own wall
    }
  }
  for (const line of lines.values()) {
    // Split the line at every span end; each piece is a wall, internal where two rooms share it.
    const cuts = [...new Set(line.spans.flat().map(KEY))].sort((p, q) => p - q);
    let run: WallSeg | null = null;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const lo = cuts[k], hi = cuts[k + 1], mid = (lo + hi) / 2, n = line.spans.filter(([s, e]) => s <= mid && mid <= e).length;
      if (!n) { if (run) { out.push(run); run = null; } continue; }
      const t = n >= 2 ? f.int : f.ext, a = line.horizontal ? { x: lo, y: line.at } : { x: line.at, y: lo }, b = line.horizontal ? { x: hi, y: line.at } : { x: line.at, y: hi };
      if (run && run.t === t) run.b = b; else { if (run) out.push(run); run = { a, b, t, ext: n < 2 }; }
    }
    if (run) out.push(run);
  }
  for (const w of f.walls) out.push({ a: w.a, b: w.b, t: w.t, ext: false, manual: w.id });
  return out;
}

// The wall nearest to a point, within `reach` cm, with the angle a door or window there takes.
export function nearestWall(f: DocFloor, p: Pt, reach = 60, segs = floorWalls(f)) {
  let best: { seg: WallSeg; point: Pt; t: number; d: number; angle: number } | null = null;
  for (const seg of segs) { const q = projectOnSegment(p, seg.a, seg.b); if (q.d <= reach && (!best || q.d < best.d)) best = { seg, point: q.point, t: q.t, d: q.d, angle: Math.atan2(seg.b.y - seg.a.y, seg.b.x - seg.a.x) * 180 / Math.PI }; }
  return best;
}
export const onAnyWall = (f: DocFloor, o: DocOpening, segs = floorWalls(f)) => !!nearestWall(f, o, 2, segs);

// ---- Clear (carpet) sizes ----
// A room outline runs along wall centre-lines, so the usable room is the outline less half of each wall around it.
// Generated plans place the outer walls so their outside face is on the buildable edge (see convert.ts).
export const isWalled = (r: DocRoom) => r.walls !== false && !r.outdoor;
// Thickness of the wall along the side a–b of a room: the wall covering most of that side (a short end piece of another
// thickness, where a neighbour's outer wall is set back, does not count), 0 when it has none. Matches engine.ts sideContact.
export function sideThickness(a: Pt, b: Pt, segs: WallSeg[]) {
  const horizontal = Math.abs(a.y - b.y) < 0.05, vertical = Math.abs(a.x - b.x) < 0.05;
  if (!horizontal && !vertical) return segs.find(s => dist(s.a, a) < 0.5 && dist(s.b, b) < 0.5 || dist(s.a, b) < 0.5 && dist(s.b, a) < 0.5)?.t ?? 0;
  const lo = horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y), hi = horizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
  const cover = new Map<number, number>();
  for (const s of segs) {
    const on = horizontal ? Math.abs(s.a.y - a.y) < 0.5 && Math.abs(s.b.y - a.y) < 0.5 : Math.abs(s.a.x - a.x) < 0.5 && Math.abs(s.b.x - a.x) < 0.5;
    if (!on) continue;
    const s0 = horizontal ? Math.min(s.a.x, s.b.x) : Math.min(s.a.y, s.b.y), s1 = horizontal ? Math.max(s.a.x, s.b.x) : Math.max(s.a.y, s.b.y);
    const len = Math.min(hi, s1) - Math.max(lo, s0);
    if (len > 1) cover.set(s.t, (cover.get(s.t) ?? 0) + len);
  }
  let t = 0, best = 0;
  // Within a foot (30.48 cm) of even the thicker wall counts, as engine.ts sideContact does.
  for (const [k, len] of [...cover].sort((p, q) => q[0] - p[0])) if (t === 0 || len > best + 30.48) { t = k; best = len; }
  return t;
}
// The usable rectangle of a rectangular room inside its walls, or for any room its clear area (sq cm).
// For a room that is not a rectangle the area is the outline less a half-wall strip along each side (corners are not netted off).
export function roomClear(f: DocFloor, r: DocRoom, segs = floorWalls(f)): { rect: { x: number; y: number; w: number; h: number } | null; area: number } {
  if (!isWalled(r)) { const b = bounds(r.pts); return { rect: isRect(r.pts) ? b : null, area: polygonArea(r.pts) }; }
  if (isRect(r.pts)) {
    const b = bounds(r.pts), c = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
    const n = sideThickness(c[0], c[1], segs) / 2, e = sideThickness(c[1], c[2], segs) / 2, s = sideThickness(c[2], c[3], segs) / 2, w = sideThickness(c[3], c[0], segs) / 2;
    const rect = { x: b.x + w, y: b.y + n, w: Math.max(0, b.w - w - e), h: Math.max(0, b.h - n - s) };
    return { rect, area: rect.w * rect.h };
  }
  let strip = 0;
  for (let k = 0; k < r.pts.length; k++) { const a = r.pts[k], b = r.pts[(k + 1) % r.pts.length]; strip += dist(a, b) * sideThickness(a, b, segs) / 2; }
  return { rect: null, area: Math.max(0, polygonArea(r.pts) - strip) };
}

// ---- Open areas: balconies, terraces and gardens ----
export const RAILING = 100; // cm high
// The open edges of balconies and terraces above the ground floor, where a railing stands: not where a wall or another open
// area is beside them. The 2D editor, the preview and the 3D view all draw these.
export function railings(doc: PlanDoc, k: number, segs = floorWalls(doc.floors[k])): { a: Pt; b: Pt }[] {
  const out: { a: Pt; b: Pt }[] = [], f = doc.floors[k]; if (k === 0) return out;
  const open = f.rooms.filter(r => !isWalled(r));
  for (const r of open) r.pts.forEach((a, i) => {
    const b = r.pts[(i + 1) % r.pts.length], len = dist(a, b); if (len < 5) return;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, at = (p: Pt) => (p.x - a.x) * u.x + (p.y - a.y) * u.y, off = (p: Pt) => Math.abs(-(p.x - a.x) * u.y + (p.y - a.y) * u.x);
    const sides: [Pt, Pt][] = [...segs.map(s => [s.a, s.b] as [Pt, Pt]), ...open.filter(q => q !== r).flatMap(q => q.pts.map((p, j) => [p, q.pts[(j + 1) % q.pts.length]] as [Pt, Pt]))];
    const cover = sides.filter(([p, q]) => off(p) < 13 && off(q) < 13).map(([p, q]) => [Math.min(at(p), at(q)), Math.max(at(p), at(q))]).filter(([lo, hi]) => hi - lo > 1).sort((p, q) => p[0] - q[0]);
    let from = 0; const add = (lo: number, hi: number) => { if (hi - lo > 5) out.push({ a: { x: a.x + u.x * lo, y: a.y + u.y * lo }, b: { x: a.x + u.x * hi, y: a.y + u.y * hi } }); };
    for (const [lo, hi] of cover) { add(from, Math.min(lo, len)); from = Math.max(from, hi); }
    add(from, len);
  });
  return out;
}
// Trees shown in a ground-floor garden that has no plants of its own (designs saved before gardens were planted).
export function gardenTrees(f: DocFloor, r: DocRoom): { x: number; y: number; r: number }[] {
  if (f.level !== 0 || r.kind !== 'garden' || f.items.some(it => /^(tree|palm|plant)$/.test(it.cat) && pointInPolygon(it, r.pts))) return [];
  const b = bounds(r.pts), n = Math.max(1, Math.min(6, Math.floor(b.w * b.h / 90000))), size = Math.min(80, b.w / 2 - 8, b.h / 2 - 8);
  return size < 25 ? [] : Array.from({ length: n }, (_, k) => ({ x: b.x + b.w * (0.2 + 0.6 * ((k * 0.618) % 1)), y: b.y + b.h * (0.25 + 0.5 * ((k * 0.382 + 0.3) % 1)), r: size })).map(t => ({ ...t, x: Math.max(b.x + size, Math.min(b.x + b.w - size, t.x)), y: Math.max(b.y + size, Math.min(b.y + b.h - size, t.y)) }));
}

// Floor area summary in sq ft. indoor: the clear (carpet) area of the rooms inside the walls. builtUp: the floor's footprint
// to the outside face of the outer walls. outdoor: open spaces (lawn, porch, courtyard).
export function floorAreas(f: DocFloor) {
  const segs = floorWalls(f), walled = f.rooms.filter(isWalled);
  // A car porch has a roof but no walls: it is not carpet area.
  const indoor = walled.reduce((n, r) => n + roomClear(f, r, segs).area, 0), outdoor = f.rooms.filter(r => !isWalled(r)).reduce((n, r) => n + polygonArea(r.pts), 0);
  // Outlines run along wall centres: add the outer half of every outer wall plus the corner squares. For one right-angled
  // footprint (rectangle, L, notched for a porch) outside corners less inside corners is always 4, so this is exact.
  const outerHalf = segs.filter(s => s.ext && !s.manual).reduce((n, s) => n + dist(s.a, s.b) * s.t / 2, 0);
  const builtUp = walled.reduce((n, r) => n + polygonArea(r.pts), 0) + outerHalf + (walled.length ? 4 * (f.ext / 2) ** 2 : 0);
  return { indoor: sqft(indoor), outdoor: sqft(outdoor), builtUp: sqft(builtUp) };
}

// Lengths as people read them: 12'6" or 3.81 m.
export function formatLength(cm: number, unit: 'ft' | 'm') {
  if (unit === 'm') return `${(cm / 100).toFixed(2)} m`;
  const inches = Math.round(cm / 2.54), f = Math.floor(inches / 12), i = inches % 12;
  return i ? `${f}'${i}"` : `${f}'`;
}
export const formatArea = (sqcm: number, unit: 'ft' | 'm') => unit === 'm' ? `${(sqcm / 10000).toFixed(1)} m²` : `${Math.round(sqft(sqcm)).toLocaleString('en-IN')} sq ft`;
