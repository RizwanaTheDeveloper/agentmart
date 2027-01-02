// Checks finished designs of the Home Planner, for every building type: rooms, doors, furniture, stairs, lifts, theatre seats,
// saving and editing, judged by the design checker (buyer/src/planner/validate.ts), which is itself tested with planted faults.
// Run from frontend/: npm run test:planner.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = '../buyer/src/planner/';
const load = async () => { const [e, c, v, m, cat, sym, seat, st] = await Promise.all(['engine', 'convert', 'validate', 'model', 'catalog', 'symbols', 'seating', 'stairs'].map(f => import(`${P}${f}.ts`))); return { e, c, v, m, cat, sym, seat, st }; };
const loadOps = () => import('../planner-studio/src/ops.ts');
const FACINGS = ['North', 'East', 'South', 'West'];
const PLOTS = [[20, 30], [30, 40], [30, 50], [40, 60]];
const errorsOf = list => list.filter(x => x.level === 'error');
const says = list => list.map(x => `${x.code}: ${x.message}`).join(' | ');

const home = (bedrooms, more = {}) => () => ({ bedrooms, bathrooms: bedrooms, ...more });
const TYPES = {
  '1 BHK': [home(1), PLOTS], '2 BHK': [home(2), PLOTS], '3 BHK': [home(3), PLOTS], '4 BHK': [home(4), PLOTS], '3 BHK on two floors': [home(3, { parking: true, levels: 2 }), PLOTS],
  duplex: [e => e.presetInput('duplex', e.defaultInput()), [[30, 50], [40, 60], [45, 65]]], villa: [e => e.presetInput('villa', e.defaultInput()), [[40, 60], [50, 80]]],
  mansion: [() => ({ type: 'mansion', bedrooms: 5, bathrooms: 5, levels: 2, parking: true }), [[40, 60], [80, 100], [120, 150]]], theatre: [() => ({ type: 'theatre', levels: 1 }), [[40, 60], [60, 100], [80, 140]]],
  'theatre with a balcony': [() => ({ type: 'theatre', levels: 2 }), [[45, 70], [80, 120]]],
  resort: [() => ({ type: 'resort', levels: 2, parking: true }), [[40, 60], [100, 150]]], commercial: [() => ({ type: 'shop', levels: 2 }), PLOTS], apartments: [() => ({ type: 'apartment', levels: 3 }), [[60, 80]]],
};
// Every plot either gives a design without errors, or a refusal that says why. fits: how many of the plots must give a design.
const FITS = { '1 BHK': 16, '2 BHK': 12, '3 BHK': 8, '4 BHK': 4, '3 BHK on two floors': 4, duplex: 12, villa: 8, mansion: 8, theatre: 12, 'theatre with a balcony': 8, resort: 4, commercial: 12, apartments: 4 };
for (const [type, [input, plots]] of Object.entries(TYPES)) test(`designs without errors: ${type}`, async () => {
  const { e, c, v, m } = await load(); let done = 0;
  // Flats are planned as whole units, not divided into rooms, so they are left unfurnished.
  for (const [width, depth] of plots) for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), ...input(e), width, depth, facing }, p = e.buildPlan(i), tag = `${type} ${width}x${depth} ${facing}`, bad = errorsOf(p.issues);
    if (bad.length) { assert.ok(bad.every(x => x.message.length > 20), `${tag}: refused without a reason`); continue; }
    done++;
    const doc = c.planToDoc(p, i), found = errorsOf(v.validateDoc(doc));
    for (const f of doc.floors) for (const r of f.rooms) if (['bed', 'living', 'kitchen', 'bath', 'hall', 'unit'].includes(r.kind) && !r.outdoor && !/^Flat/.test(r.name)) assert.ok(f.items.some(it => m.pointInPolygon(it, r.pts)), `${tag}: ${r.name} is empty`);
    assert.equal(found.length, 0, `${tag}: ${says(found.slice(0, 5))}`);
  }
  assert.ok(done >= FITS[type], `${done} of ${plots.length * 4} plots give a design, expected ${FITS[type]}`);
});

