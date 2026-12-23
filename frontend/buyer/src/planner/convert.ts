// Turns a generated layout (engine Plan, feet) into an editable plan document (centimetres) with rooms, wall
// thicknesses, doors, windows and starter furniture, so any generated layout can be edited by hand.
import { CATALOG_BY_ID } from './catalog.ts';
import { PLAN_CONFIG, isWalledRoom, outerSides, type Plan, type PlanInput, type Room, type RoomKind } from './engine.ts';
import { DEFAULT_HEIGHT, bounds, emptyFloor, floorWalls, ftToCm, isRect, nearestWall, newId, rectPts, roomClear, type DocFloor, type DocItem, type DocOpening, type PlanDoc } from './model.ts';

const cm = (ft: number) => Math.round(ftToCm(ft) * 10) / 10;

export type Side = 'N' | 'E' | 'S' | 'W';
// The sides of a room's clear area that have a door or a window in them, so fixed fittings keep clear of doors.
export type RoomOpenings = { doors?: Side[]; windows?: Side[] };
const SIDES: Side[] = ['N', 'E', 'S', 'W'];

// Fittings laid out in a virtual room (vw × vh, its back wall north) and then turned (k quarter turns clockwise, after an
// optional east-west mirror) onto the real room, choosing the turn that the score likes best (lowest; ties keep the order).
// side(v) names the real side a virtual side lands on.
type Placer = (cat: string, u: number, v: number, rot?: number, size?: { w?: number; d?: number }) => boolean;
function arranged(x0: number, y0: number, w: number, h: number, gap: number, score: (side: (v: Side) => Side, vw: number, vh: number) => number,
  body: (put: Placer, vw: number, vh: number, side: (v: Side) => Side, raw: (it: Omit<DocItem, 'id'>) => void) => void): DocItem[] {
  let best: { k: number; m: boolean; s: number } | null = null;
  for (const m of [false, true]) for (let k = 0; k < 4; k++) {
    const side = sideMap(k, m), s = score(side, k % 2 ? h : w, k % 2 ? w : h);
    if (!best || s < best.s - 1e-9) best = { k, m, s };
  }
  const { k, m } = best!, vw = k % 2 ? h : w, vh = k % 2 ? w : h, out: DocItem[] = [];
  const map = (u: number, v: number, rot: number) => {
    const a = m ? vw - u : u, r = ((m ? 360 - rot : rot) + 90 * k) % 360;
    const [x, y] = k === 0 ? [x0 + a, y0 + v] : k === 1 ? [x0 + w - v, y0 + a] : k === 2 ? [x0 + w - a, y0 + h - v] : [x0 + v, y0 + h - a];
    return { x, y, rot: r };
  };
  const raw = (it: Omit<DocItem, 'id'>) => out.push({ ...it, id: newId('f'), ...map(it.x, it.y, it.rot) });
  const put: Placer = (cat, u, v, rot = 0, size) => {
    const c = CATALOG_BY_ID.get(cat); if (!c) return false;
    const cw = size?.w ?? c.w, cd = size?.d ?? c.d, iw = rot % 180 ? cd : cw, ih = rot % 180 ? cw : cd;
    if (iw > vw - 2 * gap || ih > vh - 2 * gap) return false;
    raw({ cat, x: Math.min(vw - gap - iw / 2, Math.max(gap + iw / 2, u)), y: Math.min(vh - gap - ih / 2, Math.max(gap + ih / 2, v)), rot, w: cw, d: cd });
    return true;
  };
  body(put, vw, vh, sideMap(k, m), raw);
  return out;
}
function sideMap(k: number, m: boolean) {
  return (v: Side) => { let i = SIDES.indexOf(v); if (m && i % 2) i = 4 - i; return SIDES[(i + k) % 4]; };
}

