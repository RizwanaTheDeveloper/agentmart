// Editing operations of the iSmart Realty Planner Studio. Pure functions on a floor, no DOM, so they can be tested.
// A drag re-applies its operation to a copy of the floor taken when the drag began, so nothing drifts.
import { CATALOG_BY_ID } from '../../buyer/src/planner/catalog.ts';
import { roomClear, bounds, dist, emptyFloor, floorWalls, isRect, kindOfId, nearestWall, newId, pointInPolygon, polygonArea, projectOnSegment, rectPts, type DocDim, type DocFloor, type DocItem, type DocLabel, type DocOpening, type DocRoom, type DocWall, type PlanDoc, type Pt, type WallSeg } from '../../buyer/src/planner/model.ts';

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ---- Finding things ----
export function entity(f: DocFloor, id: string) {
  switch (kindOfId(id)) {
    case 'room': return f.rooms.find(x => x.id === id);
    case 'wall': return f.walls.find(x => x.id === id);
    case 'opening': return f.openings.find(x => x.id === id);
    case 'item': return f.items.find(x => x.id === id);
    case 'label': return f.labels.find(x => x.id === id);
    case 'dim': return f.dims.find(x => x.id === id);
    default: return undefined;
  }
}
const rotate = (p: Pt, deg: number): Pt => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };
// An item's four corners, after rotation.
export function itemCorners(it: DocItem): Pt[] { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => { const q = rotate({ x: sx * it.w / 2, y: sy * it.d / 2 }, it.rot); return { x: it.x + q.x, y: it.y + q.y }; }); }
export const labelBox = (l: DocLabel) => { const size = l.size || 28, w = Math.max(40, l.text.length * size * 0.55); return { x: l.x - w / 2, y: l.y - size * 0.7, w, h: size * 1.4 }; };

// What is under a point, most specific first: furniture, doors and windows, labels, dimensions, drawn walls, then the smallest room.
export function hitTest(f: DocFloor, p: Pt, tol: number): string | null {
  for (const it of [...f.items].reverse()) if (pointInPolygon(p, itemCorners(it))) return it.id;
  for (const o of f.openings) { const a = o.angle * Math.PI / 180, dx = p.x - o.x, dy = p.y - o.y, along = dx * Math.cos(a) + dy * Math.sin(a), across = -dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(along) <= o.width / 2 && Math.abs(across) <= Math.max(tol, 20)) return o.id; }
  for (const l of f.labels) { const b = labelBox(l); if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return l.id; }
  for (const d of f.dims) { const o = dimOffset(d); if (projectOnSegment(p, o.a, o.b).d <= tol) return d.id; }
  for (const w of f.walls) if (projectOnSegment(p, w.a, w.b).d <= w.t / 2 + tol) return w.id;
  const rooms = f.rooms.filter(r => pointInPolygon(p, r.pts)).sort((a, b) => polygonArea(a.pts) - polygonArea(b.pts));
  return rooms[0]?.id ?? null;
}
export function dimOffset(d: DocDim) { const l = dist(d.a, d.b) || 1, n = { x: -(d.b.y - d.a.y) / l, y: (d.b.x - d.a.x) / l }; return { a: { x: d.a.x + n.x * d.off, y: d.a.y + n.y * d.off }, b: { x: d.b.x + n.x * d.off, y: d.b.y + n.y * d.off }, n }; }

// Everything whose bounding point lies inside a rectangle (marquee selection).
export function inRect(f: DocFloor, a: Pt, b: Pt): string[] {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), inside = (p: Pt) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  return [...f.rooms.filter(r => r.pts.every(inside)), ...f.walls.filter(w => inside(w.a) && inside(w.b)), ...f.openings.filter(inside), ...f.items.filter(inside), ...f.labels.filter(inside), ...f.dims.filter(d => inside(d.a) && inside(d.b))].map(x => x.id);
}

