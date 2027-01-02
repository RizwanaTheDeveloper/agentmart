// Turns a generated layout (engine Plan, feet) into an editable plan document (centimetres) with rooms, wall
// thicknesses, doors, windows and starter furniture, so any generated layout can be edited by hand.
import { cleanNorth } from './compass.ts';
import { PLAN_CONFIG, hasOutsideStairs, isWalledRoom, outerSides, roadOf, secondRoad, type Plan, type PlanInput, type Room } from './engine.ts';
import { KITCHEN_SILL, KITCHEN_SILL_HEIGHT, furnishArea, type RoomOpenings, type Side } from './furnish.ts';
import { openingsAround } from './validate.ts';
import { DEFAULT_HEIGHT, bounds, emptyFloor, floorWalls, ftToCm, isRect, isWalled, nearestWall, newId, rectPts, roomClear, type DocFloor, type DocItem, type DocOpening, type PlanDoc } from './model.ts';

const cm = (ft: number) => Math.round(ftToCm(ft) * 10) / 10;

export { KITCHEN_DEPTH, KITCHEN_SILL, KITCHEN_SILL_HEIGHT, furnishArea, type RoomOpenings, type Side } from './furnish.ts';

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

// An open porch, balcony or lawn has no walls of its own: furniture keeps clear of the walls of the rooms beside it.
const OPEN_EDGE = 12;
const inset = (c: { x: number; y: number; w: number; h: number }, open: boolean) => open ? { x: c.x + OPEN_EDGE, y: c.y + OPEN_EDGE, w: Math.max(0, c.w - 2 * OPEN_EDGE), h: Math.max(0, c.h - 2 * OPEN_EDGE) } : c;
// Rooms alike in size and openings (the guest rooms of a floor) are worked out once and copied.
function furnish(r: Room, openings: DocOpening[], done: Map<string, DocItem[]>, screen?: Side, compass?: number): DocItem[] {
  const c = inset({ x: cm(r.inner.x), y: cm(r.inner.y), w: cm(r.inner.w), h: cm(r.inner.h) }, !isWalledRoom(r)), at = openingsAround(c, openings, 38), n = (v: number) => Math.round(v);
  const key = [r.kind, r.name.replace(/[\sG]*\d+$/, ''), n(c.w), n(c.h), screen, ...at.map(o => [o.kind, o.style, n(o.x - c.x), n(o.y - c.y), n(o.angle), n(o.width), o.sill, !!o.flip].join())].join('|'), had = done.get(key);
  const items = had ? had.map(it => ({ ...it, id: newId('f'), x: it.x + c.x, y: it.y + c.y })) : furnishArea(r.kind, r.name, c.x, c.y, c.w, c.h, { at, ...(screen ? { screen } : {}), ...(compass === undefined ? {} : { compass }) });
  if (!had) done.set(key, items.map(it => ({ ...it, x: it.x - c.x, y: it.y - c.y })));
  return items;
}

// Furniture for every room of a floor that has none yet, for designs saved before rooms were furnished. Rooms that are not
// rectangles are left alone; furniture goes in the clear area inside the walls actually around each room.
export function furnishFloor(f: DocFloor): DocItem[] {
  const inside = (it: DocItem, b: ReturnType<typeof bounds>) => it.x > b.x && it.x < b.x + b.w && it.y > b.y && it.y < b.y + b.h;
  const added: DocItem[] = [], segs = floorWalls(f);
  for (const r of f.rooms) {
    if (!isRect(r.pts)) continue;
    const b = bounds(r.pts), clear = roomClear(f, r, segs).rect;
    if (!clear || f.items.some(it => inside(it, b))) continue;
    const c = inset(clear, !isWalled(r));
    added.push(...furnishArea(r.kind, r.name, c.x, c.y, c.w, c.h, { at: openingsAround(c, f.openings, 38) }));
  }
  return added;
}

// Bathroom and store windows are ventilators high in the wall. A hall with a screen needs more height than a home.
const HIGH_SILL = 150, THEATRE_HEIGHT = [548.6, 426.7];

// A lift door slides, and so does the door of a dressing room too small for a leaf to swing clear of the wardrobe.
const slides = (r?: Room) => !!r && (r.kind === 'lift' || /^(Dress|Walk-in)/.test(r.name) && Math.min(r.inner.w, r.inner.h) < 6.5);
// A design as the Vastu review reads it: the compass, second road and rules chosen for the project, on the rooms as drawn.
export function docForVastu(doc: PlanDoc, input: PlanInput): PlanDoc {
  const { road2: _road2, ...plot } = doc.plot, { north: _north, vastu: _vastu, ...rest } = doc, road2 = secondRoad(input), north = cleanNorth(input.north);
  return { ...rest, plot: { ...plot, ...(road2 && doc.plot.road === roadOf(input.facing) ? { road2 } : {}) }, ...(north ? { north } : {}), ...(input.vastuPrefs ? { vastu: input.vastuPrefs } : {}) };
}