// ---- The checker itself: a sound room, then one fault at a time ----
async function soundRoom() {
  const { m } = await load(), ops = await loadOps(), doc = m.emptyDoc('Test', 1200, 1200), f = doc.floors[0];
  const id = ops.addRoom(f, { x: 300, y: 300 }, { x: 750, y: 700 }); Object.assign(f.rooms[0], { name: 'Bedroom', kind: 'bed' });
  ops.addOpening(f, 'door', { x: 300, y: 640 }); ops.addOpening(f, 'window', { x: 750, y: 500 });
  ops.addItem(f, 'bed-double', { x: 525, y: 420 }); const bed = f.items[0];
  return { doc, f, id, bed, ops, door: f.openings[0], glass: f.openings[1] };
}
test('checker: a sound room has no errors or warnings', async () => {
  const { v } = await load(), { doc } = await soundRoom(), list = v.validateDoc(doc).filter(x => x.level !== 'suggestion');
  assert.equal(list.length, 0, says(list));
});
test('checker: each planted fault is found, with advice', async () => {
  const { v } = await load();
  const faults = {
    'room-overlap': s => s.ops.addRoom(s.f, { x: 600, y: 300 }, { x: 1000, y: 700 }),
    'room-outside': s => s.ops.addRoom(s.f, { x: 1000, y: 300 }, { x: 1400, y: 700 }),
    'opening-off-wall': s => { s.door.x += 120; },
    'opening-past-wall': s => { s.door.y = 700; },
    'opening-height': s => { s.door.height = 400; },
    'opening-overlap': s => s.f.openings.push({ ...s.door, id: 'o_x', y: s.door.y - 30 }),
    'item-overlap': s => s.ops.addItem(s.f, 'wardrobe', { x: 525, y: 420 }),
    'item-blocks-door': s => s.ops.addItem(s.f, 'chair', { x: 345, y: 640 }),
    'item-outside': s => s.ops.addItem(s.f, 'sofa-3', { x: 100, y: 1000 }),
    'no-door': s => { s.f.openings.splice(0, 1); },
    'no-window': s => { s.f.openings.splice(1, 1); },
    'proportion': s => { s.f.items = []; s.ops.setRoomSize(s.f, s.id, 450, 140); },
  };
  for (const [code, plant] of Object.entries(faults)) {
    const s = await soundRoom(); plant(s);
    const hit = v.validateDoc(s.doc).find(x => x.code === code);
    assert.ok(hit, `${code} was not reported; got ${says(v.validateDoc(s.doc))}`); assert.ok(hit.advice?.length > 10, `${code} has no advice`);
  }
});
test('checker: furniture pushed into a wall is an error, and errors, warnings and suggestions stay apart', async () => {
  const { v } = await load(), s = await soundRoom(); s.bed.y = 330;
  const list = v.validateDoc(s.doc); assert.ok(errorsOf(list).some(x => x.item === s.bed.id), says(list));
  const bare = await soundRoom(); bare.f.items = [];
  const found = v.validateDoc(bare.doc); assert.equal(errorsOf(found).length, 0); assert.ok(found.some(x => x.code === 'missing-basic' && x.level === 'suggestion'));
});

