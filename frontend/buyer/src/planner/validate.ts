// Checks a finished design (the plan document that the 2D editor, the 3D view and saved projects share) and says what is
// wrong with it, in three levels: errors (the geometry or the furniture is impossible), warnings (it can be built but works
// badly) and suggestions. Pure functions, no UI. Lengths are centimetres. This is a design check only: it says nothing about
// local building rules.
import { CATALOG_BY_ID, chairsOf } from './catalog.ts';
import { bounds, dist, floorWalls, isRect, isWalled, nearestWall, pointInPolygon, polygonArea, projectOnSegment, roomClear, type DocFloor, type DocItem, type DocOpening, type DocRoom, type PlanDoc, type Pt, type WallSeg } from './model.ts';

export type FindingLevel = 'error' | 'warning' | 'suggestion';
export type FindingGroup = 'geometry' | 'furniture' | 'architecture' | 'rendering';
export type Finding = { code: string; level: FindingLevel; group: FindingGroup; floor: number; room?: string; item?: string; message: string; advice?: string };

// ---- Shapes on the floor ----
// A turned rectangle: its centre, half sizes and turn in degrees.
export type Box = { x: number; y: number; w: number; d: number; rot: number };
const rad = (deg: number) => deg * Math.PI / 180;
export function boxCorners(b: Box): Pt[] {
  const c = Math.cos(rad(b.rot)), s = Math.sin(rad(b.rot));
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const u = i * b.w / 2, v = j * b.d / 2; return { x: b.x + u * c - v * s, y: b.y + u * s + v * c }; });
}
// A box placed in the frame of another one: (u, v) from its centre, v towards its front.
export function boxIn(it: Box, u: number, v: number, w: number, d: number, rot = 0): Box {
  const c = Math.cos(rad(it.rot)), s = Math.sin(rad(it.rot));
  return { x: it.x + u * c - v * s, y: it.y + u * s + v * c, w, d, rot: (it.rot + rot) % 360 };
}
// Whether two boxes overlap by more than `slack` cm (separating axes).
export function boxesOverlap(a: Box, b: Box, slack = 1): boolean {
  if (Math.hypot(a.x - b.x, a.y - b.y) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2) return false;
  const pa = boxCorners(a), pb = boxCorners(b);
  for (const deg of [a.rot, a.rot + 90, b.rot, b.rot + 90]) {
    const ux = Math.cos(rad(deg)), uy = Math.sin(rad(deg)), da = pa.map(p => p.x * ux + p.y * uy), db = pb.map(p => p.x * ux + p.y * uy);
    if (Math.min(Math.max(...da), Math.max(...db)) - Math.max(Math.min(...da), Math.min(...db)) <= slack) return false;
  }
  return true;
}
export const shapeOf = (it: DocItem) => CATALOG_BY_ID.get(it.cat)?.shape;
export const heightOf = (it: DocItem) => it.h ?? CATALOG_BY_ID.get(it.cat)?.h ?? 80;
// The floor a piece takes: itself and the chairs drawn round it.
export const itemBoxes = (it: DocItem): Box[] => [it, ...chairsOf(it)];
// A rug lies flat under other things; a hob or sink sits on the counter.
// A wheelchair space is a marking on the floor; a water tank is below the ground or on the roof.
const flat = (it: DocItem) => ['rug', 'bay', 'sump', 'tank'].includes(shapeOf(it) ?? '');
export { flat as isFlat };
// Pieces that stand under a high window without harm: a shower, a toilet cubicle.
export const coversGlass = (it: DocItem) => heightOf(it) > 110 && shapeOf(it) !== 'shower' && shapeOf(it) !== 'cubicle';
export function mayOverlap(a: DocItem, b: DocItem) {
  if (flat(a) || flat(b)) return true;
  const sa = shapeOf(a), sb = shapeOf(b), under = (p?: string, q?: string) => p === 'chair' && (q === 'desk' || q === 'table' || q === 'dining' || q === 'round');
  if (under(sa, sb) || under(sb, sa)) return true; // a chair pushed under a table or desk
  const top = (s?: string) => s === 'stove' || s === 'sink';
  return (sa === 'counter' && (top(sb))) || (sb === 'counter' && top(sa));
}

