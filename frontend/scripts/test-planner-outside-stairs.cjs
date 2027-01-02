// Stairs outside the house, from the ground to the roof terrace (buyer/src/planner/outside-stairs.ts and fit-stairs.ts).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const at = f => import(pathToFileURL(path.join(__dirname, '../buyer/src/planner', f)).href);
const load = async () => ({ e: await at('engine.ts'), c: await at('convert.ts'), m: await at('model.ts'), o: await at('outside-stairs.ts'), f: await at('fit-stairs.ts') });
const FACINGS = ['North', 'East', 'South', 'West'];
const meets = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

// Everything that must hold for the stairs of a plan.
function sound({ m }, doc, s, tag) {
  const all = [...s.steps, ...s.landings], top = Math.max(...all.map(q => q.top)), height = 45 + doc.floors.reduce((n, f) => n + f.height, 0);
  assert.ok(Math.abs(top - height) < 0.1 && Math.abs(s.height - height) < 0.1, `${tag}: reaches the roof`);
  assert.notEqual(s.side, doc.plot.road, `${tag}: not on the road side`);
  assert.ok(s.rise <= 19 && s.tread >= 24 && s.width >= 75, `${tag}: usable steps`);
  // Every surface is one riser above the one before, from the ground up.
  const tops = [...new Set(all.map(q => Math.round(q.top * 10) / 10))].sort((a, b) => a - b);
  tops.reduce((a, b) => { assert.ok(b - a <= 19, `${tag}: a step of ${b - a} cm`); return b; }, 0);
  for (const q of all) {
    assert.ok(q.x >= -0.5 && q.y >= -0.5 && q.x + q.w <= doc.plot.w + 0.5 && q.y + q.h <= doc.plot.h + 0.5, `${tag}: inside the plot`);
    if (doc.plot.pts) assert.ok(m.pointInPolygon({ x: q.x + q.w / 2, y: q.y + q.h / 2 }, doc.plot.pts), `${tag}: inside the plot's outline`);
    for (const fl of doc.floors) for (const r of fl.rooms) if (!(r.outdoor && r.kind === 'garden')) assert.ok(!meets(q, m.bounds(r.pts)), `${tag}: clear of ${r.name}`);
  }
  for (const fl of doc.floors) for (const o of fl.openings) if (o.kind === 'door') assert.ok(!meets({ x: o.x - 30, y: o.y - 30, w: 60, h: 60 }, s.rect), `${tag}: no door behind the stairs`);
  // The opening in the parapet is on an outer wall of the top floor.
  const roof = doc.floors.at(-1), mid = { x: (s.gate.a.x + s.gate.b.x) / 2, y: (s.gate.a.y + s.gate.b.y) / 2 };
  assert.ok(m.floorWalls(roof).some(w => w.ext && m.projectOnSegment(mid, w.a, w.b).d <= roof.ext / 2 + 3), `${tag}: steps off onto the roof`);
  // Flights one over another leave head room.
  for (const a of all) for (const b of all) if (b.top > a.top + 60 && meets(a, b)) assert.ok(b.top - 33 - a.top >= 200, `${tag}: head room`);
}

test('a one-storey home has outside stairs in its usual margins, and its rooms do not change', async () => {
  const k = await load(), { e, c, o } = k;
  for (const facing of FACINGS) for (const size of [{ width: 30, depth: 40 }, { width: 30, depth: 50, bedrooms: 3, parking: true }]) {
    const i = { ...e.defaultInput(), ...size, facing }, plan = e.buildPlan(i), doc = c.planToDoc(plan, i), s = o.outsideStairs(doc);
    assert.ok(s, `${facing} ${size.depth}: stairs`); sound(k, doc, s, `${facing} ${size.depth}`);
    const without = e.buildPlan({ ...i, outsideStairs: false });
    assert.deepEqual(plan.floors[0].rooms.map(r => [r.name, r.x, r.y, r.w, r.h]), without.floors[0].rooms.map(r => [r.name, r.x, r.y, r.w, r.h]));
    assert.equal(o.outsideStairs(c.planToDoc(without, { ...i, outsideStairs: false })), null, 'switched off');
  }
});

test('turning the stairs on widens a margin where needed, and every home that has them can use them', async () => {
  const k = await load(), { e, c, o, f } = k, d = e.defaultInput();
  const homes = { two: { ...d, width: 30, depth: 50, levels: 2 }, three: { ...d, width: 40, depth: 60, bedrooms: 3, levels: 3 }, duplex: e.presetInput('duplex', d), villa: e.presetInput('villa', d), mansion: { ...e.withTypeSize(d, 'mansion'), type: 'mansion', levels: 2 } };
  for (const [name, home] of Object.entries(homes)) for (const facing of ['East', 'South']) {
    const tag = `${name} ${facing}`, i = f.fitOutsideStairs({ ...home, facing }); assert.ok(i, `${tag}: room was found`);
    for (const side of ['front', 'rear', 'left', 'right']) assert.ok(i[side] >= home[side], `${tag}: no margin gets smaller`);
    const plan = e.buildPlan(i), doc = c.planToDoc(plan, i), s = o.outsideStairs(doc);
    assert.ok(!plan.issues.some(x => x.level === 'error'), `${tag}: the rooms still fit`); assert.ok(s, tag); sound(k, doc, s, tag);
  }
});

test('no stairs where there is no room, and none on shops or flats', async () => {
  const { e, c, o, f } = await load(), d = e.defaultInput();
  assert.equal(f.fitOutsideStairs({ ...d, width: 20, depth: 30, bedrooms: 1, bathrooms: 1 }), null);
  const shop = { ...e.withTypeSize(d, 'shop'), type: 'shop' };
  assert.equal(o.outsideStairs(c.planToDoc(e.buildPlan(shop), shop)), null);
});

test('the choice survives saving, and a design saved before outside stairs stays as it was', async () => {
  const { e, c, m, o } = await load(), i = e.defaultInput(), doc = c.planToDoc(e.buildPlan(i), i), back = m.normalizeDoc(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(o.outsideStairs(back), o.outsideStairs(doc));
  const old = { ...back }; delete old.outsideStairs; assert.equal(o.outsideStairs(old), null);
  assert.equal(e.normalizeInput({ ...i, outsideStairs: false }).outsideStairs, false);
  assert.ok(!('outsideStairs' in e.normalizeInput({ ...i, outsideStairs: 'yes' })));
});