// ---- Furniture from the real room: any size, any door ----
test('furniture placing: 480 rooms of every kind and size, doors on any side, never collide, block a door or leave the room', async () => {
  const { m, v, c } = await load(), ops = await loadOps(); let seed = 7, placed = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kinds = [['bed', 'Main bedroom'], ['bed', 'Bedroom 2'], ['bath', 'Bath 1'], ['kitchen', 'Kitchen'], ['living', 'Living room'], ['living', 'Living / dining'], ['living', 'Dining'], ['pooja', 'Pooja'], ['room', 'Study'], ['unit', 'Shop 1'], ['unit', 'Office 1'], ['room', 'Store']];
  for (let n = 0; n < 480; n++) {
    const [kind, name] = kinds[n % kinds.length], doc = m.emptyDoc('Test', 2000, 2000), f = doc.floors[0], small = kind === 'bath' || kind === 'pooja' || name === 'Store';
    const w = (small ? 130 : 230) + rnd() * (small ? 200 : 550), h = (small ? 130 : 230) + rnd() * (small ? 200 : 550), x = 400, y = 400;
    ops.addRoom(f, { x, y }, { x: x + w, y: y + h }); Object.assign(f.rooms[0], { kind, name });
    const spot = () => { const side = Math.floor(rnd() * 4), t = 0.25 + rnd() * 0.5; return side === 0 ? { x: x + w * t, y } : side === 1 ? { x: x + w, y: y + h * t } : side === 2 ? { x: x + w * t, y: y + h } : { x, y: y + h * t }; };
    ops.addOpening(f, 'door', spot()); if (rnd() < 0.3) ops.addOpening(f, 'door', spot()); ops.addOpening(f, 'window', spot());
    if (errorsOf(v.validateDoc(doc)).length) continue; // two openings landed on each other
    f.items = c.furnishFloor(f); placed += f.items.length;
    const bad = errorsOf(v.validateDoc(doc)); assert.equal(bad.length, 0, `${name} ${Math.round(w)}x${Math.round(h)} (room ${n}): ${says(bad)}`);
  }
  assert.ok(placed > 1000, `${placed} pieces placed`);
});