// The Indian kitchen platform: a 60 cm deep granite counter along one wall (the sink on it, under the window when there is
// one) and, where the room is deep enough, a return along the next wall with the hob, an L that leaves the cook facing east
// when the doors allow it (Vastu). Both runs keep off walls with a door; the fridge stands clear of the platform.
export const KITCHEN_DEPTH = 60, KITCHEN_SILL = 110, KITCHEN_SILL_HEIGHT = 100;
function kitchenFittings(x0: number, y0: number, w: number, h: number, gap: number, open: RoomOpenings, withDining: boolean): DocItem[] {
  const doors = new Set(open.doors ?? []), windows = new Set(open.windows ?? []), D = KITCHEN_DEPTH;
  const mainLen = (vw: number) => Math.min(360, vw - 2 * gap), retLen = (vh: number) => Math.min(240, vh - 2 * gap - D - 100);
  const lFits = (side: (v: Side) => Side, vw: number, vh: number) => !doors.has(side('N')) && !doors.has(side('E')) && mainLen(vw) >= 120 && retLen(vh) >= 90;
  const score = (side: (v: Side) => Side, vw: number, vh: number) =>
    (doors.has(side('N')) ? 100 : 0) + (lFits(side, vw, vh) ? 0 : 20) + (mainLen(vw) < 200 ? 10 : 0) + (side('E') === 'E' ? 0 : 3) + (windows.has(side('N')) ? 0 : 1);
  return arranged(x0, y0, w, h, gap, score, (put, vw, vh, side, raw) => {
    const len = mainLen(vw);
    if (len < 120 || doors.has(side('N'))) return;
    raw({ cat: 'counter', x: gap + len / 2, y: gap + D / 2, rot: 0, w: len, d: D });
    if (lFits(side, vw, vh)) {
      const ret = retLen(vh), cy = gap + D + ret / 2;
      raw({ cat: 'counter', x: vw - gap - D / 2, y: cy, rot: 90, w: ret, d: D });
      put('stove', vw - gap - D / 2, cy, 90);
      put('kitchen-sink', gap + len * 0.4, gap + D / 2);
    } else if (len >= 200) { put('stove', gap + len * 0.72, gap + D / 2); put('kitchen-sink', gap + len * 0.28, gap + D / 2); }
    else put('stove', gap + len / 2, gap + D / 2);
    if (!doors.has(side('W')) && vw >= 240 && vh >= 2 * gap + D + 10 + 70) put('fridge', gap + 35, gap + D + 10 + 35, 270);
    else if (!doors.has(side('S')) && vh >= 220) put('fridge', gap + 35, vh - gap - 35, 180);
    if (withDining && vh >= 330) put('dining-4', vw / 2, vh * 0.65);
  });
}