// ---- Snapping: to a room corner or wall end close by, otherwise to the grid ----
export function snapPoint(doc: PlanDoc, f: DocFloor, p: Pt, tol: number, grid: boolean, skip: Set<string> = new Set()): { p: Pt; vertex: boolean } {
  let best: Pt | null = null, bd = tol;
  const consider = (q: Pt) => { const d = dist(p, q); if (d < bd) { bd = d; best = q; } };
  for (const r of f.rooms) if (!skip.has(r.id)) r.pts.forEach(consider);
  for (const w of f.walls) if (!skip.has(w.id)) { consider(w.a); consider(w.b); }
  if (best) return { p: { ...(best as Pt) }, vertex: true };
  if (!grid) return { p, vertex: false };
  const g = doc.grid || 15.24;
  return { p: { x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g }, vertex: false };
}

// ---- Moving: things carried along with a room (furniture and labels inside it, doors and windows on its outline) ----
export function onOutline(o: Pt, pts: Pt[], tol = 2) { for (let k = 0; k < pts.length; k++) { const q = projectOnSegment(o, pts[k], pts[(k + 1) % pts.length]); if (q.d <= tol) return { edge: k, t: q.t }; } return null; }
export function carried(f: DocFloor, ids: Set<string>): string[] {
  const rooms = f.rooms.filter(r => ids.has(r.id)), out: string[] = [];
  if (!rooms.length) return out;
  for (const it of [...f.items, ...f.labels]) if (!ids.has(it.id) && rooms.some(r => pointInPolygon(it, r.pts))) out.push(it.id);
  for (const o of f.openings) if (!ids.has(o.id) && rooms.some(r => onOutline(o, r.pts))) out.push(o.id);
  return out;
}
export function translate(f: DocFloor, ids: Set<string>, dx: number, dy: number) {
  const mv = (p: Pt) => { p.x += dx; p.y += dy; };
  for (const r of f.rooms) if (ids.has(r.id)) r.pts.forEach(mv);
  for (const w of f.walls) if (ids.has(w.id)) { mv(w.a); mv(w.b); }
  for (const x of [...f.openings, ...f.items, ...f.labels]) if (ids.has(x.id)) mv(x);
  for (const d of f.dims) if (ids.has(d.id)) { mv(d.a); mv(d.b); }
}
// A door or window dragged on its own slides along the nearest wall.
export function slideOpening(f: DocFloor, id: string, p: Pt) {
  const o = f.openings.find(x => x.id === id); if (!o) return;
  // Onto the wall nearest the pointer; far from every wall, it keeps to the wall it is on.
  let near = nearestWall(f, p, 120);
  if (!near) { const own = nearestWall(f, o, 3); if (!own) return; const q = projectOnSegment(p, own.seg.a, own.seg.b); near = { ...own, t: q.t }; }
  const len = dist(near.seg.a, near.seg.b), half = Math.min(o.width / 2, len / 2), t = Math.min(1 - half / len, Math.max(half / len, near.t));
  o.x = near.seg.a.x + (near.seg.b.x - near.seg.a.x) * t; o.y = near.seg.a.y + (near.seg.b.y - near.seg.a.y) * t; o.angle = near.angle;
}