// ---- Building types ----
test('theatre: the seats drawn are the seats counted, they face the screen, with aisles, wheelchair places and two ways out', async () => {
  const { e, c, m, cat } = await load();
  for (const facing of FACINGS) for (const [width, depth] of [[60, 100], [80, 140]]) {
    const i = { ...e.defaultInput(), type: 'theatre', levels: 1, width, depth, facing }, p = e.buildPlan(i), f = c.planToDoc(p, i).floors[0], tag = `${facing} ${width}x${depth}`;
    const hall = f.rooms.find(r => /^Auditorium/.test(r.name)), stage = f.rooms.find(r => /^Screen/.test(r.name)), inside = r => f.items.filter(it => m.pointInPolygon(it, r.pts)), shape = it => cat.CATALOG_BY_ID.get(it.cat).shape;
    const rows = inside(hall).filter(it => shape(it) === 'seats'), seats = rows.reduce((n, it) => n + Math.round(it.w / 55), 0), counted = Number(/~(\d+) seats/.exec(hall.name)[1]);
    assert.ok(Math.abs(seats - counted) <= counted * 0.06, `${tag}: ${seats} seats drawn, ${counted} in the name`);
    const screen = inside(stage).find(it => shape(it) === 'screen'); assert.ok(screen, `${tag}: a screen`);
    for (const it of rows) { const a = it.rot * Math.PI / 180, dx = screen.x - it.x, dy = screen.y - it.y; assert.ok(-Math.sin(a) * dx + Math.cos(a) * dy > 0, `${tag}: a row faces away from the screen`); }
    assert.ok(inside(hall).some(it => shape(it) === 'bay'), `${tag}: a wheelchair place`);
    const ways = p.floors[0].doors.filter(d => d.room === p.floors[0].rooms.find(r => /^Auditorium/.test(r.name)).id && !d.open); assert.ok(ways.length >= 2, `${tag}: ${ways.length} doors to the hall`);
  }
});
test('emergency exit: one marked door to the open air, away from the main door, for every building type but the house', async () => {
  const { e, c, m } = await load();
  for (const [type, width, depth] of [['villa', 40, 60], ['mansion', 80, 110], ['apartment', 60, 80], ['shop', 50, 70], ['theatre', 70, 110], ['house', 30, 40]]) for (const facing of FACINGS) for (const levels of [1, 2]) {
    const i = { ...e.defaultInput(), type, width, depth, levels, facing, bedrooms: 3, bathrooms: 3 }, p = e.buildPlan(i), g = p.floors[0], tag = `${type} ${width}x${depth} ${facing} ${levels}`, exits = p.floors.flatMap(f => f.doors.filter(d => d.exit));
    assert.equal(exits.length, type === 'house' ? 0 : 1, `${tag}: exits`);
    if (!exits.length) continue;
    const d = exits[0], main = g.doors.find(q => q.entry), room = g.rooms.find(r => r.id === d.room);
    assert.ok(g.doors.includes(d), `${tag}: on the ground floor`);
    assert.ok(!['bed', 'bath', 'unit', 'lift', 'stairs'].includes(room.kind), `${tag}: opens from ${room.name}`);
    assert.ok(Math.hypot(d.x - main.x, d.y - main.y) >= Math.hypot(p.shell.w, p.shell.h) / 3, `${tag}: beside the main door`);
    const doc = c.planToDoc(p, i), o = doc.floors[0].openings.filter(q => q.style === 'exit'); assert.equal(o.length, 1, `${tag}: drawn once`);
    // One side of the door is the room, the other is outside every walled room.
    const a = o[0].angle * Math.PI / 180, sides = [60, -60].map(k => doc.floors[0].rooms.filter(r => m.isWalled(r) && m.pointInPolygon({ x: o[0].x - Math.sin(a) * k, y: o[0].y + Math.cos(a) * k }, r.pts)).length);
    assert.deepEqual(sides.sort(), [0, 1], `${tag}: leads outside`);
    if (type === 'theatre') { const hall = g.rooms.find(r => /^Auditorium/.test(r.name)), ways = g.doors.filter(q => q.room === hall.id && !q.open); assert.deepEqual([ways.filter(q => q.exit).length, ways.filter(q => !q.exit).length], [1, 1], `${tag}: one passage door and the exit`); }
  }
});
test('lifts: a shaft of usual size behind a lift hall, over itself on every floor, with stairs in line too', async () => {
  const { e } = await load(); let lifts = 0;
  for (const [type, width, depth, levels] of [['mansion', 80, 100, 2], ['mansion', 120, 150, 3], ['resort', 100, 150, 3], ['apartment', 60, 80, 4]]) for (const facing of FACINGS) {
    const p = e.buildPlan({ ...e.defaultInput(), type, width, depth, levels, facing, bedrooms: 5, bathrooms: 5 }), tag = `${type} ${width}x${depth} ${facing}`;
    if (errorsOf(p.issues).length) continue;
    const at = kind => p.floors.map(f => f.rooms.find(r => r.kind === kind)).filter(Boolean).map(r => [r.x, r.y, r.w, r.h].map(n => n.toFixed(3)).join());
    for (const kind of ['stairs', 'lift']) assert.ok(new Set(at(kind)).size <= 1, `${tag}: the ${kind} move between floors`);
    for (const f of p.floors) for (const r of f.rooms.filter(q => q.kind === 'lift')) { lifts++; assert.ok(r.w * r.h <= 90, `${tag}: a lift of ${Math.round(r.w * r.h)} sq ft`); assert.ok(f.doors.some(d => d.room === r.id), `${tag}: no lift door`); assert.ok(!f.windows.some(w => w.room === r.id), `${tag}: a window in the lift shaft`); }
  }
  assert.ok(lifts >= 8, `${lifts} lifts seen`);
});
test('attached rooms: a bath, dressing or pantry named for a room opens from that room', async () => {
  const { e } = await load(); let seen = 0;
  for (const [type, width, depth, levels] of [['villa', 50, 80, 2], ['mansion', 80, 100, 2], ['mansion', 120, 150, 3], ['resort', 100, 150, 2]]) for (const facing of FACINGS) {
    const p = e.buildPlan({ ...e.defaultInput(), type, width, depth, levels, facing, bedrooms: 4, bathrooms: 4 });
    if (errorsOf(p.issues).length) continue;
    for (const f of p.floors) for (const r of f.rooms.filter(q => q.attach && !q.outdoor)) { seen++; const d = f.doors.find(q => q.room === r.id); assert.equal(f.rooms.find(q => q.id === d?.from)?.name, r.attach, `${type} ${facing}: ${r.name}`); }
  }
  assert.ok(seen > 60, `${seen} attached rooms`);
});
test('open floors upstairs have a railing on every open side, and none on the ground', async () => {
  const { e, c, m } = await load(), i = { ...e.presetInput('villa', e.defaultInput()), width: 50, depth: 80 }, doc = c.planToDoc(e.buildPlan(i), i);
  assert.equal(m.railings(doc, 0).length, 0); assert.ok(m.railings(doc, 1).length > 0);
});