// Starter furniture for a room's clear area (x0, y0, w, h in cm), placed only where it fits.
// Rotation follows the 2D symbols: at 0 the item's back is to the north (smaller y), so things on the south wall turn 180.
export function furnishArea(kind: RoomKind, name: string, x0: number, y0: number, w: number, h: number, open: RoomOpenings = {}): DocItem[] {
  const out: DocItem[] = [], gap = 8, doors = new Set(open.doors ?? []);
  // Wet-room fittings go on the wall with no door (WC and basin), the shower in the far corner away from the door.
  const wetScore = (side: (v: Side) => Side) => (doors.has(side('N')) ? 100 : 0) + (doors.has(side('E')) ? 10 : 0) + (doors.has(side('S')) ? 2 : 0);
  const put = (cat: string, x: number, y: number, rot = 0, size?: { w?: number; d?: number }) => {
    const c = CATALOG_BY_ID.get(cat); if (!c) return false;
    const cw = size?.w ?? c.w, cd = size?.d ?? c.d, iw = rot % 180 ? cd : cw, ih = rot % 180 ? cw : cd;
    if (iw > w - 2 * gap || ih > h - 2 * gap) return false;
    out.push({ id: newId('f'), cat, x: Math.min(x0 + w - gap - iw / 2, Math.max(x0 + gap + iw / 2, x)), y: Math.min(y0 + h - gap - ih / 2, Math.max(y0 + gap + ih / 2, y)), rot, w: cw, d: cd });
    return true;
  };
  const cx = x0 + w / 2, cy = y0 + h / 2, top = (d: number) => y0 + gap + d / 2, bottom = (d: number) => y0 + h - gap - d / 2;
  const left = (d: number) => x0 + gap + d / 2, right = (d: number) => x0 + w - gap - d / 2;
  const plant = (x: number, y: number) => put('plant', x, y);
  const corners = (n: number) => { const spots = [[right(45), bottom(45)], [left(45), bottom(45)], [right(45), top(45)], [left(45), top(45)]]; for (const [x, y] of spots.slice(0, n)) plant(x, y); };
  const label = name.toLowerCase();
  if (kind === 'bed') {
    const bed = ['bed-king', 'bed-double', 'bed-single'].find(id => { const c = CATALOG_BY_ID.get(id)!; return (id !== 'bed-king' || /main|master/.test(label)) && c.w + 110 <= w && c.d + 70 <= h; }) || 'bed-single';
    const c = CATALOG_BY_ID.get(bed)!;
    if (put(bed, cx, top(c.d))) {
      if (w >= c.w + 2 * 55) { put('side-table', cx - c.w / 2 - 28, top(40)); put('side-table', cx + c.w / 2 + 28, top(40)); }
      const foot = top(c.d) + c.d / 2;
      if (h >= c.d + 60 + 90) put('wardrobe', cx, bottom(60), 180);
      if (h >= c.d + 200 && w >= c.w + 60) put('rug', cx, foot + 45, 0, { w: Math.min(c.w + 40, w - 60), d: 70 });
      if (w >= c.w + 2 * 55 + 120 && h >= 260) put('dresser', right(45), cy + 30, 90); else if (w >= c.w + 170) put('dresser', right(45), foot - 40, 90);
      if (w >= c.w + 140) plant(left(45), bottom(45));
    }
  } else if (kind === 'bath') {
    out.push(...arranged(x0, y0, w, h, gap, wetScore, (vput, vw, vh) => {
      vput('wc', gap + 25, gap + 65 / 2);
      if (vw >= 120) vput('basin', vw - gap - 25, gap + 20);
      if (vh >= 280 && vw >= 180) vput('bathtub', vw / 2, vh - gap - 75 / 2, 180); else if (vh >= 200 && vw >= 100) vput('shower', vw - gap - 45, vh - gap - 45);
    }));
  } else if (kind === 'kitchen') {
    out.push(...kitchenFittings(x0, y0, w, h, gap, open, /dining/.test(label)));
  } else if (/^(utility|wash|laundry)/.test(label)) {
    // The wash area: washing machine and a wash sink on the wall without a door.
    out.push(...arranged(x0, y0, w, h, gap, wetScore, (vput, vw) => {
      vput('washer', gap + 30, gap + 30);
      if (vw >= 2 * gap + 60 + 70) vput('kitchen-sink', vw - gap - 30, gap + 25, 0, { w: 60, d: 50 });
    }));
  } else if (kind === 'living' && /living|lounge|hall|family/.test(label)) {
    // TV on the north wall, the sofa facing it from the south, a rug and a coffee table between them, armchairs at the sides.
    put('tv-unit', cx, top(40));
    const sofa = put('sofa-3', cx, bottom(90), 180) ? 'sofa-3' : put('sofa-2', cx, bottom(85), 180) ? 'sofa-2' : '';
    if (sofa) {
      const sw = CATALOG_BY_ID.get(sofa)!.w, mid = bottom(90) - 110;
      put('rug', cx, mid, 0, { w: Math.min(sw + 40, w - 60), d: 140 });
      put('coffee-table', cx, mid);
      if (w >= sw + 2 * 100) { put('armchair', cx - sw / 2 - 60, mid, 270); put('armchair', cx + sw / 2 + 60, mid, 90); }
    }
    corners(w >= 400 ? 2 : 1);
    if (/dining/.test(label)) put('dining-4', cx, y0 + h * 0.4);
  } else if (kind === 'living' && /dining/.test(label)) {
    put('dining-6', cx, cy) || put('dining-4', cx, cy) || put('round-table', cx, cy);
    corners(1);
  } else if (kind === 'pooja') { put('pooja-unit', cx, top(45)); }
  else if (kind === 'parking') put('car', cx, cy, w > h ? 90 : 0);
  else if (/study|office|library/.test(label)) {
    put('desk', cx, top(60)); put('office-chair', cx, top(60) + 60, 180);
    put('bookshelf', cx, bottom(30), 180); plant(right(45), bottom(45));
  } else if (/foyer|verandah|veranda|sit-?out|entrance/.test(label)) {
    // A pair of chairs with a round side table, a shoe rack by the wall and plants.
    if (w >= 200 && h >= 150) { put('armchair', cx - 60, cy, 270); put('armchair', cx + 60, cy, 90); }
    put('shoe-rack', left(35), top(90), 270);
    corners(2);
  } else if (/balcony|terrace|deck/.test(label)) {
    if (w >= 170 && h >= 150) { put('round-table', cx, cy, 0, { w: 70, d: 70 }); put('chair', cx - 60, cy, 270); put('chair', cx + 60, cy, 90); }
    corners(2);
  } else if (kind === 'garden' && w * h > 140000) { put('tree', cx, cy); corners(2); }
  else if (kind === 'garden') corners(2);
  return out;
}