// ---- Doors: the floor a door needs ----
export const DOOR_CLEAR = 60; // cm kept free in front of a doorway on both sides
// swing: the square its leaf sweeps (each leaf of a double door sweeps half its width); pass: the way through, both sides.
export function doorZones(o: DocOpening): Box[] {
  const leaf = o.style === 'opening' || o.style === 'sliding' ? 0 : o.style === 'double' || o.style === 'main' ? o.width / 2 : o.width, dir = o.flip ? -1 : 1;
  const at: Box = { x: o.x, y: o.y, w: o.width, d: 1, rot: o.angle }, near = Math.max(DOOR_CLEAR, leaf);
  return [boxIn(at, 0, dir * near / 2, o.width, near), boxIn(at, 0, -dir * DOOR_CLEAR / 2, o.width, DOOR_CLEAR)];
}

// ---- The free floor a piece needs in front of it to be used ----
const FRONT: Partial<Record<string, number>> = { wardrobe: 60, wc: 50, basin: 50, stove: 75, sink: 60, fridge: 60, washer: 55, pooja: 60, shelf: 45, reception: 60, cubicle: 60 };
export function frontZone(it: DocItem): Box | null {
  const s = shapeOf(it), front = s && FRONT[s];
  return front ? boxIn(it, 0, it.d / 2 + front / 2, Math.max(it.w * 0.8, Math.min(it.w, 60)), front) : null;
}
// The two long sides of a bed, one of which has to be free to get in.
export const BED_SIDE = 50;
export const bedSides = (it: DocItem): Box[] => [-1, 1].map(k => boxIn(it, k * (it.w / 2 + BED_SIDE / 2), it.d * 0.15, BED_SIDE, it.d * 0.6));