// ---- Resizing a room: drag a corner or side of a rectangle, or any corner of another shape ----
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | `v${number}`;
export function roomHandles(r: DocRoom): { h: Handle; p: Pt }[] {
  if (!isRect(r.pts)) return r.pts.map((p, k) => ({ h: `v${k}` as Handle, p }));
  const b = bounds(r.pts), x1 = b.x + b.w, y1 = b.y + b.h, mx = b.x + b.w / 2, my = b.y + b.h / 2;
  return [{ h: 'nw', p: { x: b.x, y: b.y } }, { h: 'n', p: { x: mx, y: b.y } }, { h: 'ne', p: { x: x1, y: b.y } }, { h: 'e', p: { x: x1, y: my } }, { h: 'se', p: { x: x1, y: y1 } }, { h: 's', p: { x: mx, y: y1 } }, { h: 'sw', p: { x: b.x, y: y1 } }, { h: 'w', p: { x: b.x, y: my } }];
}
// Resizes `orig` (the room when the drag began) into `f`, and keeps its doors and windows at the same place along each side.
export function resizeRoom(orig: DocFloor, f: DocFloor, id: string, h: Handle, p: Pt, min = 45) {
  const o = orig.rooms.find(x => x.id === id), r = f.rooms.find(x => x.id === id); if (!o || !r) return;
  if (h.startsWith('v')) { const k = Number(h.slice(1)); r.pts = o.pts.map((q, j) => j === k ? { ...p } : { ...q }); }
  else {
    const b = bounds(o.pts); let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    if (h.includes('w')) x0 = Math.min(p.x, x1 - min); if (h.includes('e')) x1 = Math.max(p.x, x0 + min);
    if (h.includes('n')) y0 = Math.min(p.y, y1 - min); if (h.includes('s')) y1 = Math.max(p.y, y0 + min);
    r.pts = o.pts.map(q => ({ x: Math.abs(q.x - b.x) < 0.01 ? x0 : x1, y: Math.abs(q.y - b.y) < 0.01 ? y0 : y1 }));
  }
  for (const oo of orig.openings) {
    const at = onOutline(oo, o.pts); if (!at) continue;
    const n = f.openings.find(x => x.id === oo.id); if (!n) continue;
    const a = r.pts[at.edge], c = r.pts[(at.edge + 1) % r.pts.length];
    n.x = a.x + (c.x - a.x) * at.t; n.y = a.y + (c.y - a.y) * at.t;
  }
  if (!h.startsWith('v')) carryFurniture(orig, f, o, r);
}
// When a room changes size, a piece standing near a wall that moved goes with it, and every piece stays inside the walls.
// Nothing is made smaller or removed: what no longer fits is shown by the design check.
function carryFurniture(orig: DocFloor, f: DocFloor, o: DocRoom, r: DocRoom) {
  const was = roomClear(orig, o).rect, now = roomClear(f, r).rect; if (!was || !now) return;
  for (const oi of orig.items) {
    if (!pointInPolygon(oi, o.pts)) continue;
    const it = f.items.find(x => x.id === oi.id); if (!it) continue;
    const cs = itemCorners(oi), hw = Math.max(...cs.map(p => Math.abs(p.x - oi.x))), hh = Math.max(...cs.map(p => Math.abs(p.y - oi.y)));
    const along = (v: number, half: number, a0: number, a1: number, b0: number, b1: number) => {
      const lo = v - half - a0, hi = a1 - v - half; // free floor on each side before
      const at = lo <= hi ? (lo < 60 ? b0 + (v - a0) : b0 + (v - a0) * (b1 - b0) / Math.max(1, a1 - a0)) : hi < 60 ? b1 - (a1 - v) : b0 + (v - a0) * (b1 - b0) / Math.max(1, a1 - a0);
      return b1 - b0 >= half * 2 ? Math.max(b0 + half, Math.min(b1 - half, at)) : (b0 + b1) / 2;
    };
    it.x = along(oi.x, hw, was.x, was.x + was.w, now.x, now.x + now.w); it.y = along(oi.y, hh, was.y, was.y + was.h, now.y, now.y + now.h);
  }
}

// ---- Adding ----
export function addRoom(f: DocFloor, a: Pt, b: Pt): string | null {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
  if (w < 45 || h < 45) return null;
  const r: DocRoom = { id: newId('r'), name: `Room ${f.rooms.length + 1}`, kind: 'room', pts: rectPts(x, y, w, h) };
  f.rooms.push(r); return r.id;
}
export function addWall(f: DocFloor, a: Pt, b: Pt, t = f.int): string | null {
  if (dist(a, b) < 10) return null;
  const w: DocWall = { id: newId('w'), a: { ...a }, b: { ...b }, t }; f.walls.push(w); return w.id;
}
// A door or window placed on the nearest wall, kept inside that wall's length. Null when no wall is close.
export function addOpening(f: DocFloor, kind: 'door' | 'window', p: Pt, reach = 80): string | null {
  const near = nearestWall(f, p, reach); if (!near) return null;
  const len = dist(near.seg.a, near.seg.b), width = Math.min(kind === 'door' ? 90 : 120, len - 10); if (width < 40) return null;
  const half = width / 2 / len, t = Math.min(1 - half, Math.max(half, near.t));
  const o: DocOpening = { id: newId('o'), kind, style: kind === 'door' ? 'single' : 'standard', x: near.seg.a.x + (near.seg.b.x - near.seg.a.x) * t, y: near.seg.a.y + (near.seg.b.y - near.seg.a.y) * t, angle: near.angle, width, height: kind === 'door' ? 210 : 120, ...(kind === 'window' ? { sill: 90 } : {}) };
  f.openings.push(o); return o.id;
}
export function addItem(f: DocFloor, cat: string, p: Pt): string | null {
  const c = CATALOG_BY_ID.get(cat); if (!c) return null;
  const it: DocItem = { id: newId('f'), cat, x: p.x, y: p.y, rot: 0, w: c.w, d: c.d }; f.items.push(it); return it.id;
}
export function addLabel(f: DocFloor, p: Pt, text: string): string | null {
  if (!text.trim()) return null; const l: DocLabel = { id: newId('l'), x: p.x, y: p.y, text: text.trim().slice(0, 80) }; f.labels.push(l); return l.id;
}
export function addDim(f: DocFloor, a: Pt, b: Pt): string | null {
  if (dist(a, b) < 10) return null; const d: DocDim = { id: newId('d'), a: { ...a }, b: { ...b }, off: 0 }; f.dims.push(d); return d.id;
}