// ---- One model for the plan, the editor, the 3D view and saved projects ----
test('saving and opening again changes nothing: rooms, openings, furniture, checks', async () => {
  const { e, c, m, v } = await load();
  for (const [type, width, depth] of [['house', 40, 60], ['villa', 50, 80], ['theatre', 60, 100], ['shop', 40, 60]]) {
    const i = { ...e.defaultInput(), type, width, depth, levels: 2 }, doc = c.planToDoc(e.buildPlan(i), i), back = m.normalizeDoc(JSON.parse(JSON.stringify(doc)));
    assert.deepEqual(back.floors, JSON.parse(JSON.stringify(doc.floors)), type); assert.deepEqual(back.plot, JSON.parse(JSON.stringify(doc.plot)), type);
    assert.deepEqual(v.validateDoc(back), v.validateDoc(doc), type);
  }
});
test('a design saved by an earlier version still opens, and its own furniture is left where it was', async () => {
  const { m, v } = await load();
  const old = { kind: 'ismart-house-plan', version: 1, name: 'Old', unit: 'ft', grid: 15.24, plot: { w: 914, h: 1219, road: 'E', setbacks: { N: 60, E: 120, S: 60, W: 90 } },
    floors: [{ id: 'fl_1', name: 'Ground', level: 0, height: 304.8, ext: 22.86, int: 11.43, rooms: [{ id: 'r_1', name: 'Bedroom', kind: 'bed', pts: m.rectPts(100, 100, 400, 350) }], walls: [], openings: [{ id: 'o_1', kind: 'door', style: 'single', x: 500, y: 300, angle: 90, width: 90, height: 210 }], items: [{ id: 'f_1', cat: 'bed-queen', x: 300, y: 215, rot: 0, w: 150, d: 200 }], labels: [], dims: [] }] };
  const doc = m.normalizeDoc(structuredClone(old)); assert.ok(doc); assert.deepEqual(doc.floors[0].items, old.floors[0].items); assert.ok(Array.isArray(v.validateDoc(doc)));
});
test('changing a room size: furniture along its walls moves with them, and what no longer fits is reported, not hidden', async () => {
  const { m, v } = await load(), s = await soundRoom(), before = s.f.items.length;
  s.ops.addItem(s.f, 'wardrobe', { x: 700, y: 370 }); const it = s.f.items[1]; it.rot = 90; it.x = 750 - s.f.ext / 2 - it.d / 2 - 2;
  s.ops.resizeRoom(s.ops.clone(s.f), s.f, s.id, 'e', { x: 850, y: 0 });
  assert.equal(m.bounds(s.f.rooms[0].pts).w, 550); assert.ok(Math.abs(it.x - (850 - s.f.ext / 2 - it.d / 2 - 2)) < 1, `the wardrobe stays on its wall (x ${it.x})`);
  s.ops.resizeRoom(s.ops.clone(s.f), s.f, s.id, 'e', { x: 430, y: 0 });
  assert.equal(s.f.items.length, before + 1, 'nothing is deleted'); assert.ok(errorsOf(v.validateDoc(s.doc)).length > 0, 'a bed in a 130 cm room is reported');
});
test('symbols: every catalogue piece has a drawing inside its real size', async () => {
  const { cat, sym } = await load();
  for (const c of cat.CATALOG) {
    const marks = sym.symbolOf({ cat: c.id, w: c.w, d: c.d }); assert.ok(marks.length > 0, c.id);
    const chairs = cat.chairsOf({ cat: c.id, x: 0, y: 0, rot: 0, w: c.w, d: c.d }).length ? 80 : 0, X = c.w / 2 + chairs + 1, Y = c.d / 2 + chairs + 1;
    for (const q of marks) { const pts = q.t === 'rect' ? [[q.x, q.y], [q.x + q.w, q.y + q.h]] : q.t === 'oval' ? [[q.x - q.rx, q.y - q.ry], [q.x + q.rx, q.y + q.ry]] : q.t === 'line' ? [[q.x1, q.y1], [q.x2, q.y2]] : q.pts; for (const [x, y] of pts) assert.ok(Math.abs(x) <= X && Math.abs(y) <= Y, `${c.id}: drawn outside its size at ${x}, ${y}`); }
  }
});
test('homes of several floors: walls stand on walls, and no room stands over an open terrace or court', async () => {
  const { e } = await load(), over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.1, shares = [];
  for (const [type, width, depth] of [['villa', 40, 60], ['villa', 50, 80], ['villa', 60, 90], ['mansion', 80, 100]]) for (const facing of FACINGS) for (const levels of [2, 3]) for (const rooms of [4, 6]) for (const parking of [true, false]) {
    const i = { ...e.withTypeSize(e.defaultInput(), type), type, width, depth, facing, levels, bedrooms: rooms, bathrooms: rooms, parking }, p = e.buildPlan(i), tag = `${type} ${width}x${depth} ${facing} ${levels} floors ${rooms} bedrooms${parking ? ' car' : ''}`, share = e.wallsOver(p.floors);
    assert.deepEqual(errorsOf(p.issues), [], tag); assert.ok(share >= 84, `${tag}: only ${share.toFixed(1)}% of the walls upstairs stand on a wall`); shares.push(share);
    p.floors.slice(1).forEach((f, k) => { for (const r of f.rooms) if (!r.outdoor) for (const q of p.floors[k].rooms) assert.ok(!(q.kind === 'garden' && over(r, q)), `${tag}: ${r.name} stands over ${q.name}`); });
    const at = kind => p.floors.map(f => JSON.stringify(f.rooms.filter(r => r.kind === kind).map(r => [r.x, r.y, r.w, r.h].map(n => n.toFixed(3))))); for (const kind of ['stairs', 'lift']) assert.equal(new Set(at(kind)).size, 1, `${tag}: the ${kind} keep their place`);
  }
  assert.ok(shares.reduce((a, b) => a + b, 0) / shares.length >= 92, 'on average'); assert.ok(shares.filter(s => s >= 89).length / shares.length >= 0.9, 'most homes');
});
test('walls over walls is measured as it is: a wall on a wall counts, one beside it or over a porch does not', async () => {
  const { e } = await load(), r = (kind, x, y, w, h, more) => ({ kind, x, y, w, h, ...more }), low = { rooms: [r('room', 0, 0, 10, 10), r('room', 10, 0, 10, 10)] };
  assert.equal(e.wallsOver([low, low]), 100); assert.equal(e.wallsOver([low]), 100);
  assert.equal(e.wallsOver([low, { rooms: [r('room', 0, 0, 20, 10)] }]), 100);
  assert.ok(Math.abs(e.wallsOver([low, { rooms: [r('room', 0, 0, 5, 10), r('room', 5, 0, 15, 10)] }]) - 75) < 0.01);
  assert.ok(Math.abs(e.wallsOver([{ rooms: [r('parking', 0, 0, 10, 10)] }, { rooms: [r('bed', 0, 0, 10, 10)] }])) < 0.01);
});