// ---- Walking through a room ----
export const WALK_WIDTH = 55; // cm: the narrowest way between furniture
// Whether every door of a rectangular clear area can be reached from every other one, round the solid pieces (a 10 cm grid).
export function doorsConnected(c: { x: number; y: number; w: number; h: number }, doors: DocOpening[], solids: Box[]): boolean {
  if (doors.length < 2) return true;
  const G = 10, half = WALK_WIDTH / 2, nx = Math.max(1, Math.floor((c.w - WALK_WIDTH) / G) + 1), ny = Math.max(1, Math.floor((c.h - WALK_WIDTH) / G) + 1);
  if (nx * ny > 60000) return true; // a very large hall: its aisles are laid out, not searched for
  const ox = c.w <= WALK_WIDTH ? c.x + c.w / 2 : c.x + half, oy = c.h <= WALK_WIDTH ? c.y + c.h / 2 : c.y + half;
  const seen = new Uint8Array(nx * ny); // 0 free, 1 blocked, 2 seen
  // Each solid piece, grown by half the walking width, blocks the grid points under it.
  for (const b of solids) {
    const co = Math.cos(rad(b.rot)), si = Math.sin(rad(b.rot)), w = b.w / 2 + half - 1, d = b.d / 2 + half - 1, ex = Math.abs(co) * w + Math.abs(si) * d, ey = Math.abs(si) * w + Math.abs(co) * d;
    const i0 = Math.max(0, Math.ceil((b.x - ex - ox) / G)), i1 = Math.min(nx - 1, Math.floor((b.x + ex - ox) / G)), j0 = Math.max(0, Math.ceil((b.y - ey - oy) / G)), j1 = Math.min(ny - 1, Math.floor((b.y + ey - oy) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = ox + i * G - b.x, dy = oy + j * G - b.y; if (Math.abs(dx * co + dy * si) < w && Math.abs(-dx * si + dy * co) < d) seen[j * nx + i] = 1; }
  }
  // Each door starts from the free grid point nearest to it.
  const start: number[] = [];
  for (const o of doors) {
    let k = -1, best = Math.max(90, o.width); const reach = best;
    const i0 = Math.max(0, Math.floor((o.x - reach - ox) / G)), i1 = Math.min(nx - 1, Math.ceil((o.x + reach - ox) / G)), j0 = Math.max(0, Math.floor((o.y - reach - oy) / G)), j1 = Math.min(ny - 1, Math.ceil((o.y + reach - oy) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (seen[j * nx + i] !== 1) { const d = Math.hypot(ox + i * G - o.x, oy + j * G - o.y); if (d < best) { best = d; k = j * nx + i; } }
    if (k < 0) return false;
    start.push(k);
  }
  const queue = [start[0]]; seen[start[0]] = 2;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % nx, j = (k - i) / nx;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < nx && b < ny && !seen[b * nx + a]) { seen[b * nx + a] = 2; queue.push(b * nx + a); }
  }
  return start.every(k => seen[k] === 2);
}

// The doors and windows in the walls of a clear area.
export function openingsAround(c: { x: number; y: number; w: number; h: number }, openings: DocOpening[], m = 26): DocOpening[] {
  return openings.filter(o => { const across = Math.abs(Math.cos(rad(o.angle))) > 0.7, inX = o.x > c.x - 1 && o.x < c.x + c.w + 1, inY = o.y > c.y - 1 && o.y < c.y + c.h + 1;
    return across ? inX && (Math.abs(o.y - c.y) < m || Math.abs(o.y - c.y - c.h) < m) : inY && (Math.abs(o.x - c.x) < m || Math.abs(o.x - c.x - c.w) < m); });
}
// The strip of floor in front of a window: something taller than the sill there covers the glass.
export const windowZone = (o: DocOpening): Box => ({ x: o.x, y: o.y, w: o.width, d: 70, rot: o.angle });

const overlapRect = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const crossing = (a: Pt, b: Pt, c: Pt, d: Pt) => { const s = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return s(a, b, c) * s(a, b, d) < -1 && s(c, d, a) * s(c, d, b) < -1; };

// ---- The review ----
export function validateDoc(doc: PlanDoc): Finding[] {
  const out: Finding[] = [];
  doc.floors.forEach((f, k) => out.push(...validateFloor(doc, f, k)));
  const order: FindingLevel[] = ['error', 'warning', 'suggestion'];
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.floor - b.floor);
}
export function validateFloor(doc: PlanDoc, f: DocFloor, k: number, segs: WallSeg[] = floorWalls(f)): Finding[] {
  const out: Finding[] = [], add = (x: Omit<Finding, 'floor'>) => { out.push({ ...x, floor: k }); };
  // ---- Rooms ----
  const plotPts = doc.plot.pts ?? [{ x: 0, y: 0 }, { x: doc.plot.w, y: 0 }, { x: doc.plot.w, y: doc.plot.h }, { x: 0, y: doc.plot.h }];
  const inPlot = (p: Pt) => pointInPolygon(p, plotPts) || plotPts.some((a, j) => projectOnSegment(p, a, plotPts[(j + 1) % plotPts.length]).d < 2);
  for (const r of f.rooms) {
    if (r.pts.some(p => !inPlot(p))) add({ code: 'room-outside', level: 'error', group: 'geometry', room: r.id, message: `${r.name} goes outside the plot.`, advice: 'Move it inside the plot boundary.' });
    if (r.pts.some((a, i) => r.pts.some((c, j) => j > i + 1 && !(i === 0 && j === r.pts.length - 1) && crossing(a, r.pts[i + 1], c, r.pts[(j + 1) % r.pts.length]))) || polygonArea(r.pts) < 2500) add({ code: 'room-shape', level: 'error', group: 'geometry', room: r.id, message: `${r.name} has an impossible outline.`, advice: 'Drag its corners so its sides do not cross.' });
  }
  for (let i = 0; i < f.rooms.length; i++) for (let j = i + 1; j < f.rooms.length; j++) {
    const a = f.rooms[i], b = f.rooms[j];
    const both = isRect(a.pts) && isRect(b.pts) ? overlapRect(bounds(a.pts), bounds(b.pts)) : roughOverlap(a, b);
    if (both > 900) add({ code: 'room-overlap', level: 'error', group: 'geometry', room: a.id, message: `${a.name} and ${b.name} overlap.`, advice: 'Resize or move one of them so they share a wall.' });
  }
  // ---- Doors and windows ----
  f.openings.forEach((o, i) => {
    const w = nearestWall(f, o, 3, segs), what = o.kind === 'door' ? 'A door' : 'A window';
    if (!w) { add({ code: 'opening-off-wall', level: 'error', group: 'geometry', message: `${what} is not on a wall.`, advice: 'Drag it onto a wall or delete it.' }); return; }
    // The run of wall it stands in, whatever its thickness.
    const u = { x: Math.cos(rad(o.angle)), y: Math.sin(rad(o.angle)) }, ends = [-1, 1].map(s => ({ x: o.x + u.x * s * (o.width / 2 - 1), y: o.y + u.y * s * (o.width / 2 - 1) }));
    if (ends.some(p => !segs.some(s => projectOnSegment(p, s.a, s.b).d < 3))) add({ code: 'opening-past-wall', level: 'error', group: 'geometry', message: `${what} is wider than the wall it is in.`, advice: 'Make it narrower or slide it along the wall.' });
    if (segs.some(s => Math.abs((s.b.x - s.a.x) * u.y - (s.b.y - s.a.y) * u.x) > 0.7 * dist(s.a, s.b) && [s.a, s.b].some(p => { const dx = p.x - o.x, dy = p.y - o.y; return Math.abs(dx * u.x + dy * u.y) < o.width / 2 - 1 && Math.abs(-dx * u.y + dy * u.x) < 3; }))) add({ code: 'wall-in-opening', level: 'error', group: 'geometry', message: `A wall runs into ${what.toLowerCase()}.`, advice: 'Slide the opening clear of the wall.' });
    if ((o.sill ?? 0) + o.height > f.height - 15) add({ code: 'opening-height', level: 'error', group: 'rendering', message: `${what} is taller than the wall.`, advice: 'Lower its height.' });
    for (const q of f.openings.slice(i + 1)) if (boxesOverlap({ x: o.x, y: o.y, w: o.width, d: 10, rot: o.angle }, { x: q.x, y: q.y, w: q.width, d: 10, rot: q.angle })) add({ code: 'opening-overlap', level: 'error', group: 'geometry', message: `${what} overlaps another door or window.`, advice: 'Slide them apart.' });
  });
  // ---- Furniture ----
  const roomAt = (p: Pt) => f.rooms.filter(r => pointInPolygon(p, r.pts)).sort((a, b) => polygonArea(a.pts) - polygonArea(b.pts))[0];
  const named = (it: DocItem) => it.name || CATALOG_BY_ID.get(it.cat)?.name || 'Furniture';
  const wallBoxes = segs.filter(s => dist(s.a, s.b) > 1).map(s => ({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2, w: dist(s.a, s.b), d: s.t, rot: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) * 180 / Math.PI }));
  const doors = f.openings.filter(o => o.kind === 'door'), zones = doors.map(o => ({ o, z: doorZones(o) })), glass = f.openings.filter(o => o.kind === 'window');
  const solids = f.items.filter(it => !flat(it));
  for (const it of f.items) {
    const c = CATALOG_BY_ID.get(it.cat), room = roomAt(it), base = { group: 'furniture' as const, room: room?.id, item: it.id }, name = named(it), where = room ? ` in ${room.name}` : '';
    if (!c) add({ ...base, group: 'rendering', code: 'unknown-item', level: 'warning', message: `${name}${where} has no drawing in this version of the app.`, advice: 'Replace it with another piece.' });
    if (it.w < 10 || it.d < 10 || c && c.shape !== 'counter' && c.shape !== 'rug' && c.shape !== 'seats' && c.shape !== 'screen' && c.shape !== 'wardrobe' && c.shape !== 'reception' && c.shape !== 'shelf' && (it.w > c.w * 2 || it.d > c.d * 2 || it.w < c.w * 0.5 || it.d < c.d * 0.5)) add({ ...base, code: 'item-size', level: 'warning', message: `${name}${where} is not a usual size.`, advice: c ? `A ${c.name.toLowerCase()} is about ${c.w} × ${c.d} cm.` : undefined });
    if (!room) { add({ ...base, code: 'item-outside', level: boxCorners(it).some(p => !inPlot(p)) ? 'error' : 'warning', message: `${name} is not in any room.`, advice: 'Move it into a room.' }); continue; }
    if (flat(it) ? isWalled(room) && boxCorners(it).some(p => !pointInPolygon(p, room.pts)) : itemBoxes(it).some(b => wallBoxes.some(w => boxesOverlap(b, w, 1.5)) || !isWalled(room) && boxCorners(b).some(p => !pointInPolygon(p, room.pts) && dist(p, it) > 0 && room.pts.every((a, j) => projectOnSegment(p, a, room.pts[(j + 1) % room.pts.length]).d > 2)))) add({ ...base, code: 'item-in-wall', level: 'error', message: `${name}${where} goes into a wall or out of the room.`, advice: 'Move it further into the room, or use a smaller one.' });
    if (flat(it)) continue;
    if (zones.some(({ z }) => z.some(q => itemBoxes(it).some(b => boxesOverlap(b, q, 3))))) add({ ...base, code: 'item-blocks-door', level: 'error', message: `${name}${where} blocks a door.`, advice: 'Move it clear of the doorway and of the door swing.' });
    if (coversGlass(it) && glass.some(o => heightOf(it) > (o.sill ?? 90) + 10 && boxesOverlap(it, windowZone(o), 5))) add({ ...base, code: 'item-covers-window', level: 'warning', message: `${name}${where} covers a window.`, advice: 'Stand it against a wall without a window.' });
    for (const other of solids) if (other.id > it.id && !mayOverlap(it, other) && itemBoxes(it).some(a => itemBoxes(other).some(b => boxesOverlap(a, b, 1.5)))) add({ ...base, code: 'item-overlap', level: 'error', message: `${name} and ${named(other).toLowerCase()}${where} overlap.`, advice: 'Move them apart.' });
    const use = frontZone(it), others = solids.filter(o => o !== it && !mayOverlap(it, o) && shapeOf(o) !== 'chair');
    const blocked = (z: Box) => others.some(o => boxesOverlap(o, z, 4)) || wallBoxes.some(w => boxesOverlap(w, z, 4));
    if (use && blocked(use)) add({ ...base, code: 'item-clearance', level: 'warning', message: `There is little room to use the ${name.toLowerCase()}${where}.`, advice: 'Leave more free floor in front of it.' });
    if (c?.shape === 'bed' && bedSides(it).every(z => others.some(o => shapeOf(o) !== 'box' && boxesOverlap(o, z, 4)) || wallBoxes.some(w => boxesOverlap(w, z, 4)))) add({ ...base, code: 'bed-access', level: 'warning', message: `There is no free side to get into the ${name.toLowerCase()}${where}.`, advice: 'Keep 50 cm free along one side.' });
  }
  // ---- Rooms in use: a way in, daylight, proportions, and a clear way between the doors ----
  for (const r of f.rooms) {
    if (!isWalled(r)) continue;
    const c = roomClear(f, r, segs).rect; if (!c) continue;
    const mine = openingsAround(c, f.openings), ds = mine.filter(o => o.kind === 'door'), base = { group: 'architecture' as const, room: r.id };
    if (!ds.length && r.kind !== 'lift') add({ ...base, code: 'no-door', level: 'warning', message: `${r.name} has no door.`, advice: 'Add a door from a hall or passage.' });
    const long = Math.max(c.w, c.h), short = Math.min(c.w, c.h), limit = PROPORTION[r.kind] ?? (/pooja|store|utility|pantry/i.test(r.name) ? 2 : 0);
    if (limit && short > 0 && long / short > limit) add({ ...base, code: 'proportion', level: 'warning', message: `${r.name} is long and narrow (${(long / short).toFixed(1)} to 1).`, advice: 'Make it wider or shorter.' });
    if ((r.kind === 'bed' || r.kind === 'living' || r.kind === 'kitchen') && !mine.some(o => o.kind === 'window') && !/lobby/i.test(r.name)) add({ ...base, code: 'no-window', level: 'warning', message: `${r.name} has no window.`, advice: 'Add one on an outer wall for light and air.' });
    // What the room is for: a bedroom without a bed usually means there was no place for one.
    const need = NEEDS.find(q => q.kind === r.kind && (!q.name || q.name.test(r.name)));
    if (need && !f.items.some(it => need.shapes.includes(shapeOf(it) ?? '') && pointInPolygon(it, r.pts))) add({ ...base, group: 'furniture', code: 'missing-basic', level: 'suggestion', message: `${r.name} has no ${need.what}.`, advice: 'Add one, or make the room larger or move a door if there is no clear place for it.' });
    const inside = solids.filter(it => shapeOf(it) !== 'shower' && pointInPolygon(it, r.pts));
    if (ds.length > 1 && !doorsConnected(c, ds, inside.flatMap(itemBoxes))) add({ ...base, code: 'way-blocked', level: 'warning', message: `Furniture blocks the way between the doors of ${r.name}.`, advice: `Keep a ${WALK_WIDTH} cm path.` });
  }
  return out;
}
const NEEDS: { kind: DocRoom['kind']; name?: RegExp; shapes: string[]; what: string }[] = [
  { kind: 'bed', shapes: ['bed'], what: 'bed' }, { kind: 'bath', shapes: ['wc', 'cubicle'], what: 'toilet' }, { kind: 'kitchen', shapes: ['stove'], what: 'hob' },
  { kind: 'pooja', shapes: ['pooja'], what: 'pooja unit' }, { kind: 'living', name: /living|lounge|family/i, shapes: ['sofa'], what: 'sofa' }, { kind: 'living', name: /dining/i, shapes: ['dining', 'round'], what: 'dining table' },
];
// Longest side to shortest a room of this kind can have before it stops being practical.
const PROPORTION: Partial<Record<DocRoom['kind'], number>> = { bed: 1.9, living: 2.2, kitchen: 2.4, bath: 2.6, pooja: 1.8 };
// Shared area of two rooms where one is not a rectangle, from a grid of points.
function roughOverlap(a: DocRoom, b: DocRoom) {
  const p = bounds(a.pts), q = bounds(b.pts), x0 = Math.max(p.x, q.x), y0 = Math.max(p.y, q.y), x1 = Math.min(p.x + p.w, q.x + q.w), y1 = Math.min(p.y + p.h, q.y + q.h);
  if (x1 - x0 < 2 || y1 - y0 < 2) return 0;
  const n = 24; let hit = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = { x: x0 + (i + 0.5) * (x1 - x0) / n, y: y0 + (j + 0.5) * (y1 - y0) / n }; if (pointInPolygon(t, a.pts) && pointInPolygon(t, b.pts)) hit++; }
  return hit / (n * n) * (x1 - x0) * (y1 - y0);
}