// ---- Removing, copying, pasting ----
export function remove(f: DocFloor, ids: Set<string>) {
  f.rooms = f.rooms.filter(x => !ids.has(x.id)); f.walls = f.walls.filter(x => !ids.has(x.id)); f.items = f.items.filter(x => !ids.has(x.id));
  f.labels = f.labels.filter(x => !ids.has(x.id)); f.dims = f.dims.filter(x => !ids.has(x.id));
  // Doors and windows go with the selection, and with the wall they stood on.
  const segs = floorWalls(f);
  f.openings = f.openings.filter(o => !ids.has(o.id) && !!nearestWall(f, o, 3, segs));
}
export type Clip = { rooms: DocRoom[]; walls: DocWall[]; openings: DocOpening[]; items: DocItem[]; labels: DocLabel[]; dims: DocDim[] };
export function copy(f: DocFloor, ids: Set<string>): Clip {
  const all = new Set([...ids, ...carried(f, ids)]), pick = <T extends { id: string }>(xs: T[]) => clone(xs.filter(x => all.has(x.id)));
  return { rooms: pick(f.rooms), walls: pick(f.walls), openings: pick(f.openings), items: pick(f.items), labels: pick(f.labels), dims: pick(f.dims) };
}
// Pastes a copy shifted by (dx, dy) with fresh ids; returns the new ids.
export function paste(f: DocFloor, clip: Clip, dx: number, dy: number): string[] {
  const c = clone(clip), ids: string[] = [], mv = (p: Pt) => { p.x += dx; p.y += dy; };
  for (const r of c.rooms) { r.id = newId('r'); r.pts.forEach(mv); f.rooms.push(r); ids.push(r.id); }
  for (const w of c.walls) { w.id = newId('w'); mv(w.a); mv(w.b); f.walls.push(w); ids.push(w.id); }
  for (const o of c.openings) { o.id = newId('o'); mv(o); f.openings.push(o); ids.push(o.id); }
  for (const it of c.items) { it.id = newId('f'); mv(it); f.items.push(it); ids.push(it.id); }
  for (const l of c.labels) { l.id = newId('l'); mv(l); f.labels.push(l); ids.push(l.id); }
  for (const d of c.dims) { d.id = newId('d'); mv(d.a); mv(d.b); f.dims.push(d); ids.push(d.id); }
  return ids;
}
export function rotateItems(f: DocFloor, ids: Set<string>, deg: number) { for (const it of f.items) if (ids.has(it.id)) it.rot = ((it.rot + deg) % 360 + 360) % 360; }