// ---- Homes of several floors with the rooms placed by Vastu directions (versions 4 and 5) ----
const VASTU_OK = { kitchen: ['SE', 'NW'], main: ['SW', 'S', 'W'], bath: ['W', 'NW', 'N', 'S', 'E'], stairs: ['S', 'W', 'SW', 'E', 'N', 'NW', 'SE'] };
const vastuBreaks = p => [...p.floors.flatMap((f, n) => f.rooms.flatMap(r => { const ok = VASTU_OK[r.name === 'Main bedroom' ? 'main' : r.kind]; return ok && !r.outside && !ok.includes(r.vz) ? [`floor ${n}: ${r.name} in ${r.vz}`] : []; })), ...p.checks.filter(c => ['entrance', 'centre'].includes(c.id) && c.status === 'fail').map(c => c.id)];
// The most breaks each home may have: what the planner reaches now. Fewer is better; more means it got worse.
const VASTU_HOMES = [['villa', 40, 60, 'East', 2, 4, 4, true, 0], ['villa', 40, 60, 'East', 3, 5, 5, true, 0], ['villa', 50, 80, 'East', 3, 6, 6, true, 0], ['mansion', 80, 100, 'North', 2, 4, 4, true, 1], ['mansion', 80, 100, 'East', 2, 5, 5, true, 2]];
const vastuHome = (e, [type, width, depth, facing, levels, bedrooms, bathrooms, parking]) => ({ ...e.withTypeSize(e.defaultInput(), type), type, width, depth, facing, levels, bedrooms, bathrooms, parking });
test('hard homes of several floors: rooms stand where Vastu asks, on the walls below, at sizes that can be built', async () => {
  const { e } = await load();
  for (const h of VASTU_HOMES) {
    const p = e.buildPlan(vastuHome(e, h)), tag = h.slice(0, 6).join(' '), bad = vastuBreaks(p);
    assert.deepEqual(errorsOf(p.issues), [], tag); assert.ok(bad.length <= h[8], `${tag}: ${bad.join(', ')}`); assert.ok(e.wallsOver(p.floors) >= 86, `${tag}: ${e.wallsOver(p.floors).toFixed(1)}% on walls`);
    assert.equal(e.bathsOverLiving(p.floors), 0, `${tag}: a bathroom over the living or dining room`);
    for (const f of p.floors) for (const r of f.rooms) {
      if (r.kind === 'bath') assert.ok(Math.max(r.w, r.h) / Math.min(r.w, r.h) < 3, `${tag}: ${r.name} is a strip, ${r.w.toFixed(1)} x ${r.h.toFixed(1)}`);
      if (/2 cars/.test(r.name)) assert.ok(Math.min(r.w, r.h) >= 18.4, `${tag}: two cars do not fit in ${r.w.toFixed(1)} x ${r.h.toFixed(1)}`);
    }
  }
});
test('placing by Vastu is a preference: off when it is switched off, other buildings keep four versions, saved versions keep their meaning', async () => {
  const { e } = await load(), i = vastuHome(e, VASTU_HOMES[2]);
  assert.deepEqual(e.arrangementIds(i, 9), [0, 1, 2, 3, 4, 5]); assert.deepEqual(e.arrangementIds({ ...i, vastu: false }, 9), [0, 1, 2, 3]); assert.deepEqual(e.arrangementIds({ ...i, type: 'resort' }, 9), [0, 1, 2, 3]);
  assert.match(e.describeVariant(i, 0), /^Standard arrangement, bedrooms/); assert.match(e.describeVariant(i, 4), /Vastu/); assert.doesNotMatch(e.describeVariant(i, 3), /Vastu/);
});
test('the direction of the road is respected: the same home on each road keeps its kitchen and main bedroom out of bad directions', async () => {
  const { e } = await load(), bad = [];
  for (const facing of FACINGS) for (const levels of [2, 3]) { const p = e.buildPlan(vastuHome(e, ['villa', 50, 80, facing, levels, 5, 5, true])); assert.deepEqual(errorsOf(p.issues), [], facing); bad.push(...vastuBreaks(p).filter(b => /Kitchen|Main bedroom/.test(b)).map(b => `${facing} ${levels}: ${b}`)); }
  assert.ok(bad.length <= 2, bad.join('; '));
});