// Engine cells have the outer wall's outside face on the cell edge, but a document outline runs along wall centre-lines.
// Each outer side of a walled room (one no other walled room touches) moves in by half the outer wall, so in 2D and 3D the
// outside face of the wall lands exactly on the buildable edge (or on the edge of the car porch or lawn beside it).
function centreLine(r: Room, rooms: Room[]) {
  if (!isWalledRoom(r)) return rectPts(cm(r.x), cm(r.y), cm(r.w), cm(r.h));
  const e = outerSides(r, rooms), half = PLAN_CONFIG.extWall / 2;
  const x0 = r.x + (e.W ? half : 0), x1 = r.x + r.w - (e.E ? half : 0), y0 = r.y + (e.N ? half : 0), y1 = r.y + r.h - (e.S ? half : 0);
  return rectPts(cm(x0), cm(y0), cm(x1) - cm(x0), cm(y1) - cm(y0));
}

// Which sides of a clear rectangle have doors and windows (an opening within 40 cm of the side, along it).
export function openingSides(openings: DocOpening[], c: { x: number; y: number; w: number; h: number }): RoomOpenings {
  const sides = (kind: 'door' | 'window') => {
    const out = new Set<Side>(), m = 40;
    for (const o of openings) {
      if (o.kind !== kind) continue;
      const inX = o.x > c.x - 5 && o.x < c.x + c.w + 5, inY = o.y > c.y - 5 && o.y < c.y + c.h + 5;
      if (inX && Math.abs(o.y - c.y) < m) out.add('N');
      if (inX && Math.abs(o.y - c.y - c.h) < m) out.add('S');
      if (inY && Math.abs(o.x - c.x) < m) out.add('W');
      if (inY && Math.abs(o.x - c.x - c.w) < m) out.add('E');
    }
    return [...out];
  };
  return { doors: sides('door'), windows: sides('window') };
}

const furnish = (r: Room, openings: DocOpening[]) => { const c = { x: cm(r.inner.x), y: cm(r.inner.y), w: cm(r.inner.w), h: cm(r.inner.h) }; return furnishArea(r.kind, r.name, c.x, c.y, c.w, c.h, openingSides(openings, c)); };