// ---- Furniture: turning by its handle, resizing by a corner, backing onto a wall ----
const norm = (deg: number) => ((deg % 360) + 360) % 360;
// The turn handle sits behind the piece (its back is at -d/2 in its own frame), `gap` beyond the back edge.
export function itemRotateHandle(it: DocItem, gap: number): Pt { const q = rotate({ x: 0, y: -it.d / 2 - gap }, it.rot); return { x: it.x + q.x, y: it.y + q.y }; }
export const ROT_STEP = 15;
// The turn that points the handle at p: in 15° steps, or freely (still holding a square turn within 3°).
export function rotationToward(it: DocItem, p: Pt, free = false): number {
  const deg = Math.atan2(p.y - it.y, p.x - it.x) * 180 / Math.PI + 90, square = Math.round(deg / 90) * 90;
  if (free) return norm(Math.abs(deg - square) <= 3 ? square : Math.round(deg * 10) / 10);
  return norm(Math.round(deg / ROT_STEP) * ROT_STEP);
}
// Drags corner k (0..3, as itemCorners) of the piece as it was (`orig`) to p; the opposite corner stays put.
// Sizes go in steps of `step` cm (1 cm when 0) and never below `min`.
export function resizeItem(orig: DocItem, it: DocItem, k: number, p: Pt, step = 5, min = 10) {
  const [sx, sy] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)[k], l = rotate({ x: p.x - orig.x, y: p.y - orig.y }, -orig.rot);
  const fx = -sx * orig.w / 2, fy = -sy * orig.d / 2, q = (v: number) => (step ? Math.round(v / step) * step : v);
  const w = Math.max(min, q((l.x - fx) * sx)), d = Math.max(min, q((l.y - fy) * sy));
  const c = rotate({ x: fx + sx * w / 2, y: fy + sy * d / 2 }, orig.rot);
  it.w = w; it.d = d; it.x = orig.x + c.x; it.y = orig.y + c.y;
}
// A piece dragged near a wall turns to face the room with its back on the wall's face, and slides into a corner when a
// wall across its end is close too. Returns whether it snapped.
export function snapItemToWall(f: DocFloor, it: DocItem, tol: number, segs: WallSeg[] = floorWalls(f)): boolean {
  let best: { foot: Pt; n: Pt; u: Pt; gap: number; seg: WallSeg } | null = null;
  for (const seg of segs) {
    const len = dist(seg.a, seg.b); if (len < 1) continue;
    const u = { x: (seg.b.x - seg.a.x) / len, y: (seg.b.y - seg.a.y) / len }, q = projectOnSegment(it, seg.a, seg.b);
    if (q.t <= 0 || q.t >= 1 || q.d < 1) continue; // beside the wall, not past its ends
    const n = { x: (it.x - q.point.x) / q.d, y: (it.y - q.point.y) / q.d };
    // Compare with the piece already turned to face away from this wall: its back would be d/2 from its centre.
    const gap = Math.abs(q.d - seg.t / 2 - it.d / 2);
    if (gap <= tol && (!best || gap < best.gap)) best = { foot: q.point, n, u, gap, seg };
  }
  if (!best) return false;
  const { foot, n, u } = best, off = best.seg.t / 2 + it.d / 2;
  it.rot = norm(Math.round((Math.atan2(-n.y, -n.x) * 180 / Math.PI + 90) * 10) / 10);
  it.x = foot.x + n.x * off; it.y = foot.y + n.y * off;
  // Into the corner: a wall across the piece's end, within tol of its side.
  for (const seg of segs) {
    if (seg === best.seg) continue;
    const len = dist(seg.a, seg.b); if (len < 1) continue;
    const v = { x: (seg.b.x - seg.a.x) / len, y: (seg.b.y - seg.a.y) / len };
    if (Math.abs(v.x * u.x + v.y * u.y) > 0.05) continue; // only walls square to this one
    const q = projectOnSegment(it, seg.a, seg.b), side = (it.x - q.point.x) * u.x + (it.y - q.point.y) * u.y;
    if (q.t <= 0 || q.t >= 1 || Math.abs(side) < 1) continue;
    const want = seg.t / 2 + it.w / 2, move = (Math.abs(side) - want) * Math.sign(side);
    if (Math.abs(Math.abs(side) - want) <= tol) { it.x -= u.x * move; it.y -= u.y * move; break; }
  }
  return true;
}

