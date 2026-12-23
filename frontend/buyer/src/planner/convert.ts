// Turns a generated layout (engine Plan, feet) into an editable plan document (centimetres) with rooms, wall
// thicknesses, doors, windows and starter furniture, so any generated layout can be edited by hand.
import { CATALOG_BY_ID } from './catalog.ts';
import { PLAN_CONFIG, isWalledRoom, outerSides, type Plan, type PlanInput, type Room, type RoomKind } from './engine.ts';
import { DEFAULT_HEIGHT, bounds, emptyFloor, floorWalls, ftToCm, isRect, nearestWall, newId, rectPts, roomClear, type DocFloor, type DocItem, type DocOpening, type PlanDoc } from './model.ts';

const cm = (ft: number) => Math.round(ftToCm(ft) * 10) / 10;

// Starter furniture for a room's clear area (x0, y0, w, h in cm), placed only where it fits.
// Rotation follows the 2D symbols: at 0 the item's back is to the north (smaller y), so things on the south wall turn 180.
export function furnishArea(kind: RoomKind, name: string, x0: number, y0: number, w: number, h: number): DocItem[] {
  const out: DocItem[] = [], gap = 8;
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
    put('wc', x0 + gap + 25, top(65));
    if (w >= 120) put('basin', right(50), top(40));
    if (h >= 280 && w >= 180) put('bathtub', cx, bottom(75), 180); else if (h >= 200 && w >= 100) put('shower', right(90), bottom(90));
  } else if (kind === 'kitchen') {
    const len = Math.min(300, w - 2 * gap);
    if (len >= 120) out.push({ id: newId('f'), cat: 'counter', x: x0 + gap + len / 2, y: top(60), rot: 0, w: len, d: 60 });
    if (len >= 200) { put('stove', x0 + gap + len * 0.7, top(60)); put('kitchen-sink', x0 + gap + len * 0.3, top(60)); }
    if (h >= 220) put('fridge', right(70), bottom(70), 180);
    if (h >= 220 && w >= 220) put('washer', left(60), bottom(60), 180);
    if (/dining/.test(label) && h >= 330) put('dining-4', cx, y0 + h * 0.65);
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

const furnish = (r: Room) => furnishArea(r.kind, r.name, cm(r.inner.x), cm(r.inner.y), cm(r.inner.w), cm(r.inner.h));

// Furniture for every room of a floor that has none yet, for designs saved before rooms were furnished. Rooms that are not
// rectangles are left alone; furniture goes in the clear area inside the walls actually around each room.
export function furnishFloor(f: DocFloor): DocItem[] {
  const inside = (it: DocItem, b: ReturnType<typeof bounds>) => it.x > b.x && it.x < b.x + b.w && it.y > b.y && it.y < b.y + b.h;
  const added: DocItem[] = [], segs = floorWalls(f);
  for (const r of f.rooms) {
    if (!isRect(r.pts)) continue;
    const b = bounds(r.pts), clear = roomClear(f, r, segs).rect;
    if (!clear || f.items.some(it => inside(it, b))) continue;
    added.push(...furnishArea(r.kind, r.name, clear.x, clear.y, clear.w, clear.h));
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
      ...f.windows.filter(w => w.type === 'window').map((w): DocOpening => ({ id: newId('o'), kind: 'window', style: input.arch === 'modern' ? 'sliding' : 'standard', x: cm(w.x), y: cm(w.y), angle: w.wall === 'h' ? 0 : 90, width: cm(w.width), height: 120, sill: 90 })),
    ];
    // Doors and windows on the outer walls were placed on the building edge: put them on the wall centre-line.
    const segs = floorWalls(floor);
    for (const o of floor.openings) { const w = nearestWall(floor, o, floor.ext, segs); if (w) { o.x = Math.round(w.point.x * 10) / 10; o.y = Math.round(w.point.y * 10) / 10; } }
    floor.items = f.rooms.flatMap(furnish);
    return floor;
  });
  return {
    kind: 'ismart-house-plan', version: 1, name: input.name || 'My house plan', unit: input.unit === 'm' ? 'm' : 'ft', grid: input.unit === 'm' ? 10 : ftToCm(0.5),
    plot: { w: cm(plan.plotE), h: cm(plan.plotN), road: plan.roadSide, setbacks: { N: cm(plan.setbacks.N), E: cm(plan.setbacks.E), S: cm(plan.setbacks.S), W: cm(plan.setbacks.W) } },
    floors, source: input, updatedAt: new Date().toISOString(),
  };
}