export function planToDoc(plan: Plan, input: PlanInput): PlanDoc {
  let screen: Side | undefined;
  const done = new Map<string, DocItem[]>();
  const floors: DocFloor[] = plan.floors.map((f, level) => {
    const floor = emptyFloor(level, f.label);
    floor.height = plan.type === 'theatre' ? THEATRE_HEIGHT[plan.floors.length > 1 ? 1 : 0] : DEFAULT_HEIGHT;
    floor.rooms = f.rooms.map(r => ({ id: newId('r'), name: r.name, kind: r.kind, pts: centreLine(r, f.rooms), ...(r.outdoor || r.outside ? { outdoor: true } : {}), ...(r.outside || r.kind === 'parking' ? { walls: false } : {}) }));
    floor.openings = [
      ...f.doors.map((d): DocOpening => ({
        id: newId('o'), kind: 'door', style: d.open ? 'opening' : d.entry ? 'main' : d.exit ? 'exit' : slides(f.rooms.find(r => r.id === d.room)) ? 'sliding' : 'single', x: cm(d.x), y: cm(d.y), angle: d.wall === 'h' ? 0 : 90, width: cm(d.width), height: d.open && d.width > 9 ? floor.height - 110 : d.entry ? 220 : 210, // a stage front is nearly as high as the hall
        // engine: the leaf swings towards `swing`; the model swings to the wall's left normal (-sin, cos) unless flip.
        flip: d.wall === 'h' ? d.swing.y < 0 : d.swing.x > 0, hingeEnd: d.hinge === 'hi',
      })),
      // A kitchen window clears the 90 cm platform and its splash-back: sill at 110 cm, the head at the usual 210 cm.
      ...f.windows.filter(w => w.type === 'window').map((w): DocOpening => { const at = f.rooms.find(r => r.id === w.room), kitchen = at?.kind === 'kitchen', high = at?.kind === 'bath' || /^(Store|Pantry|Shop store|Office store|Dress|Walk-in)/.test(at?.name ?? ''); return { id: newId('o'), kind: 'window', style: input.arch === 'modern' ? 'sliding' : 'standard', x: cm(w.x), y: cm(w.y), angle: w.wall === 'h' ? 0 : 90, width: cm(w.width), height: kitchen ? KITCHEN_SILL_HEIGHT : high ? 60 : 120, sill: kitchen ? KITCHEN_SILL : high ? HIGH_SILL : 90 }; }),
    ];
    // Doors and windows on the outer walls were placed on the building edge: put them on the wall centre-line.
    const segs = floorWalls(floor);
    for (const o of floor.openings) { const w = nearestWall(floor, o, floor.ext, segs); if (w) { o.x = Math.round(w.point.x * 10) / 10; o.y = Math.round(w.point.y * 10) / 10; } }
    // Balcony seats face the same way as the auditorium below them.
    const stage = floor.openings.find(o => o.style === 'opening' && o.width > 250), hall = f.rooms.find(r => /^Auditorium/.test(r.name));
    if (stage && hall) screen = openingSides([stage], { x: cm(hall.inner.x), y: cm(hall.inner.y), w: cm(hall.inner.w), h: cm(hall.inner.h) }).doors?.[0];
    floor.items = f.rooms.flatMap(r => furnish(r, floor.openings, done, /^(Auditorium|Balcony seating)/.test(r.name) ? screen : undefined, input.vastu === false ? undefined : cleanNorth(input.north)));
    return floor;
  });
  return {
    kind: 'ismart-house-plan', version: 1, name: input.name || 'My house plan', unit: input.unit === 'm' ? 'm' : 'ft', grid: input.unit === 'm' ? 10 : ftToCm(0.5),
    plot: { w: cm(plan.plotE), h: cm(plan.plotN), road: plan.roadSide, ...(secondRoad(input) ? { road2: secondRoad(input) } : {}), setbacks: { N: cm(plan.setbacks.N), E: cm(plan.setbacks.E), S: cm(plan.setbacks.S), W: cm(plan.setbacks.W) },
      ...(plan.outline ? { pts: plan.outline.map(p => ({ x: cm(p.x), y: cm(p.y) })), inset: (plan.buildOutline ?? []).map(p => ({ x: cm(p.x), y: cm(p.y) })) } : {}) },
    floors, ...(hasOutsideStairs(input) ? { outsideStairs: true } : {}), ...(cleanNorth(input.north) ? { north: cleanNorth(input.north) } : {}), ...(input.vastuPrefs ? { vastu: input.vastuPrefs } : {}), source: input, updatedAt: new Date().toISOString(),
  };
}