// ---- Dimension lines drawn around the building: each side's chain of rooms (outer face to wall centre-lines to outer
// face) and the overall size on the two sides away from the road (top and left when the road is south or east). Lines run
// from a to b and sit `off` outside the building. ----
export type AutoDim = { a: Pt; b: Pt; off: number; overall?: boolean };
export function buildingDims(f: DocFloor, gap = 70, segs: WallSeg[] = floorWalls(f), road: 'N' | 'E' | 'S' | 'W' = 'S'): AutoDim[] {
  const ext = segs.filter(s => s.ext && !s.manual); if (!ext.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of ext) for (const p of [s.a, s.b]) { x0 = Math.min(x0, p.x - s.t / 2); y0 = Math.min(y0, p.y - s.t / 2); x1 = Math.max(x1, p.x + s.t / 2); y1 = Math.max(y1, p.y + s.t / 2); }
  const out: AutoDim[] = [], near = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
  // Where walls meet a side: ends of walls running into it, at their centre-lines.
  const breaks = (horizontal: boolean, edge: number, lo: number, hi: number) => {
    const at = new Set<number>([lo, hi]);
    for (const s of segs) {
      const vertical = Math.abs(s.a.x - s.b.x) < 0.05, flat = Math.abs(s.a.y - s.b.y) < 0.05;
      if (horizontal && vertical) { for (const p of [s.a, s.b]) if (near(p.y, edge, s.t + 30) && s.a.x > lo + 30 && s.a.x < hi - 30) at.add(Math.round(s.a.x * 10) / 10); }
      if (!horizontal && flat) { for (const p of [s.a, s.b]) if (near(p.x, edge, s.t + 30) && s.a.y > lo + 30 && s.a.y < hi - 30) at.add(Math.round(s.a.y * 10) / 10); }
    }
    return [...at].sort((p, q) => p - q);
  };
  const chain = (horizontal: boolean, edge: number, lo: number, hi: number, off: number) => {
    const xs = breaks(horizontal, edge, lo, hi);
    for (let k = 0; k + 1 < xs.length; k++) if (xs[k + 1] - xs[k] > 30) out.push(horizontal ? { a: { x: xs[k], y: edge }, b: { x: xs[k + 1], y: edge }, off } : { a: { x: edge, y: xs[k] }, b: { x: edge, y: xs[k + 1] }, off });
  };
  // Along a line left to right the offset normal points down, along a line top to bottom it points left (ops dimOffset).
  chain(true, y0, x0, x1, -gap); chain(true, y1, x0, x1, gap); chain(false, x0, y0, y1, gap); chain(false, x1, y0, y1, -gap);
  const top = road !== 'N', left = road !== 'W';
  out.push({ a: { x: x0, y: top ? y0 : y1 }, b: { x: x1, y: top ? y0 : y1 }, off: (top ? -gap : gap) * 2, overall: true }, { a: { x: left ? x0 : x1, y: y0 }, b: { x: left ? x0 : x1, y: y1 }, off: (left ? gap : -gap) * 2, overall: true });
  return out;
}

// Sets a rectangular room's width (east-west) and length (north-south), keeping its north-west corner.
export function setRoomSize(f: DocFloor, id: string, w: number, h: number) {
  const r = f.rooms.find(x => x.id === id); if (!r || !isRect(r.pts)) return;
  const orig = clone(f), b = bounds(r.pts);
  resizeRoom(orig, f, id, 'se', { x: b.x + Math.max(45, w), y: b.y + Math.max(45, h) });
}

// A new floor above `f` with the same indoor rooms, walls and windows (stairs stay), ready to change.
export function floorAbove(f: DocFloor, level: number): DocFloor {
  const n = emptyFloor(level), c = clone(f);
  n.height = c.height; n.ext = c.ext; n.int = c.int;
  n.rooms = c.rooms.filter(r => !r.outdoor && r.walls !== false && r.kind !== 'parking').map(r => ({ ...r, id: newId('r') }));
  n.walls = c.walls.map(w => ({ ...w, id: newId('w') }));
  const segs = floorWalls(n);
  n.openings = c.openings.filter(o => o.kind === 'window' && nearestWall(n, o, 3, segs)).map(o => ({ ...o, id: newId('o') }));
  return n;
}

// ---- Undo and redo: snapshots of the whole document, one per gesture ----
export class History {
  private undoStack: string[] = []; private redoStack: string[] = [];
  private limit: number;
  constructor(limit = 80) { this.limit = limit; }
  record(before: string) { this.undoStack.push(before); if (this.undoStack.length > this.limit) this.undoStack.shift(); this.redoStack = []; }
  undo(current: string) { const s = this.undoStack.pop(); if (s === undefined) return null; this.redoStack.push(current); return s; }
  redo(current: string) { const s = this.redoStack.pop(); if (s === undefined) return null; this.undoStack.push(current); return s; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
}