// Furniture for every room of a floor that has none yet, for designs saved before rooms were furnished. Rooms that are not
// rectangles are left alone; furniture goes in the clear area inside the walls actually around each room.
export function furnishFloor(f: DocFloor): DocItem[] {
  const inside = (it: DocItem, b: ReturnType<typeof bounds>) => it.x > b.x && it.x < b.x + b.w && it.y > b.y && it.y < b.y + b.h;
  const added: DocItem[] = [], segs = floorWalls(f);
  for (const r of f.rooms) {
    if (!isRect(r.pts)) continue;
    const b = bounds(r.pts), clear = roomClear(f, r, segs).rect;
    if (!clear || f.items.some(it => inside(it, b))) continue;
    added.push(...furnishArea(r.kind, r.name, clear.x, clear.y, clear.w, clear.h, openingSides(f.openings, clear)));
  }
  return added;
}

export function planToDoc(plan: Plan, input: PlanInput): PlanDoc {
  const floors: DocFloor[] = plan.floors.map((f, level) => {
    const floor = emptyFloor(level, f.label);
    floor.height = DEFAULT_HEIGHT;
    floor.rooms = f.rooms.map(r => ({ id: newId('r'), name: r.name, kind: r.kind, pts: centreLine(r, f.rooms), ...(r.outdoor || r.outside ? { outdoor: true } : {}), ...(r.outside || r.kind === 'parking' ? { walls: false } : {}) }));
    floor.openings = [
      ...f.doors.map((d): DocOpening => ({
        id: newId('o'), kind: 'door', style: d.entry ? 'main' : 'single', x: cm(d.x), y: cm(d.y), angle: d.wall === 'h' ? 0 : 90, width: cm(d.width), height: d.entry ? 220 : 210,
        // engine: the leaf swings towards `swing`; the model swings to the wall's left normal (-sin, cos) unless flip.
        flip: d.wall === 'h' ? d.swing.y < 0 : d.swing.x > 0, hingeEnd: d.hinge === 'hi',
      })),
      // A kitchen window clears the 90 cm platform and its splash-back: sill at 110 cm, the head at the usual 210 cm.
      ...f.windows.filter(w => w.type === 'window').map((w): DocOpening => { const kitchen = f.rooms.find(r => r.id === w.room)?.kind === 'kitchen'; return { id: newId('o'), kind: 'window', style: input.arch === 'modern' ? 'sliding' : 'standard', x: cm(w.x), y: cm(w.y), angle: w.wall === 'h' ? 0 : 90, width: cm(w.width), height: kitchen ? KITCHEN_SILL_HEIGHT : 120, sill: kitchen ? KITCHEN_SILL : 90 }; }),
    ];
    // Doors and windows on the outer walls were placed on the building edge: put them on the wall centre-line.
    const segs = floorWalls(floor);
    for (const o of floor.openings) { const w = nearestWall(floor, o, floor.ext, segs); if (w) { o.x = Math.round(w.point.x * 10) / 10; o.y = Math.round(w.point.y * 10) / 10; } }
    floor.items = f.rooms.flatMap(r => furnish(r, floor.openings));
    return floor;
  });
  return {
    kind: 'ismart-house-plan', version: 1, name: input.name || 'My house plan', unit: input.unit === 'm' ? 'm' : 'ft', grid: input.unit === 'm' ? 10 : ftToCm(0.5),
    plot: { w: cm(plan.plotE), h: cm(plan.plotN), road: plan.roadSide, setbacks: { N: cm(plan.setbacks.N), E: cm(plan.setbacks.E), S: cm(plan.setbacks.S), W: cm(plan.setbacks.W) },
      ...(plan.outline ? { pts: plan.outline.map(p => ({ x: cm(p.x), y: cm(p.y) })), inset: (plan.buildOutline ?? []).map(p => ({ x: cm(p.x), y: cm(p.y) })) } : {}) },
    floors, source: input, updatedAt: new Date().toISOString(),
  };
}
