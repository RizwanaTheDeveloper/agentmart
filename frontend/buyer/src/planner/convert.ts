// Turns a generated layout (engine Plan, feet) into an editable plan document (centimetres) with rooms, wall
// thicknesses, doors, windows and starter furniture, so any generated layout can be edited by hand.
import { CATALOG_BY_ID } from './catalog.ts';
import type { Plan, PlanInput, Room } from './engine.ts';
import { DEFAULT_HEIGHT, emptyFloor, ftToCm, newId, rectPts, type DocFloor, type DocItem, type DocOpening, type PlanDoc } from './model.ts';

const cm = (ft: number) => Math.round(ftToCm(ft) * 10) / 10;

// Starter furniture for a room, placed inside its clear area only when it fits.
function furnish(r: Room): DocItem[] {
  const x0 = cm(r.inner.x), y0 = cm(r.inner.y), w = cm(r.inner.w), h = cm(r.inner.h), out: DocItem[] = [], gap = 8;
  const put = (cat: string, x: number, y: number, rot = 0) => {
    const c = CATALOG_BY_ID.get(cat); if (!c) return false;
    const iw = rot % 180 ? c.d : c.w, ih = rot % 180 ? c.w : c.d;
    if (iw > w - 2 * gap || ih > h - 2 * gap) return false;
    out.push({ id: newId('f'), cat, x: Math.min(x0 + w - gap - iw / 2, Math.max(x0 + gap + iw / 2, x)), y: Math.min(y0 + h - gap - ih / 2, Math.max(y0 + gap + ih / 2, y)), rot, w: c.w, d: c.d });
    return true;
  };
  const cx = x0 + w / 2, top = (d: number) => y0 + gap + d / 2, bottom = (d: number) => y0 + h - gap - d / 2;
  if (r.kind === 'bed') {
    const bed = ['bed-king', 'bed-double', 'bed-single'].find(id => { const c = CATALOG_BY_ID.get(id)!; return (id !== 'bed-king' || r.name === 'Main bedroom') && c.w + 110 <= w && c.d + 70 <= h; }) || 'bed-single';
    const c = CATALOG_BY_ID.get(bed)!;
    if (put(bed, cx, top(c.d))) {
      if (w >= c.w + 2 * 55) { put('side-table', cx - c.w / 2 - 28, top(40)); put('side-table', cx + c.w / 2 + 28, top(40)); }
      if (h >= c.d + 60 + 90) put('wardrobe', cx, bottom(60));
    }
  } else if (r.kind === 'bath') {
    put('wc', x0 + gap + 25, top(65));
    if (w >= 120) put('basin', x0 + w - gap - 30, top(40));
    if (h >= 200 && w >= 100) put('shower', x0 + w - gap - 45, bottom(90));
  } else if (r.kind === 'kitchen') {
    const len = Math.min(300, w - 2 * gap);
    if (len >= 120) out.push({ id: newId('f'), cat: 'counter', x: x0 + gap + len / 2, y: top(60), rot: 0, w: len, d: 60 });
    if (len >= 200) { put('stove', x0 + gap + len * 0.7, top(60)); put('kitchen-sink', x0 + gap + len * 0.3, top(60)); }
    if (h >= 220) put('fridge', x0 + w - gap - 35, bottom(70));
    if (/dining/i.test(r.name) && h >= 330) put('dining-4', cx, y0 + h * 0.65);
  } else if (r.kind === 'living' && /living|lounge|hall/i.test(r.name)) {
    put('tv-unit', cx, top(40));
    if (put('sofa-3', cx, bottom(90)) || put('sofa-2', cx, bottom(85))) put('coffee-table', cx, bottom(90) - 100);
    if (/dining/i.test(r.name)) put('dining-4', cx, y0 + h * 0.45);
  } else if (r.kind === 'living' && /dining/i.test(r.name)) {
    put('dining-6', cx, y0 + h / 2) || put('dining-4', cx, y0 + h / 2) || put('round-table', cx, y0 + h / 2);
  } else if (r.kind === 'pooja') put('pooja-unit', cx, top(45));
  else if (r.kind === 'parking') put('car', cx, y0 + h / 2, w > h ? 90 : 0);
  else if (/study|office|library/i.test(r.name)) { put('desk', cx, top(60)); put('office-chair', cx, top(60) + 60); if (/library/i.test(r.name)) put('bookshelf', cx, bottom(30)); }
  else if (r.kind === 'garden' && r.w * r.h > 150) put('tree', cx, y0 + h / 2);
  return out;
}

export function planToDoc(plan: Plan, input: PlanInput): PlanDoc {
  const floors: DocFloor[] = plan.floors.map((f, level) => {
    const floor = emptyFloor(level, f.label);
    floor.height = DEFAULT_HEIGHT;
    floor.rooms = f.rooms.map(r => ({ id: newId('r'), name: r.name, kind: r.kind, pts: rectPts(cm(r.x), cm(r.y), cm(r.w), cm(r.h)), ...(r.outdoor || r.outside ? { outdoor: true } : {}), ...(r.outside || r.kind === 'parking' ? { walls: false } : {}) }));
    floor.openings = [
      ...f.doors.map((d): DocOpening => ({
        id: newId('o'), kind: 'door', style: d.entry ? 'main' : 'single', x: cm(d.x), y: cm(d.y), angle: d.wall === 'h' ? 0 : 90, width: cm(d.width), height: d.entry ? 220 : 210,
        // engine: the leaf swings towards `swing`; the model swings to the wall's left normal (-sin, cos) unless flip.
        flip: d.wall === 'h' ? d.swing.y < 0 : d.swing.x > 0, hingeEnd: d.hinge === 'hi',
      })),
      ...f.windows.filter(w => w.type === 'window').map((w): DocOpening => ({ id: newId('o'), kind: 'window', style: input.arch === 'modern' ? 'sliding' : 'standard', x: cm(w.x), y: cm(w.y), angle: w.wall === 'h' ? 0 : 90, width: cm(w.width), height: 120, sill: 90 })),
    ];
    floor.items = f.rooms.flatMap(furnish);
    return floor;
  });
  return {
    kind: 'ismart-house-plan', version: 1, name: input.name || 'My house plan', unit: input.unit === 'm' ? 'm' : 'ft', grid: input.unit === 'm' ? 10 : ftToCm(0.5),
    plot: { w: cm(plan.plotE), h: cm(plan.plotN), road: plan.roadSide, setbacks: { N: cm(plan.setbacks.N), E: cm(plan.setbacks.E), S: cm(plan.setbacks.S), W: cm(plan.setbacks.W) } },
    floors, source: input, updatedAt: new Date().toISOString(),
  };
}
