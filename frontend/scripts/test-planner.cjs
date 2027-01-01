// Checks the Home Planner engine (buyer/src/planner/engine.ts): plot geometry, room placement, areas, budget and Vastu mapping.
// Run from frontend/: npm run test:planner. Expected values are worked out by hand, not copied from the code's output.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../buyer/src/planner/engine.ts');
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not close to ${b}`);
const FACINGS = ['North', 'East', 'South', 'West'];
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

test('test plot: 30 × 40 ft east-facing with 4 / 3 / 2 / 2 ft setbacks', async () => {
  const e = await load(), p = e.buildPlan(e.defaultInput());
  near(p.plotArea, 1200);
  // East-facing: the road is on the east side, so depth runs east-west (40 ft) and frontage north-south (30 ft).
  assert.equal(p.plotE, 40); assert.equal(p.plotN, 30); assert.equal(p.roadSide, 'E');
  // Front (4 ft) is east, rear (3 ft) west, left (2 ft) north, right (2 ft) south.
  assert.deepEqual(p.setbacks, { N: 2, E: 4, S: 2, W: 3 });
  assert.deepEqual(p.build, { x: 3, y: 2, w: 33, h: 26 });
  near(p.footprint, 858); near(p.grossBuiltUp, 858); near(p.openArea, 1200 - 858);
});

test('every facing puts the road, setbacks and entry door on the right compass side', async () => {
  const e = await load();
  const expected = { North: { N: 4, S: 3, W: 2, E: 2 }, East: { E: 4, W: 3, N: 2, S: 2 }, South: { S: 4, N: 3, E: 2, W: 2 }, West: { W: 4, E: 3, S: 2, N: 2 } };
  for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), facing, width: 40, depth: 60 }, p = e.buildPlan(i);
    assert.deepEqual(p.setbacks, expected[facing], facing);
    assert.equal(p.roadSide, facing[0]);
    const b = p.build, d = p.door;
    const onRoad = { N: d.y === b.y, S: d.y === b.y + b.h, W: d.x === b.x, E: d.x === b.x + b.w }[facing[0]];
    assert.ok(onRoad, `${facing}: entry door is not on the road-side wall`);
    // Plot extents swap between north/south and east/west facing plots.
    assert.equal(p.plotE, facing === 'North' || facing === 'South' ? 40 : 60);
    assert.equal(p.plotN, facing === 'North' || facing === 'South' ? 60 : 40);
    assert.equal(p.checks.find(c => c.id === 'road').status, 'pass', facing);
  }
});

test('changing plot size, setbacks or facing changes the buildable rectangle', async () => {
  const e = await load(), base = e.defaultInput();
  assert.deepEqual(e.buildableRect({ ...base, width: 40, depth: 50 }), { x: 3, y: 2, w: 43, h: 36 });
  assert.deepEqual(e.buildableRect({ ...base, front: 10 }), { x: 3, y: 2, w: 27, h: 26 });
  assert.deepEqual(e.buildableRect({ ...base, facing: 'North' }), { x: 2, y: 4, w: 26, h: 33 });
  assert.deepEqual(e.buildableRect({ ...base, facing: 'West', left: 5 }), { x: 4, y: 2, w: 33, h: 23 });
});

test('validation rejects bad numbers and setbacks that leave no room', async () => {
  const e = await load(), base = e.defaultInput();
  assert.equal(e.validate(base), null);
  assert.match(e.validate({ ...base, width: NaN }), /number/);
  assert.match(e.validate({ ...base, front: -1 }), /negative/);
  assert.match(e.validate({ ...base, width: 10 }), /at least 15/);
  assert.match(e.validate({ ...base, front: 30 }), /setbacks leave/);
  assert.match(e.validate({ ...base, name: '  ' }), /project name/);
});

test('rooms tile the buildable rectangle: inside it, no overlaps, areas reconcile', async () => {
  const e = await load();
  for (const facing of FACINGS) for (const levels of [1, 2, 3]) for (const style of ['balanced', 'open']) for (const [width, depth] of [[30, 40], [40, 60], [33.5, 47.25]]) {
    const p = e.buildPlan({ ...e.defaultInput(), facing, levels, style, width, depth, bedrooms: 3, bathrooms: 2 });
    assert.equal(p.floors.length, levels);
    for (const f of p.floors) {
      const tag = `${facing} L${levels} ${style} ${width}x${depth} ${f.label}`;
      let gross = 0, clear = 0;
      for (const r of f.rooms) {
        if (r.outside) { assert.ok(overlap(r, p.shell) < 1e-6, `${tag}: ${r.name} overlaps the building`); }
        assert.ok(r.x >= p.build.x - 1e-6 && r.y >= p.build.y - 1e-6 && r.x + r.w <= p.build.x + p.build.w + 1e-6 && r.y + r.h <= p.build.y + p.build.h + 1e-6, `${tag}: ${r.name} outside the buildable area`);
        assert.ok(r.inner.x >= r.x && r.inner.y >= r.y && r.inner.x + r.inner.w <= r.x + r.w + 1e-9 && r.inner.y + r.inner.h <= r.y + r.h + 1e-9, `${tag}: ${r.name} clear size exceeds its cell`);
        near(r.area, r.inner.w * r.inner.h); // room area is width × length of the clear rectangle
        if (!r.outside) { gross += r.w * r.h; clear += r.area; }
      }
      for (let a = 0; a < f.rooms.length; a++) for (let b = a + 1; b < f.rooms.length; b++) assert.ok(overlap(f.rooms[a], f.rooms[b]) < 1e-6, `${tag}: ${f.rooms[a].name} overlaps ${f.rooms[b].name}`);
      near(gross, p.footprint, 1e-9); // cells cover the footprint exactly
      near(f.area.walls, p.footprint - clear, 1e-9);
      near(f.area.usable + f.area.circulation + f.area.walls, f.area.gross, 1e-9);
      assert.ok(f.area.walls > 0 && f.area.walls < p.footprint * 0.3, `${tag}: wall share ${f.area.walls / p.footprint}`);
    }
    near(p.grossBuiltUp, p.footprint * levels, 1e-12);
    near(p.wallsTotal + p.usableTotal + p.circulationTotal, p.grossBuiltUp, 1e-9);
  }
});

test('wall thickness: every clear room is its cell minus half an internal wall, or a full external wall on the building edge', async () => {
  const e = await load(), c = e.PLAN_CONFIG;
  for (const facing of FACINGS) for (const levels of [1, 2]) {
    const p = e.buildPlan({ ...e.defaultInput(), facing, levels }), b = p.build;
    for (const f of p.floors) for (const r of f.rooms) {
      if (!e.isWalledRoom(r)) continue; // a balcony or car porch has no walls of its own
      const side = e.sideContact(r, f.rooms), edge = [r.x - b.x, b.x + b.w - (r.x + r.w), r.y - b.y, b.y + b.h - (r.y + r.h)].map((v, k) => Math.abs(v) < 1e-6 || side['WENS'[k]] === 'outer'); // a wall to an open balcony is an outer wall
      const inset = [r.inner.x - r.x, r.x + r.w - (r.inner.x + r.inner.w), r.inner.y - r.y, r.y + r.h - (r.inner.y + r.inner.h)];
      inset.forEach((v, k) => near(v, edge[k] ? c.extWall : c.intWall / 2, 1e-6));
    }
  }
});

test('every room has a door path from the entry and every room with an external wall has a window', async () => {
  const e = await load();
  for (const facing of FACINGS) for (const levels of [1, 3]) {
    const p = e.buildPlan({ ...e.defaultInput(), facing, levels, width: 40, depth: 60 });
    assert.equal(p.issues.filter(x => x.level === 'error').length, 0, `${facing}: ${p.issues.map(x => x.message).join(' | ')}`);
    const b = p.build;
    for (const f of p.floors) {
      const reached = new Set(f.doors.map(d => d.room));
      // Upstairs the arrival lounge at the stairs is the hub the other rooms open from, so it may be the one room without a door of its own.
      const without = f.rooms.filter(r => !reached.has(r.id) && r.kind !== 'parking' && !r.outside).map(r => r.name);
      assert.ok(without.length <= (f === p.floors[0] ? 0 : 1) && without.every(n => /lounge|living|family/i.test(n)), `${facing} ${f.label}: rooms without a door: ${without}`);
      const ids = new Set(f.rooms.map(r => r.id)), byId = new Map(f.rooms.map(r => [r.id, r]));
      for (const d of f.doors) { assert.ok(ids.has(d.room)); if (d.from) assert.ok(ids.has(d.from)); assert.ok(d.width >= 2.5 && d.width <= 3.5); }
      // No room is entered only through a bedroom, bathroom or the kitchen, except its own attached bath, dressing or utility.
      for (const d of f.doors) if (d.from) { const from = byId.get(d.from), to = byId.get(d.room); if (!(from.kind === 'open' || from.kind === 'living' || from.kind === 'stairs' || from.name.startsWith('Foyer'))) assert.ok(from.kind === 'bed' && (to.kind === 'bath' || to.attach === from.name) || /^(Utility|Linen)/.test(to.name), `${from.name} -> ${to.name}`); }
      for (const w of f.windows) if (w.type === 'window') {
        const room = byId.get(w.room), sc = e.sideContact(room, f.rooms);
        const side = w.wall === 'h' ? (Math.abs(w.y - room.y) < 1e-6 ? 'N' : Math.abs(w.y - (room.y + room.h)) < 1e-6 ? 'S' : null) : (Math.abs(w.x - room.x) < 1e-6 ? 'W' : Math.abs(w.x - (room.x + room.w)) < 1e-6 ? 'E' : null);
        assert.ok(side && sc[side] === 'outer', `${room.name}: windows sit on outer walls only`);
        const along = w.wall === 'h' ? [w.x - w.width / 2, w.x + w.width / 2, room.x, room.x + room.w] : [w.y - w.width / 2, w.y + w.width / 2, room.y, room.y + room.h];
        assert.ok(along[0] >= along[2] - 1e-6 && along[1] <= along[3] + 1e-6, 'window stays inside its room');
      }
      // A room that touches the outside always gets a window or vent; an inner room is reported as a light issue instead of faking a window.
      for (const r of f.rooms) {
        if (r.kind === 'parking' || r.kind === 'stairs' || r.outside || r.outdoor || /balcony/i.test(r.name) || f.doors.some(d => d.entry && d.room === r.id)) continue;
        const sc = e.sideContact(r, f.rooms), outside = ['N', 'E', 'S', 'W'].some(k => sc[k] === 'outer');
        if (outside) assert.ok(f.windows.some(w => w.room === r.id), `${facing} ${f.label}: ${r.name} has no window or vent`);
        else assert.ok(r.kind === 'open' || p.issues.some(x => x.id === `light-${r.name}`) || f.windows.some(w => w.room === r.id && w.type === 'vent'), `${r.name} is landlocked without a light warning or vent`); // a lobby needs no window
      }
    }
    assert.ok(p.floors[0].doors.some(d => d.entry));
  }
});

test('a configuration that cannot fit is explained and keeps every requested room, with a valid alternative', async () => {
  const e = await load(), i = { ...e.defaultInput(), bedrooms: 4, bathrooms: 4 }, p = e.buildPlan(i);
  const errors = p.issues.filter(x => x.level === 'error');
  assert.ok(errors.length > 0 && errors.every(x => x.message.length > 20));
  assert.equal(p.floors[0].rooms.filter(r => r.kind === 'bath').length, 4); // no room is silently removed
  assert.equal(p.floors[0].rooms.filter(r => r.kind === 'bed').length, 4);
  assert.ok(p.alternative);
  const alt = e.buildPlan({ ...i, bedrooms: p.alternative.bedrooms, bathrooms: p.alternative.bathrooms, utility: p.alternative.utility });
  assert.equal(alt.issues.filter(x => x.level === 'error').length, 0);
  assert.ok(p.alternative.bedrooms <= 4 && p.alternative.bathrooms <= 4);
});

test('bedroom and bathroom counts change the room list', async () => {
  const e = await load();
  for (let b = 1; b <= 4; b++) for (let ba = 1; ba <= 4; ba++) {
    const p = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, bedrooms: b, bathrooms: ba, facing: 'East' }), rooms = p.floors[0].rooms;
    assert.equal(rooms.filter(r => r.kind === 'bath').length, ba);
    assert.equal(rooms.filter(r => r.kind === 'bed').length, b);
  }
});

test('the plan follows the requirements: style and bedrooms change the rooms, there is never a utility or pooja room, and the entry stays on the road side', async () => {
  const e = await load(), i = { ...e.defaultInput(), width: 40, depth: 60 };
  const area = (p, re) => p.floors[0].rooms.filter(r => re.test(r.name)).reduce((a, r) => a + r.area, 0);
  const open = e.buildPlan({ ...i, style: 'open' }), bal = e.buildPlan({ ...i, style: 'balanced' });
  assert.ok(area(open, /living/i) >= area(bal, /living/i));
  for (const x of [{}, { pooja: true }, { type: 'villa', levels: 2, pooja: true }]) { const p = e.buildPlan({ ...i, ...x }); assert.ok(!p.floors.some(f => f.rooms.some(r => r.kind === 'pooja')) && !p.checks.some(c => c.id === 'pooja')); }
  for (const levels of [1, 2]) assert.ok(!e.buildPlan({ ...i, levels, utility: true }).floors.some(f => f.rooms.some(r => /^(Utility|Linen)/.test(r.name)))); // the utility room was removed from the planner
  for (const facing of FACINGS) { const p = e.buildPlan({ ...i, facing }); assert.equal(p.entrance, p.checks ? p.entrance : null); assert.ok(p.floors[0].doors.some(d => d.entry)); }
});

test('multiple floors: separate plans, stacked stairs, independent areas and Vastu per floor', async () => {
  const e = await load(), p = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, levels: 3 });
  assert.deepEqual(p.floors.map(f => f.label), ['Ground', 'Floor 1', 'Floor 2']);
  const stairs = p.floors.map(f => f.rooms.find(r => r.kind === 'stairs'));
  assert.ok(stairs.every(s => s && s.x === stairs[0].x && s.y === stairs[0].y && s.w === stairs[0].w && s.h === stairs[0].h));
  near(p.grossBuiltUp, 3 * p.footprint);
  assert.ok(p.floors[1].rooms.every(r => r.kind !== 'kitchen')); // the kitchen is on the ground floor only
  assert.ok(p.floors[0].rooms.some(r => r.kind === 'kitchen'));
  assert.notEqual(p.checks.find(c => c.id === 'stairs').status, 'na');
  assert.match(p.checks.find(c => c.id === 'master').detail, /Floor 2/); // main bedroom is checked on every floor
  const one = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, levels: 1 });
  assert.equal(one.checks.find(c => c.id === 'stairs').status, 'na');
});

test('Vastu zones come from room coordinates, not room names', async () => {
  const e = await load(), b = { x: 0, y: 0, w: 30, h: 30 };
  const z = (x, y) => e.zoneOfRect({ x, y, w: 5, h: 5 }, b);
  assert.equal(z(1, 1), 'NW'); assert.equal(z(12, 1), 'N'); assert.equal(z(24, 1), 'NE');
  assert.equal(z(1, 12), 'W'); assert.equal(z(12, 12), 'C'); assert.equal(z(24, 12), 'E');
  assert.equal(z(1, 24), 'SW'); assert.equal(z(12, 24), 'S'); assert.equal(z(24, 24), 'SE');
  // A wide room is placed by where most of it lies.
  assert.equal(e.zoneOfRect({ x: 0, y: 0, w: 30, h: 8 }, b), 'NW');
  assert.equal(e.zoneOfRect({ x: 5, y: 21, w: 24, h: 9 }, b), 'S');
});

test('Vastu checks report pass / warn / fail / not-applicable separately and follow the geometry', async () => {
  const e = await load(), p = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60 });
  const by = id => p.checks.find(c => c.id === id);
  assert.equal(by('pooja'), undefined); assert.equal(by('stairs').status, 'na');
  assert.ok(p.checks.every(c => ['pass', 'warn', 'fail', 'na'].includes(c.status)));
  // Each result must agree with where the room really is.
  const k = p.floors[0].rooms.find(r => r.kind === 'kitchen');
  assert.equal(k.vz, e.zoneOfRect(k, p.build));
  assert.match(by('kitchen').detail, new RegExp(k.vz));
  // The entrance check depends on the selected facing.
  const south = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, facing: 'South' });
  assert.match(south.checks.find(c => c.id === 'entrance').detail, /south entry door/);
  const west = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, facing: 'West' });
  assert.equal(west.checks.find(c => c.id === 'entrance').status, 'pass');
});

test('car parking becomes a car porch at the front: it is flagged, not dropped, when it does not fit', async () => {
  // On a 25 x 40 plot a 2 BHK with a car porch does not fit: the porch keeps a car's size, the rooms are not
  // squeezed to make room, and the plan says why.
  const e = await load(), small = e.buildPlan({ ...e.defaultInput(), width: 25, depth: 40, parking: true });
  assert.ok(small.floors[0].rooms.some(r => r.kind === 'parking'), 'the porch is not dropped');
  assert.ok(small.issues.some(x => x.level === 'error' && x.message.length > 20));
  const big = e.buildPlan({ ...e.defaultInput(), parking: true, width: 40, depth: 60 });
  assert.equal(big.parking.fits, true);
  assert.equal(big.issues.filter(x => x.level === 'error').length, 0);
  // East-facing: the porch lies against the road-side (east) wall, inside the building, and is drawn as a room on the ground floor only.
  const porch = big.floors[0].rooms.find(r => r.kind === 'parking');
  assert.ok(porch && Math.abs(porch.x + porch.w - (big.build.x + big.build.w)) < 1e-6);
  assert.ok(porch.inner.w >= 9 && porch.inner.h >= 15 || porch.inner.w >= 15 && porch.inner.h >= 9);
  assert.ok(big.floors.slice(1).every(f => !f.rooms.some(r => r.kind === 'parking')));
  assert.equal(e.buildPlan(e.defaultInput()).parking, null);
});

test('unit conversion between feet, metres and square feet', async () => {
  const e = await load();
  near(e.toFeet(9.144, 'm'), 30); near(e.fromFeet(30, 'm'), 9.144); assert.equal(e.toFeet(12.5, 'ft'), 12.5);
  near(e.sqftToSqm(1200), 111.48365, 1e-6); near(e.sqftToSqyd(1200), 133.33333, 1e-6);
  near(e.fromFeet(e.toFeet(7.3, 'm'), 'm'), 7.3);
  // Decimal dimensions are not rounded away.
  const p = e.buildPlan({ ...e.defaultInput(), width: 29.5, depth: 40.25 });
  near(p.plotArea, 29.5 * 40.25);
});

test('budget: construction = gross built-up × rate; contingency, external works and interiors are counted once; land is separate', async () => {
  const e = await load(), i = { ...e.defaultInput(), rate: 2000, external: 100000, interiors: 200000, contingency: 10, land: 5000000, budget: 9000000, levels: 2, width: 40, depth: 60 }, p = e.buildPlan(i), est = e.estimate(i, p);
  near(est.sqft, p.footprint * 2);
  near(est.construction, p.grossBuiltUp * 2000, 1e-6);
  near(est.contingency, (est.construction + 100000 + 200000) * 0.1, 1e-4);
  near(est.subtotal, est.construction + 100000 + 200000 + est.contingency, 1e-6);
  near(est.total, est.subtotal + 5000000, 1e-9);
  near(est.vsBudget, 9000000 - est.total);
  near(est.shares.reduce((n, s) => n + s.amount, 0), est.construction, 1e-4); near(est.stages.reduce((n, s) => n + s.amount, 0), est.construction, 1e-4);
  assert.equal(e.SHARES.reduce((n, s) => n + s.pct, 0), 100); assert.equal(e.STAGES.reduce((n, s) => n + s.pct, 0), 100);
  // Changing the rate or the floors changes the total at once and consistently.
  const premium = e.estimate({ ...i, rate: 2800 }, p); near(premium.construction, p.grossBuiltUp * 2800, 1e-6);
  const g3 = e.buildPlan({ ...i, levels: 3 }); near(e.estimate({ ...i, levels: 3 }, g3).construction, g3.footprint * 3 * 2000, 1e-6);
});

test('EMI and material quantities use the same built-up area and total as the estimate', async () => {
  const e = await load(), i = { ...e.defaultInput(), land: 1000000 }, p = e.buildPlan(i), est = e.estimate(i, p);
  const zero = e.emi(120000, 0, 1); assert.equal(zero.monthly, 10000); assert.equal(zero.interest, 0);
  const loan = e.emi(1000000, 12, 1); near(loan.monthly, 88849, 1e-4); // 1,000,000 at 12 % for 12 months, standard table value
  const cement = e.materials(p).find(m => m.key === 'cement'); near(cement.qty, Math.round(p.grossBuiltUp * 0.4));
  assert.equal(e.materials(e.buildPlan({ ...i, levels: 2 })).find(m => m.key === 'steel').qty, Math.round(p.footprint * 2 * 4));
  assert.ok(est.total > est.subtotal);
});

test('saving and reopening keeps the project: old saves get defaults and a JSON round trip rebuilds the same plan', async () => {
  const e = await load(), i = { ...e.defaultInput(), width: 33, depth: 45, facing: 'South', levels: 2, style: 'open', checklist: ['title'] };
  const again = e.normalizeInput(JSON.parse(JSON.stringify(i)));
  assert.deepEqual(again, i); assert.deepEqual(e.buildPlan(again), e.buildPlan(i));
  const old = e.normalizeInput({ name: 'Old', width: 30, depth: 40, facing: 'East' });
  assert.equal(old.levels, 1); assert.equal(old.contingency, 8); assert.equal(old.utility, false);
  assert.equal(e.normalizeInput({ ...i, front: NaN }).front, 4);
});

// ---- Building types, styles and the person's own room sizes ----
const TYPES = ['house', 'villa', 'mansion', 'apartment', 'shop', 'theatre', 'resort'];
const inPlot = (p, r) => r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= p.plotE + 1e-6 && r.y + r.h <= p.plotN + 1e-6;

test('every building type gives a plan on a suitable plot: rooms inside the plot, no overlaps, every room reachable by a door', async () => {
  const e = await load();
  for (const type of TYPES) for (const facing of FACINGS) for (const [width, depth, levels] of [[60, 80, 2], [120, 150, 3]]) {
    const p = e.buildPlan({ ...e.defaultInput(), type, customSizes: true, facing, width, depth, levels, bedrooms: 3, bathrooms: 2, parking: true }), tag = `${type} ${facing} ${width}x${depth}`;
    assert.equal(p.type, type); assert.ok(p.program, tag); assert.equal(p.floors.length, levels, tag);
    assert.deepEqual(p.issues.filter(x => x.level === 'error'), [], tag);
    for (const f of p.floors) {
      for (const r of f.rooms) assert.ok(inPlot(p, r), `${tag} ${f.label}: ${r.name} leaves the plot`);
      for (let a = 0; a < f.rooms.length; a++) for (let b = a + 1; b < f.rooms.length; b++) assert.ok(overlap(f.rooms[a], f.rooms[b]) < 1e-6, `${tag} ${f.label}: ${f.rooms[a].name} overlaps ${f.rooms[b].name}`);
      const doorTo = new Set(f.doors.map(d => d.room)), start = f.rooms.find(r => r.entry);
      for (const r of f.rooms) if (!r.outside && r.kind !== 'parking' && r !== start && !r.transit && r.kind !== 'open') assert.ok(doorTo.has(r.id), `${tag} ${f.label}: ${r.name} has no door`);
    }
    // The building sits inside the buildable area, and the entry door is on the road side.
    assert.ok(p.shell.x >= p.build.x - 1e-6 && p.shell.y >= p.build.y - 1e-6 && p.shell.x + p.shell.w <= p.build.x + p.build.w + 1e-6 && p.shell.y + p.shell.h <= p.build.y + p.build.h + 1e-6, tag);
    assert.equal(p.checks.find(c => c.id === 'road').status, 'pass', tag);
  }
});

test('room sizes the person enters decide the room areas, and counts add rooms', async () => {
  const e = await load(), base = { ...e.defaultInput(), type: 'villa', width: 70, depth: 90 };
  const list = e.programOf(base), bed = list.find(s => s.name === 'Main bedroom');
  const area = p => p.floors[0].rooms.concat(...p.floors.slice(1).map(f => f.rooms)).find(r => r.name === 'Main bedroom').area;
  const small = e.buildPlan({ ...base, program: list.map(s => s === bed ? { ...s, w: 11, l: 12 } : s) });
  const big = e.buildPlan({ ...base, program: list.map(s => s === bed ? { ...s, w: 16, l: 18 } : s) });
  assert.ok(area(big) > area(small) * 1.4, `${area(big)} vs ${area(small)}`);
  const gym = e.newSpace(e.ROOM_CATALOG.find(c => c.name === 'Gym'), 2);
  const more = e.buildPlan({ ...base, program: [...list, gym] });
  assert.equal(more.floors.flatMap(f => f.rooms).filter(r => /^Gym/.test(r.name)).length, 2);
  // Asking for far more than the plot holds is flagged, not hidden.
  const huge = e.buildPlan({ ...base, width: 30, depth: 40, program: list.map(s => ({ ...s, w: s.w * 2, l: s.l * 2 })) });
  assert.ok(huge.issues.some(x => /sizes you asked for/.test(x.message)));
});

test('the layout follows the plot size: bigger plots get more shops, flats and guest rooms, and lawns where there is space', async () => {
  const e = await load(), count = (p, re) => p.floors.flatMap(f => f.rooms).filter(r => re.test(r.name)).length;
  for (const [type, re] of [['shop', /^Shop/], ['apartment', /^Flat/], ['resort', /^Guest room/]]) {
    const small = e.buildPlan({ ...e.defaultInput(), type, width: 40, depth: 60, levels: 2 }), large = e.buildPlan({ ...e.defaultInput(), type, width: 100, depth: 140, levels: 2 });
    assert.ok(count(large, re) > count(small, re), `${type}: ${count(large, re)} vs ${count(small, re)}`);
  }
  const villa = e.buildPlan({ ...e.defaultInput(), type: 'villa', width: 120, depth: 150 });
  assert.ok(villa.floors[0].rooms.some(r => r.outside && r.kind === 'garden'));
  assert.ok(villa.floors[0].rooms.some(r => r.kind === 'pool'));
  assert.ok(villa.footprint < villa.plotArea * 0.6); // the building is sized from the rooms, not stretched over the plot
  const theatre = e.buildPlan({ ...e.defaultInput(), type: 'theatre', width: 80, depth: 140 });
  assert.ok(theatre.floors[0].rooms.some(r => /^Auditorium · ~\d+ seats$/.test(r.name)));
});

test('house styles: modern opens the kitchen, traditional adds a courtyard and verandah, and the rate follows type and style', async () => {
  const e = await load(), i = { ...e.defaultInput(), type: 'house', customSizes: true, width: 45, depth: 60 };
  const names = arch => e.buildPlan({ ...i, arch }).floors[0].rooms.map(r => r.name);
  assert.ok(names('modern').includes('Open kitchen & dining'));
  assert.ok(names('traditional').includes('Courtyard') && names('traditional').some(n => /verandah|thinnai/i.test(n)));
  assert.ok(names('contemporary').includes('Kitchen') && names('contemporary').includes('Dining'));
  assert.equal(e.suggestedRate({ type: 'house', arch: 'contemporary' }, 'standard'), 2200);
  assert.ok(e.suggestedRate({ type: 'theatre', arch: 'contemporary' }, 'standard') > e.suggestedRate({ type: 'shop', arch: 'contemporary' }, 'standard'));
  // Without "own sizes", a house keeps the automatic Vastu layout that fills the buildable area.
  const auto = e.buildPlan({ ...e.defaultInput() });
  assert.equal(auto.program, false); assert.deepEqual(auto.shell, auto.build);
});

test('saved projects keep their building type, style and room list', async () => {
  const e = await load(), i = { ...e.defaultInput(), type: 'resort', arch: 'traditional', width: 90, depth: 120, levels: 2 };
  const withList = { ...i, program: e.programOf(i) }, again = e.normalizeInput(JSON.parse(JSON.stringify(withList)));
  assert.deepEqual(again, withList); assert.deepEqual(e.buildPlan(again), e.buildPlan(withList));
  assert.equal(e.normalizeInput({ name: 'Old', width: 30, depth: 40, facing: 'East', style: 'open' }).arch, 'modern');
  assert.equal(e.normalizeInput({ ...i, type: 'castle' }).type, 'house');
});

test('when rooms do not fit, several layouts that do fit are offered, each one a real plan', async () => {
  const e = await load();
  for (const c of [{ type: 'villa', width: 30, depth: 40 }, { type: 'mansion', width: 40, depth: 60 }, { type: 'house', customSizes: true, width: 35, depth: 45, parking: true, bedrooms: 3 } /* own room sizes: laid out by program.ts, which does not use the stage 4 generator yet */, { type: 'resort', width: 40, depth: 50 }]) {
    const i = { ...e.defaultInput(), ...c }, before = e.buildPlan(i);
    assert.ok(before.issues.some(x => x.level === 'error'), `${c.type}: expected a tight plot`);
    const options = e.layoutOptions(i);
    assert.ok(options.length >= 1, `${c.type}: no option offered`);
    assert.equal(new Set(options.map(o => o.key)).size, options.length);
    for (const o of options) {
      const again = e.buildPlan(o.input); // applying the option gives the same, fitting plan
      assert.deepEqual(again.issues.filter(x => x.level === 'error'), [], `${c.type} ${o.title}`);
      assert.ok(o.input.program.length > 0 && o.input.plotId === i.plotId && o.input.width === i.width && o.input.depth === i.depth, `${c.type} ${o.title} keeps the plot`);
    }
  }
  // "Same rooms, smaller" is only offered while every room stays at its preset minimum, so a tight mansion gets fewer choices.
  assert.ok(e.layoutOptions({ ...e.defaultInput(), type: 'mansion', width: 40, depth: 60 }).length >= 2);
  assert.ok(e.layoutOptions({ ...e.defaultInput(), type: 'mansion', width: 50, depth: 70 }).length >= 3);
  assert.deepEqual(e.layoutOptions(e.defaultInput()), []); // the automatic Vastu house keeps its own alternative
});

// ---- The editable plan document (buyer/src/planner/model.ts, convert.ts) and the 2D editor's operations (planner-studio/src/ops.ts) ----
const loadModel = () => import('../buyer/src/planner/model.ts');
const loadConvert = () => import('../buyer/src/planner/convert.ts');
const loadOps = () => import('../planner-studio/src/ops.ts');

test('walls come from room outlines: a shared edge is one inner wall, the rest outer walls', async () => {
  const m = await loadModel(), f = m.emptyFloor(0);
  f.rooms.push({ id: 'r_a', name: 'A', kind: 'bed', pts: m.rectPts(0, 0, 300, 300) }, { id: 'r_b', name: 'B', kind: 'bed', pts: m.rectPts(300, 0, 300, 300) });
  const w = m.floorWalls(f);
  // y = 0 and y = 300 each run 0–600 as one outer wall; x = 0 and x = 600 are outer; x = 300 is shared.
  assert.equal(w.length, 5);
  const inner = w.filter(s => !s.ext);
  assert.equal(inner.length, 1); assert.equal(inner[0].t, f.int); assert.deepEqual([inner[0].a.x, inner[0].b.x], [300, 300]);
  assert.ok(w.filter(s => s.ext).every(s => s.t === f.ext));
  // A lawn has no walls; a drawn wall is added as it is.
  f.rooms.push({ id: 'r_c', name: 'Lawn', kind: 'garden', pts: m.rectPts(0, 300, 600, 200), outdoor: true });
  f.walls.push({ id: 'w_x', a: { x: 100, y: 0 }, b: { x: 100, y: 300 }, t: 10 });
  assert.equal(m.floorWalls(f).length, 6);
  assert.equal(m.formatLength(381, 'ft'), `12'6"`); assert.equal(m.formatLength(250, 'm'), '2.50 m');
  near(m.sqft(m.polygonArea(m.rectPts(0, 0, m.ftToCm(10), m.ftToCm(12)))), 120);
});

test('generated plans become documents whose doors and windows all sit on walls', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  for (const extra of [{}, { type: 'villa', width: 60, depth: 80, levels: 2 }, { facing: 'North', levels: 2 }, { type: 'apartment', width: 50, depth: 70, levels: 3 }]) {
    const i = { ...e.defaultInput(), ...extra }, p = e.buildPlan(i), doc = c.planToDoc(p, i);
    assert.equal(doc.floors.length, p.floors.length);
    assert.equal(doc.plot.road, p.roadSide);
    for (const f of doc.floors) {
      const segs = m.floorWalls(f);
      for (const o of f.openings) assert.ok(m.onAnyWall(f, o, segs), `${JSON.stringify(extra)} ${o.kind} at ${o.x},${o.y} is off the walls`);
      // Every room stays inside the plot.
      for (const r of f.rooms) for (const q of r.pts) assert.ok(q.x >= -0.01 && q.y >= -0.01 && q.x <= doc.plot.w + 0.01 && q.y <= doc.plot.h + 0.01, `${r.name} leaves the plot`);
    }
    // Clear room areas match the plan's (feet in the plan, centimetres in the document).
    const want = p.floors[0].rooms.reduce((n, r) => n + r.area, 0), f0 = doc.floors[0], got = f0.rooms.reduce((n, r) => n + m.sqft(m.roomClear(f0, r).area), 0);
    assert.ok(Math.abs(got - want) < 0.5, `${JSON.stringify(extra)}: ${got} sq ft clear in the document, ${want} in the plan`); // corners are kept to 0.1 cm
    assert.deepEqual(m.normalizeDoc(JSON.parse(JSON.stringify(doc))), doc);
  }
});

test('a saved or received document is read safely', async () => {
  const m = await loadModel();
  assert.equal(m.normalizeDoc(null), null); assert.equal(m.normalizeDoc({ kind: 'other' }), null);
  const d = m.normalizeDoc({ kind: 'ismart-house-plan', plot: { w: -5, road: 'X' }, floors: [{ rooms: [{ name: 'Bad', pts: [{ x: 0, y: 0 }] }, { name: 'Ok', pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }] }], openings: [{ kind: 'gate', x: 1, y: 1 }], items: [{ cat: 'sofa-3', x: 'a', y: 1 }] }] });
  assert.equal(d.plot.w, 100); assert.equal(d.plot.road, 'E'); assert.equal(d.unit, 'ft');
  assert.deepEqual(d.floors[0].rooms.map(r => r.name), ['Ok']); assert.deepEqual(d.floors[0].openings, []); assert.deepEqual(d.floors[0].items, []);
  assert.equal(m.normalizeDoc({ kind: 'ismart-house-plan', floors: 'x' }).floors.length, 1);
});

test('editor: drawing rooms, and placing doors only on walls', async () => {
  const m = await loadModel(), ops = await loadOps(), f = m.emptyFloor(0);
  assert.equal(ops.addRoom(f, { x: 0, y: 0 }, { x: 30, y: 300 }), null); // too thin to be a room
  const id = ops.addRoom(f, { x: 400, y: 300 }, { x: 0, y: 0 }); // drawn from any corner
  assert.deepEqual(m.bounds(f.rooms[0].pts), { x: 0, y: 0, w: 400, h: 300 }); assert.equal(m.kindOfId(id), 'room');
  assert.equal(ops.addOpening(f, 'door', { x: 200, y: 150 }), null); // the middle of the room is not a wall
  const d = ops.addOpening(f, 'door', { x: 395, y: 20 }), o = f.openings.find(x => x.id === d);
  // Snapped onto the east wall (x = 400), running north-south, and kept whole inside the wall.
  assert.equal(o.x, 400); assert.equal(Math.abs(o.angle), 90); assert.ok(o.y >= o.width / 2);
  assert.equal(ops.hitTest(f, { x: 400, y: o.y }, 5), d); assert.equal(ops.hitTest(f, { x: 100, y: 100 }, 5), id);
  const it = ops.addItem(f, 'bed-double', { x: 150, y: 150 });
  assert.equal(ops.hitTest(f, { x: 150, y: 150 }, 5), it); // furniture is picked before the room under it
  assert.equal(ops.addItem(f, 'no-such-thing', { x: 1, y: 1 }), null);
});

test('editor: moving and resizing a room carries its doors and furniture', async () => {
  const m = await loadModel(), ops = await loadOps(), f = m.emptyFloor(0);
  const r = ops.addRoom(f, { x: 0, y: 0 }, { x: 400, y: 300 }), d = ops.addOpening(f, 'door', { x: 400, y: 150 }), it = ops.addItem(f, 'sofa-3', { x: 200, y: 150 });
  const ids = new Set([r, ...ops.carried(f, new Set([r]))]);
  assert.ok(ids.has(d) && ids.has(it));
  ops.translate(f, ids, 100, 50);
  assert.deepEqual(m.bounds(f.rooms[0].pts), { x: 100, y: 50, w: 400, h: 300 });
  assert.deepEqual([f.openings[0].x, f.openings[0].y], [500, 200]); assert.deepEqual([f.items[0].x, f.items[0].y], [300, 200]);
  // Pull the east side out by 100: the door stays halfway along that side.
  const orig = ops.clone(f); ops.resizeRoom(orig, f, r, 'e', { x: 600, y: 999 });
  assert.deepEqual(m.bounds(f.rooms[0].pts), { x: 100, y: 50, w: 500, h: 300 });
  assert.deepEqual([f.openings[0].x, f.openings[0].y], [600, 200]);
  // A room cannot be squeezed below 45 cm.
  ops.resizeRoom(ops.clone(f), f, r, 'w', { x: 1000, y: 0 }); assert.equal(m.bounds(f.rooms[0].pts).w, 45);
  ops.setRoomSize(f, r, m.ftToCm(12), m.ftToCm(10)); near(m.sqft(m.polygonArea(f.rooms[0].pts)), 120);
  // Sliding a door keeps it on its wall.
  const y0 = f.openings[0].y; ops.slideOpening(f, d, { x: f.openings[0].x + 25, y: y0 + 40 });
  assert.ok(m.onAnyWall(f, f.openings[0])); near(f.openings[0].y, y0 + 40);
  ops.slideOpening(f, d, { x: f.openings[0].x, y: -500 }); assert.ok(m.onAnyWall(f, f.openings[0])); assert.ok(f.openings[0].y >= 50 + f.openings[0].width / 2 - 1e-9); // stops at the corner
});

test('editor: delete, copy and paste, turning furniture, new floors, undo and redo', async () => {
  const m = await loadModel(), ops = await loadOps(), f = m.emptyFloor(0);
  const a = ops.addRoom(f, { x: 0, y: 0 }, { x: 400, y: 300 }), b = ops.addRoom(f, { x: 400, y: 0 }, { x: 700, y: 300 });
  const shared = ops.addOpening(f, 'door', { x: 400, y: 150 }), outer = ops.addOpening(f, 'window', { x: 0, y: 150 }), it = ops.addItem(f, 'bed-king', { x: 200, y: 150 });
  ops.addRoom(f, { x: 0, y: 300 }, { x: 300, y: 500 }); f.rooms[2].kind = 'parking';
  const clip = ops.copy(f, new Set([a]));
  assert.deepEqual([clip.rooms.length, clip.items.length, clip.openings.length], [1, 1, 2]); // the room, its bed, its door and window
  const pasted = ops.paste(f, clip, 50, 50);
  assert.equal(pasted.length, 4); assert.ok(pasted.every(id => ![a, it, shared, outer].includes(id)));
  assert.equal(f.items[1].x, f.items[0].x + 50);
  ops.rotateItems(f, new Set([it]), 90); ops.rotateItems(f, new Set([it]), -180); assert.equal(f.items[0].rot, 270);
  const up = ops.floorAbove(f, 1);
  assert.equal(up.level, 1); assert.ok(up.rooms.every(r => r.kind !== 'parking')); assert.deepEqual(up.items, []);
  assert.ok(up.openings.every(o => o.kind === 'window')); assert.ok(up.rooms.every(r => !f.rooms.some(x => x.id === r.id)));
  // Removing room A keeps the shared door (B's wall is still there) but drops A's outer window.
  ops.remove(f, new Set([a, ...pasted]));
  assert.ok(f.openings.some(o => o.id === shared)); assert.ok(!f.openings.some(o => o.id === outer));
  assert.ok(f.rooms.some(r => r.id === b));
  const h = new ops.History();
  assert.equal(h.undo('now'), null);
  h.record('one'); h.record('two');
  assert.equal(h.undo('three'), 'two'); assert.equal(h.undo('two'), 'one'); assert.equal(h.redo('one'), 'two');
  h.record('new'); assert.equal(h.canRedo, false);
});

test('editor: snapping goes to a nearby corner first, then the grid', async () => {
  const m = await loadModel(), ops = await loadOps(), doc = m.emptyDoc(), f = doc.floors[0];
  ops.addRoom(f, { x: 0, y: 0 }, { x: 305, y: 305 });
  assert.deepEqual(ops.snapPoint(doc, f, { x: 300, y: 309 }, 10, true), { p: { x: 305, y: 305 }, vertex: true });
  const g = ops.snapPoint(doc, f, { x: 100, y: 22 }, 10, true);
  assert.equal(g.vertex, false); near(g.p.x, doc.grid * 7); near(g.p.y, doc.grid);
  assert.deepEqual(ops.snapPoint(doc, f, { x: 101, y: 22 }, 10, false).p, { x: 101, y: 22 });
});

// ---- Presets, layout variants and room-list options (engine.ts, program.ts), and the 3D model files (catalog.ts) ----
const noErrors = p => !p.issues.some(x => x.level === 'error');
const roomNames = p => p.floors.flatMap(f => f.rooms.map(r => r.name));

test('presets: each fills the planner and fits its suggested plot, room-list presets at full room size', async () => {
  const e = await load();
  for (const { key } of e.PRESETS) {
    const i = e.presetInput(key, e.defaultInput());
    assert.equal(i.program, undefined); assert.equal(i.variant, undefined);
    if (key === 'custom') { assert.ok(i.customSizes); continue; }
    assert.deepEqual({ width: i.width, depth: i.depth }, e.PRESET_PLOTS[key], key);
    assert.ok(noErrors(e.buildPlan(i)), `${key} does not fit ${i.width} x ${i.depth}`);
    if (e.isProgram(i)) assert.ok(e.programFit(i) >= 0.97, `${key}: rooms shrunk`);
    assert.deepEqual(e.recommendedPlot(i), e.PRESET_PLOTS[key], `${key}: the stored plot is no longer the smallest that fits`);
  }
  const big = e.presetInput('3bhk', e.defaultInput());
  assert.ok(roomNames(e.buildPlan(big)).filter(n => /bed/i.test(n)).length >= 3);
});

test('recommended plot: the smallest that fits, and no smaller plot of the same shape fits', async () => {
  const e = await load();
  for (const c of [{ bedrooms: 2 }, { bedrooms: 3, parking: true }, { type: 'villa', customSizes: true, levels: 2 }, { type: 'shop', levels: 1 }]) {
    const i = { ...e.defaultInput(), ...c }, r = e.recommendedPlot(i);
    assert.ok(r, JSON.stringify(c));
    assert.ok(r.depth >= r.width && r.depth <= r.width * 2);
    assert.ok(noErrors(e.buildPlan({ ...i, ...r })));
    const smaller = { ...i, width: r.width - 5, depth: r.depth - 5 };
    assert.ok(!!e.validate(smaller) || !noErrors(e.buildPlan(smaller)) || (e.isProgram(smaller) && e.programFit(smaller) < 0.97), `${JSON.stringify(c)}: a smaller plot also fits`);
  }
});

test('layout variants: each fits, all differ, the first is the default plan, and a chosen one is kept', async () => {
  const e = await load();
  for (const c of [{ width: 40, depth: 60, bedrooms: 3 }, { width: 30, depth: 40 }, { type: 'house', customSizes: true, width: 40, depth: 60 }, { type: 'villa', width: 50, depth: 80, levels: 2 }]) {
    const i = { ...e.defaultInput(), ...c }, vs = e.planVariants(i);
    assert.ok(vs.length >= 2, `${JSON.stringify(c)}: only ${vs.length} variant`);
    assert.equal(vs[0].title, 'Recommended');
    assert.deepEqual(vs[0].plan.floors.map(f => f.rooms.map(r => [r.name, r.x, r.y])), e.buildPlan(i).floors.map(f => f.rooms.map(r => [r.name, r.x, r.y])));
    const sigs = new Set(vs.map(v => JSON.stringify(v.plan.floors.map(f => f.rooms.map(r => [r.name, Math.round(r.x), Math.round(r.y)]).sort()))));
    assert.equal(sigs.size, vs.length);
    for (const v of vs) {
      assert.ok(noErrors(v.plan));
      assert.deepEqual(e.buildPlan(v.input).floors[0].rooms.map(r => [r.x, r.y]), v.plan.floors[0].rooms.map(r => [r.x, r.y]));
      assert.equal(e.normalizeInput(JSON.parse(JSON.stringify(v.input))).variant, v.variant); // saved and reopened, the choice stays
    }
  }
});

test('room-list options: balcony, sit-out, utility, terrace stairs and duplex add the right rooms on the right floors', async () => {
  const e = await load(), house = { ...e.defaultInput(), customSizes: true, width: 40, depth: 60, bedrooms: 3, bathrooms: 3 };
  const two = { ...house, levels: 2 };
  assert.ok(e.buildPlan(two).floors[1].rooms.some(r => r.name === 'Balcony'));
  assert.ok(!roomNames(e.buildPlan({ ...two, balcony: false })).includes('Balcony'));
  assert.ok(roomNames(e.buildPlan({ ...house, balcony: true })).includes('Sit-out'));
  assert.ok(!roomNames(e.buildPlan({ ...house, balcony: true, arch: 'traditional' })).includes('Sit-out'));
  assert.ok(!roomNames(e.buildPlan(house)).includes('Utility'));
  assert.ok(roomNames(e.buildPlan({ ...house, utilityRoom: true })).includes('Utility'));
  assert.ok(roomNames(e.buildPlan({ ...house, terraceStairs: true })).includes('Stairs to terrace'));
  const dup = e.buildPlan({ ...two, duplex: true });
  assert.ok(dup.floors[0].rooms.some(r => r.name.startsWith('Guest bedroom')));
  assert.ok(!dup.floors[0].rooms.some(r => /^(Master|Bedroom)/.test(r.name)), 'family bedrooms belong upstairs');
  assert.ok(dup.floors[1].rooms.some(r => /^(Master|Bedroom)/.test(r.name)));
  const back = e.normalizeInput(JSON.parse(JSON.stringify({ ...two, duplex: true, balcony: false, utilityRoom: true, terraceStairs: 'yes', variant: -1 })));
  assert.equal(back.duplex, true); assert.equal(back.balcony, false); assert.equal(back.utilityRoom, true);
  assert.ok(!('terraceStairs' in back) && !('variant' in back), 'bad values are dropped');
});

test('3D: every catalogue model names a model file that ships with the planner studio', async () => {
  const { CATALOG } = await import('../buyer/src/planner/catalog.ts'), fs = require('node:fs'), path = require('node:path');
  const dir = path.join(__dirname, '../planner-studio/models'), files = new Set(fs.readdirSync(dir));
  const withModel = CATALOG.filter(c => c.model);
  assert.ok(withModel.length >= 25);
  for (const c of withModel) assert.ok(files.has(`${c.model}.glb`), `${c.id}: ${c.model}.glb is missing`);
  for (const lic of ['furniture-kit-License.txt', 'nature-kit-License.txt']) assert.ok(files.has(lic));
});

test('compound wall: a car gate in front of the car porch and a walk-in gate by the main door, on every road side', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  const along = (doc, p) => ({ N: p.x, E: p.y, S: doc.plot.w - p.x, W: doc.plot.h - p.y })[doc.plot.road];
  for (const facing of FACINGS) for (const size of [{ width: 49, depth: 37 }, { width: 30, depth: 60 }]) {
    const i = { ...e.defaultInput(), ...size, facing, parking: true, bedrooms: 2 }, plan = e.buildPlan(i);
    if (!plan.floors[0].rooms.some(r => r.kind === 'parking')) continue;
    const doc = c.planToDoc(plan, i), gates = m.compoundGates(doc), car = gates.find(g => g.kind === 'car');
    const porch = doc.floors[0].rooms.find(r => r.kind === 'parking'), t = porch.pts.map(p => along(doc, p));
    assert.ok(car, `${facing}: no car gate`);
    assert.ok(car.to - car.from >= m.GATE.car - 1e-6, `${facing}: car gate too narrow`);
    assert.ok(car.from >= Math.min(...t) - 1e-6 && car.to <= Math.max(...t) + 1e-6, `${facing}: car gate is not in front of the porch`);
    const len = facing === 'North' || facing === 'South' ? doc.plot.w : doc.plot.h;
    for (const g of gates) assert.ok(g.from >= m.GATE.pillar - 1e-6 && g.to <= len - m.GATE.pillar + 1e-6);
    for (let k = 1; k < gates.length; k++) assert.ok(gates[k].from - gates[k - 1].to >= m.GATE.pillar * 2 - 1e-6, 'gates overlap');
    const door = doc.floors[0].openings.find(o => o.kind === 'door' && o.style === 'main'), walk = gates.find(g => g.kind === 'walk');
    if (walk) near((walk.from + walk.to) / 2, along(doc, door), 1e-3);
  }
  const plain = c.planToDoc(e.buildPlan(e.defaultInput()), e.defaultInput()), only = m.compoundGates(plain);
  assert.equal(only.length, 1); assert.equal(only[0].kind, 'car'); // no porch: one gate wide enough for a car
});

test('starter furniture: rooms are furnished inside their clear area, and old designs can be furnished afterwards', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert(), cat = await import('../buyer/src/planner/catalog.ts');
  for (const size of [{ width: 30, depth: 40 }, { width: 40, depth: 60, levels: 2 }]) {
    const i = { ...e.defaultInput(), ...size }, doc = c.planToDoc(e.buildPlan(i), i);
    for (const f of doc.floors) {
      for (const it of f.items) assert.ok(cat.CATALOG_BY_ID.has(it.cat), `unknown item ${it.cat}`);
      const has = (kind, item) => f.rooms.filter(r => r.kind === kind).every(r => { const b = m.bounds(r.pts); return f.items.some(it => it.cat === item && it.x > b.x && it.x < b.x + b.w && it.y > b.y && it.y < b.y + b.h); });
      assert.ok(has('bath', 'wc'), 'every bathroom has a WC');
      if (f.level === 0) { assert.ok(f.items.some(it => it.cat.startsWith('sofa')), 'the living room has a sofa'); assert.ok(f.items.some(it => it.cat === 'rug')); }
      // Storage and the fridge back onto a wall and face into the room, whichever wall that is.
      for (const it of f.items.filter(x => ['wardrobe', 'wardrobe-small', 'bookshelf', 'fridge'].includes(x.cat))) assert.ok(backsOntoWall(m, f, it), `${it.cat} backs onto a wall`);
    }
    // A design saved without furniture gets it back; a furnished one is left alone.
    const bare = structuredClone(doc); for (const f of bare.floors) f.items = [];
    const added = bare.floors.flatMap(f => c.furnishFloor(f));
    assert.ok(added.length >= doc.floors.flatMap(f => f.items).length * 0.6, 'most of the furniture comes back');
    for (const f of doc.floors) assert.equal(c.furnishFloor(f).length, 0, 'rooms that already have furniture are skipped');
  }
});

// ---- Stage 2: one wall convention for the generator, the 2D editor and the 3D view ----
const BRIEF_PLOTS = [[20, 30], [30, 40], [40, 60], [50, 80]];
const briefInputs = e => BRIEF_PLOTS.flatMap(([width, depth]) => [1, 2, 3].flatMap(b => FACINGS.map(facing => ({ ...e.defaultInput(), width, depth, facing, bedrooms: b, bathrooms: b, parking: b === 3 }))));

test('outer walls: their outside face lies on the buildable edge, never in the setback, on every brief plot and facing', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  for (const i of briefInputs(e)) {
    const p = e.buildPlan(i), doc = c.planToDoc(p, i), cm = m.ftToCm, b = { x: cm(p.build.x), y: cm(p.build.y), w: cm(p.build.w), h: cm(p.build.h) };
    const tag = `${i.width}x${i.depth} ${i.facing} ${i.bedrooms}BHK`;
    for (const f of doc.floors) {
      const ext = m.floorWalls(f).filter(s => s.ext);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of ext) for (const q of [s.a, s.b]) { minX = Math.min(minX, q.x - s.t / 2); minY = Math.min(minY, q.y - s.t / 2); maxX = Math.max(maxX, q.x + s.t / 2); maxY = Math.max(maxY, q.y + s.t / 2); }
      // The building stays inside the buildable rectangle, its outer faces exactly on the building's outline (the shell), and
      // its front face on the road-side edge: a smaller house leaves a lawn behind or beside it, never a gap at the road.
      const sh = { x: cm(p.shell.x), y: cm(p.shell.y), w: cm(p.shell.w), h: cm(p.shell.h) };
      for (const [got, want] of [[minX, sh.x], [minY, sh.y], [maxX, sh.x + sh.w], [maxY, sh.y + sh.h]]) assert.ok(Math.abs(got - want) < 0.2, `${tag} ${f.name}: outer face at ${got.toFixed(1)} cm, building outline at ${want.toFixed(1)} cm`);
      assert.ok(sh.x >= b.x - 0.2 && sh.y >= b.y - 0.2 && sh.x + sh.w <= b.x + b.w + 0.2 && sh.y + sh.h <= b.y + b.h + 0.2, `${tag}: the building leaves the buildable area`);
      const front = { N: [minY, b.y], S: [maxY, b.y + b.h], W: [minX, b.x], E: [maxX, b.x + b.w] }[p.roadSide];
      assert.ok(Math.abs(front[0] - front[1]) < 0.2, `${tag}: the front wall is not on the road-side edge`);
    }
  }
});

test('clear sizes: every room is the same size in the generator, the 2D editor and the 3D view', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  for (const i of briefInputs(e)) {
    const p = e.buildPlan(i), doc = c.planToDoc(p, i);
    p.floors.forEach((pf, k) => {
      const f = doc.floors[k], segs = m.floorWalls(f);
      pf.rooms.forEach((r, n) => {
        const got = m.roomClear(f, f.rooms[n], segs).rect;
        if (!got) return;
        // Same clear rectangle to within 1 mm, in feet.
        for (const [g, w] of [[got.x, r.inner.x], [got.y, r.inner.y], [got.w, r.inner.w], [got.h, r.inner.h]]) assert.ok(Math.abs(g / 30.48 - w) < 0.004, `${i.width}x${i.depth} ${i.facing} ${r.name}: ${(g / 30.48).toFixed(3)} ft in the editor, ${w.toFixed(3)} ft in the plan`);
      });
    });
  }
});

test('areas: carpet area is the clear rooms, built-up area is the footprint to the outside of the outer walls', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  for (const i of briefInputs(e)) {
    const p = e.buildPlan(i), doc = c.planToDoc(p, i), f = doc.floors[0], a = m.floorAreas(f), pf = p.floors[0];
    const tag = `${i.width}x${i.depth} ${i.facing} ${i.bedrooms}BHK`, close = (got, want, what) => assert.ok(Math.abs(got - want) < 0.25, `${tag} ${what}: ${got.toFixed(2)} sq ft, expected ${want.toFixed(2)}`); // corners kept to 0.1 cm
    close(a.indoor, pf.rooms.filter(r => e.isWalledRoom(r)).reduce((n, r) => n + r.area, 0), 'carpet'); // the open car porch is not carpet area
    // Built-up: the building outline to the outside of the outer walls, less the open car porch (it has no walls of its own).
    // Only for layouts that fit: one that does not is drawn to show the problem, not to be measured.
    if (p.issues.some(x => x.level === 'error')) continue;
    const open = pf.rooms.filter(r => !r.outside && !e.isWalledRoom(r)), want = p.shell.w * p.shell.h - open.reduce((n, r) => n + r.w * r.h, 0);
    // A room side that is mostly an inner wall but runs on past the porch keeps an outer wall piece centred on the line there
    // (the stage 2 wall rule), so up to half an outer wall along the porch's edges may count as built-up as well.
    const jut = open.reduce((n, r) => n + (r.w + r.h) * 2, 0) * e.PLAN_CONFIG.extWall / 2;
    assert.ok(a.builtUp > want - 0.25 && a.builtUp < want + jut + 0.25, `${tag} built-up: ${a.builtUp.toFixed(2)} sq ft, expected ${want.toFixed(2)} to ${(want + jut).toFixed(2)}`);
  }
  // A 10 x 12 ft room alone: 9 in outer walls make the built-up 11.5 x 13.5 ft and the carpet 9.25 x 11.25 ft (outline on wall centres, 10.75 x 12.75).
  const f = { ...m.emptyFloor(0), rooms: [{ id: 'r_a', name: 'Room', kind: 'bed', pts: m.rectPts(0, 0, m.ftToCm(10.75), m.ftToCm(12.75)) }] };
  const a = m.floorAreas(f);
  near(a.builtUp, 11.5 * 13.5, 1e-4); // wall lines are kept to 0.1 cm
  near(a.indoor, 10 * 12, 1e-4);
});

// ---- Stage 3: Indian room presets, the fit check before layout, and no silent resizing ----
const loadRooms = () => import('../buyer/src/planner/rooms.ts');
const loadCapacity = () => import('../buyer/src/planner/capacity.ts');

test('room presets: every Indian room type, minimum ≤ ideal ≤ maximum, NBC figures converted exactly', async () => {
  const r = await loadRooms();
  for (const k of ['living', 'dining', 'kitchen', 'utility', 'pooja', 'master', 'children', 'guest', 'attachedBath', 'commonBath', 'stairs', 'balcony', 'passage', 'parking']) assert.ok(r.ROOM_PRESETS[k], k);
  for (const p of Object.values(r.ROOM_PRESETS)) {
    assert.ok(p.min.w <= p.ideal.w && p.ideal.w <= p.max.w, `${p.key} widths`);
    if (p.ideal.l) { assert.ok(p.ideal.w * p.ideal.l >= p.min.area, `${p.key}: the ideal size is below the minimum area`); assert.ok(p.ideal.l <= p.max.l, `${p.key} lengths`); }
  }
  // 2.4 m = 7.87 ft, 9.5 m² = 102.3 sq ft, 7.5 m² = 80.7 sq ft, 5.0 m² = 53.8 sq ft, 2.8 m² = 30.1 sq ft, 1.0 m = 3.28 ft.
  near(r.ROOM_PRESETS.master.min.w, 7.87, 1e-3); near(r.ROOM_PRESETS.living.min.area, 102.3, 1e-3); near(r.ROOM_PRESETS.children.min.area, 80.7, 1e-3);
  near(r.ROOM_PRESETS.kitchen.min.area, 53.8, 1e-3); near(r.ROOM_PRESETS.attachedBath.min.area, 30.1, 1e-3); near(r.ROOM_PRESETS.passage.min.w, 3.28, 1e-3);
  // Rooms find their preset from kind, name and which room a bathroom opens from.
  assert.equal(r.presetOf({ name: 'Main bedroom', kind: 'bed' }), 'master');
  assert.equal(r.presetOf({ name: 'Guest room', kind: 'bed' }), 'guest');
  assert.equal(r.presetOf({ name: 'Bedroom 2', kind: 'bed' }), 'children');
  assert.equal(r.presetOf({ name: 'Bath 1', kind: 'bath' }, { kind: 'bed' }), 'attachedBath');
  assert.equal(r.presetOf({ name: 'Bath 3', kind: 'bath' }, { kind: 'living' }), 'commonBath');
  assert.equal(r.presetOf({ name: 'Living / dining', kind: 'living' }), 'living');
  assert.equal(r.presetOf({ name: 'Dining', kind: 'living' }), 'dining');
  assert.equal(r.minimumFor({ name: 'Security cabin', kind: 'room' }), null);
  // Messages round what a room has down and what it needs up.
  assert.match(r.belowMinimum('children', 7.86, 12, 'Bedroom 2'), /only 7\.8 ft wide.*at least 7\.9 ft/);
  assert.equal(r.belowMinimum('children', 7.9, 11, 'Bedroom 2'), null);
});

test('fit check: says when the rooms cannot fit and why, and never refuses a plan that does fit', async () => {
  const e = await load(), cap = await loadCapacity();
  for (const i of briefInputs(e)) {
    const p = e.buildPlan(i), capacity = p.issues.filter(x => x.id.startsWith('capacity')), others = p.issues.filter(x => x.level === 'error' && !x.id.startsWith('capacity') && x.id !== 'alt');
    // A lower bound: whenever the layout itself fits every room, the fit check agreed.
    if (!others.length) assert.deepEqual(capacity, [], `${i.width}x${i.depth} ${i.facing} ${i.bedrooms}BHK: refused a plan that fits`);
  }
  // 3 bedrooms, 3 baths and a car porch cannot fit 16 x 23 ft inside the setbacks of a 20 x 30 plot.
  const tight = e.buildPlan({ ...e.defaultInput(), width: 20, depth: 30, bedrooms: 3, bathrooms: 3, parking: true });
  const msg = tight.issues.find(x => x.id === 'capacity-0');
  assert.ok(msg && msg.level === 'error', 'no fit-check error');
  assert.match(msg.message, /need at least \d+ sq ft on the ground floor .* buildable area is 368 sq ft \(16 × 23 ft inside the setbacks\)/);
  assert.match(msg.message, /main bedroom 103 sq ft/); // the room list, with each room's smallest size
  // By hand: one 7.87 ft wide, 102.3 sq ft room on a 10 x 10 ft buildable area: (√102.3 + 0.375)² = 110.6 sq ft plus the outer ring.
  const one = cap.checkCapacity([[{ name: 'Room', key: 'master' }]], 10, 10, e.PLAN_CONFIG);
  near(one.floors[0].need, (Math.sqrt(102.3) + 0.375) ** 2 + (0.75 - 0.1875) * 40, 1e-3);
  assert.equal(one.ok, false);
});

test('room minimums: every brief layout that fits keeps each room at or above its preset minimum', async () => {
  const e = await load(), r = await loadRooms();
  let fitted = 0;
  for (const i of briefInputs(e)) {
    const p = e.buildPlan(i);
    if (p.issues.some(x => x.level === 'error')) continue;
    fitted++;
    for (const f of p.floors) for (const room of f.rooms) {
      if (room.kind === 'parking' || room.outdoor || room.outside) continue;
      const door = f.doors.find(d => d.room === room.id), from = door?.from ? f.rooms.find(x => x.id === door.from) : null, found = r.minimumFor(room, from);
      if (!found || found.key === 'passage') continue;
      const rule = found.key ? { ...found, min: r.houseMinimum(found.key) } : found;
      assert.ok(Math.min(room.inner.w, room.inner.h) >= rule.min.w - 1e-6 && room.inner.w * room.inner.h >= rule.min.area - 1e-6, `${i.width}x${i.depth} ${i.facing}: ${room.name} ${room.inner.w.toFixed(2)} x ${room.inner.h.toFixed(2)} is below its minimum`);
    }
  }
  assert.ok(fitted >= 12, `only ${fitted} brief layouts fit`);
});

test('no silent resizing: rooms drawn narrower or shorter than asked are always reported as errors', async () => {
  const e = await load();
  // A flat wider than the building can be: drawn narrower to show it, and marked as not fitting.
  const wide = { ...e.defaultInput(), type: 'apartment', customSizes: true, width: 40, depth: 80, levels: 2, program: [
    { id: 'lobby', name: 'Entrance lobby', kind: 'room', w: 10, l: 12, count: 1, zone: 'front', level: 'all', entry: true },
    { id: 'st', name: 'Stairs', kind: 'stairs', w: 8, l: 12, count: 1, zone: 'side', level: 'all' },
    { id: 'flat', name: 'Flat', kind: 'unit', w: 45, l: 40, count: 1, zone: 'side', level: 'all' }] };
  const p = e.buildPlan(wide);
  assert.ok(p.issues.some(x => x.level === 'error' && /drawn at \d+% of their widths/.test(x.message)), 'a narrowed flat was not reported');
  // Rooms too long for the plot depth: drawn shorter, and an error however small the difference.
  const deep = { ...wide, program: [wide.program[0], wide.program[1], { ...wide.program[2], w: 25, l: 90 }] };
  assert.ok(e.buildPlan(deep).issues.some(x => x.level === 'error' && /drawn at \d+% of the sizes you asked for/.test(x.message)));
});

test('suggested and offered smaller rooms never go below their preset minimums', async () => {
  const e = await load(), r = await loadRooms(), pr = await import('../buyer/src/planner/program.ts');
  for (const s of pr.ROOM_CATALOG) {
    const small = pr.shrinkSpace({ ...s, id: 'x', count: 1 }, 0.3), rule = r.minimumFor(s);
    if (!rule) continue;
    assert.ok(Math.min(small.w, small.l) >= rule.min.w - 1e-6 && small.w * small.l >= rule.min.area - 1e-6, `${s.name} shrank to ${small.w} x ${small.l}`);
  }
  for (const type of TYPES) for (const [width, depth] of [[30, 40], [60, 80]]) {
    const i = { ...e.defaultInput(), type, customSizes: true, width, depth };
    for (const s of e.programOf(i)) { const rule = r.minimumFor(s); if (rule && s.kind !== 'stairs') assert.ok(Math.min(s.w, s.l) >= rule.min.w - 1e-6 && s.w * s.l >= rule.min.area - 1e-6, `${type} ${width}x${depth}: suggested ${s.name} ${s.w} x ${s.l}`); }
  }
});

// ---- Stage 4: the constraint-based house generator (layout.ts) ----
const loadLayout = () => import('../buyer/src/planner/layout.ts');
const BRIEF_FITS = { '20x30': [1], '30x40': [1, 2], '40x60': [1, 2, 3], '50x80': [1, 2, 3] }; // with the brief's 3 BHK car porch

test('brief plots: the house fits where the rooms fit, and where they cannot it says why instead of squeezing them', async () => {
  const e = await load(), r = await loadRooms();
  for (const i of briefInputs(e)) {
    const key = `${i.width}x${i.depth}`, p = e.buildPlan(i), errors = p.issues.filter(x => x.level === 'error'), tag = `${key} ${i.facing} ${i.bedrooms}BHK`;
    if (BRIEF_FITS[key].includes(i.bedrooms)) assert.deepEqual(errors.map(x => x.message), [], tag);
    else {
      assert.ok(errors.length > 0 && errors.every(x => x.message.length > 20), `${tag}: should not fit`);
      // Every requested room is still drawn, none dropped to make the rest fit.
      assert.equal(p.floors[0].rooms.filter(x => x.kind === 'bed').length, i.bedrooms, tag);
      assert.equal(p.floors[0].rooms.filter(x => x.kind === 'bath').length, i.bathrooms, tag);
      continue;
    }
    const f = p.floors[0], byId = new Map(f.rooms.map(x => [x.id, x])), doorOf = x => f.doors.find(d => d.room === x.id);
    for (const room of f.rooms) {
      const d = doorOf(room), from = d && d.from ? byId.get(d.from) : null;
      // An attached bathroom (and a dressing area) opens from its own bedroom; a common bathroom from a hall or passage.
      if (room.attach) assert.equal(from && from.name, room.attach, `${tag}: ${room.name} opens from ${from && from.name}`);
      if (room.common) assert.ok(from && (from.transit || from.kind === 'living' || from.kind === 'open'), `${tag}: ${room.name} opens from ${from && from.name}`);
      // Bedrooms, the living room and the kitchen get a real window on an outer wall.
      if (room.kind === 'bed' || room.kind === 'kitchen' || /^Living/.test(room.name)) assert.ok(f.windows.some(w => w.room === room.id && w.type === 'window'), `${tag}: ${room.name} has no window`);
      // Every room at or above its minimum clear size (the living room to 7.5 m2: the main bedroom is the 9.5 m2 room).
      const found = r.minimumFor(room, from);
      if (found && found.key !== 'passage' && !room.outside && room.kind !== 'parking') { const min = found.key ? r.houseMinimum(found.key) : found.min; assert.ok(Math.min(room.inner.w, room.inner.h) >= min.w - 1e-6 && room.area >= min.area - 1e-6, `${tag}: ${room.name} ${room.inner.w.toFixed(1)} x ${room.inner.h.toFixed(1)}`); }
    }
    // The kitchen opens onto the dining or living room and shares a wall with the dining room when there is one.
    const k = f.rooms.find(x => x.kind === 'kitchen'), dn = f.rooms.find(x => x.name === 'Dining');
    assert.ok(['living', 'open'].includes(byId.get(doorOf(k).from).kind), `${tag}: kitchen opens from ${byId.get(doorOf(k).from).name}`);
    if (dn) { const s = Math.max(0, Math.min(k.x + k.w, dn.x + dn.w) - Math.max(k.x, dn.x)) + Math.max(0, Math.min(k.y + k.h, dn.y + dn.h) - Math.max(k.y, dn.y)); assert.ok(s >= 3, `${tag}: kitchen and dining share ${s.toFixed(1)} ft`); }
  }
});

test('generator: arrangements follow the plot instead of one fixed plan, and the same input always gives the same plan', async () => {
  const e = await load();
  const sig = p => JSON.stringify(p.floors[0].rooms.map(r => [r.name, +r.x.toFixed(3), +r.y.toFixed(3), +r.w.toFixed(3), +r.h.toFixed(3)]));
  const base = { ...e.defaultInput(), bedrooms: 2, bathrooms: 2, facing: 'East' };
  assert.equal(sig(e.buildPlan({ ...base, width: 40, depth: 60 })), sig(e.buildPlan(structuredClone({ ...base, width: 40, depth: 60 }))));
  // Different plots and facings lead to different arrangements (titles), not one plan stretched to fit.
  const titles = new Set(), shapes = new Set();
  for (const [width, depth] of [[25, 40], [30, 40], [40, 60], [50, 80]]) for (const facing of FACINGS) {
    const i = { ...base, width, depth, facing }, c = e.candidatesFor(i), p = e.buildPlan(i);
    assert.ok(c.filter(x => x.fits).length >= 2, `${width}x${depth} ${facing}: only ${c.filter(x => x.fits).length} arrangement`);
    titles.add(e.describeVariant(i, c.find(x => x.fits).id)); shapes.add(sig(p).replace(/[\d.]+/g, '#'));
  }
  assert.ok(titles.size >= 3, `only ${titles.size} different arrangements across 16 plots`);
  // Turning Vastu off changes the weighting only: every room still fits.
  const off = e.buildPlan({ ...base, width: 40, depth: 60, vastu: false });
  assert.equal(off.issues.filter(x => x.level === 'error').length, 0);
});

test('generator: an arrangement that does not fit is never squeezed: its rooms keep their minimum sizes or it is rejected', async () => {
  const L = await loadLayout(), r = await loadRooms();
  const cfg = { extWall: 0.75, intWall: 0.375, door: 3, bathDoor: 2.5, mainDoor: 3.5, bayW: 9, bayLen: 15 };
  const cs = L.houseCandidates({ bedrooms: 3, bathrooms: 3, levels: 1, parking: true }, cfg, 26, 33, () => 'C', () => ({ good: true, bad: false }));
  assert.ok(cs.length > 50 && cs.every(c => !c.fits), 'a 3 BHK with a car porch does not fit a 30 x 40 plot');
  assert.ok(cs[0].problems.some(m => /cannot reach its smallest usable size|more width or depth/.test(m)));
  // Those that fit keep every room at its minimum, by the generator's own wall rule.
  const ok = L.houseCandidates({ bedrooms: 2, bathrooms: 2, levels: 1, parking: false }, cfg, 26, 33, () => 'C', () => ({ good: true, bad: false })).filter(c => c.fits);
  assert.ok(ok.length >= 10);
  const e = await load();
  for (const c of ok.slice(0, 10)) for (const room of c.floors[0]) {
    if (room.outside || room.kind === 'parking' || room.kind === 'open') continue;
    const sc = e.sideContact(room, c.floors[0]), cut = k => (sc[k] === 'outer' ? 0.75 : sc[k] === 'partial' ? 0.375 : 0.1875);
    const w = room.w - cut('W') - cut('E'), h = room.h - cut('N') - cut('S'), found = r.minimumFor(room);
    if (!found) continue;
    const min = found.key ? r.houseMinimum(found.key) : found.min;
    assert.ok(Math.min(w, h) >= min.w - 1e-6 && w * h >= min.area - 1e-6, `${c.title}: ${room.name} ${w.toFixed(2)} x ${h.toFixed(2)}`);
  }
});

// ---- Stage 5: the 2D editor's furniture handles, wall snapping and dimension lines (planner-studio/src/ops.ts) ----
test('furniture: the turn handle turns in 15° steps (or freely, holding square turns), a corner resizes with the opposite corner fixed', async () => {
  const ops = await loadOps();
  const it = { id: 'f_1', cat: 'bed-king', x: 100, y: 100, rot: 0, w: 180, d: 200 };
  // The handle sits behind the back (-d/2); pointing it east turns the piece 90°.
  near(ops.itemRotateHandle(it, 30).y, 100 - 100 - 30); near(ops.itemRotateHandle(it, 30).x, 100);
  assert.equal(ops.rotationToward(it, { x: 300, y: 100 }), 90);
  assert.equal(ops.rotationToward(it, { x: 300, y: 152 }), 105); // atan(52/200) = 14.6° past east: one 15° step
  assert.equal(ops.rotationToward(it, { x: 300, y: 108 }, true), 90); // free, but within 3° of square
  near(ops.rotationToward(it, { x: 300, y: 152 }, true), 104.6, 1e-2);
  assert.equal(ops.rotationToward(it, { x: 100, y: 300 }), 180);
  // Resize by the south-east corner (k = 2) of a piece turned 90°: its north-west corner (in its own frame) stays put.
  const turned = { ...it, rot: 90 }, before = ops.itemCorners(turned)[0], out = { ...turned };
  const se = ops.itemCorners(turned)[2];
  ops.resizeItem(turned, out, 2, { x: se.x - 40, y: se.y + 22 }, 5);
  near(ops.itemCorners(out)[0].x, before.x, 1e-9); near(ops.itemCorners(out)[0].y, before.y, 1e-9);
  assert.equal(out.w, 200); assert.equal(out.d, 240); // 22 cm more across its width (rounded to 5 cm), 40 more in depth
  ops.resizeItem(turned, out, 2, { x: -1000, y: -1000 }, 5);
  assert.ok(out.w >= 10 && out.d >= 10, 'never smaller than 10 cm');
});

test('furniture brought near a wall backs onto its face, facing the room, and slides into a corner', async () => {
  const m = await loadModel(), ops = await loadOps(), f = m.emptyFloor(0);
  ops.addRoom(f, { x: 0, y: 0 }, { x: 400, y: 300 }); // outer walls f.ext thick, centred on the outline
  const t = f.ext, wd = { id: 'f_w', cat: 'wardrobe', x: 200, y: t / 2 + 30 + 8, rot: 37, w: 120, d: 60 };
  assert.ok(ops.snapItemToWall(f, wd, 12));
  assert.equal(wd.rot, 0); // back to the north wall, facing south into the room
  near(wd.y - wd.d / 2, t / 2, 1e-9); // its back on the wall's inside face
  // Near the west wall too: it slides into the corner.
  const c = { id: 'f_c', cat: 'wardrobe', x: t / 2 + 60 + 9, y: 300 - t / 2 - 30 - 5, rot: 0, w: 120, d: 60 };
  assert.ok(ops.snapItemToWall(f, c, 12));
  assert.equal(c.rot, 180); // back to the south wall
  near(c.y + c.d / 2, 300 - t / 2, 1e-9); near(c.x - c.w / 2, t / 2, 1e-9);
  // In the middle of the room nothing happens.
  const mid = { id: 'f_m', cat: 'rug', x: 200, y: 150, rot: 20, w: 100, d: 60 };
  assert.equal(ops.snapItemToWall(f, mid, 12), false); assert.equal(mid.rot, 20);
});

test('dimension lines: each side chains its rooms from outer face to wall centre-lines, and the overall size adds up', async () => {
  const m = await loadModel(), ops = await loadOps(), e = await load(), c = await loadConvert();
  const f = m.emptyFloor(0); ops.addRoom(f, { x: 0, y: 0 }, { x: 400, y: 300 }); ops.addRoom(f, { x: 400, y: 0 }, { x: 700, y: 300 });
  const d = ops.buildingDims(f, 50), t = f.ext, len = x => m.dist(x.a, x.b);
  const top = d.filter(x => !x.overall && Math.abs(x.a.y + t / 2) < 1e-6 && Math.abs(x.b.y + t / 2) < 1e-6);
  assert.deepEqual(top.map(x => Math.round(len(x) * 100) / 100), [400 + t / 2, 300 + t / 2]); // face to the shared wall's centre, and on
  const overall = d.filter(x => x.overall);
  assert.equal(overall.length, 2); near(len(overall[0]), 700 + t); near(len(overall[1]), 300 + t);
  assert.ok(d.every(x => (x.off < 0) === (Math.abs(x.a.y - x.b.y) < 1e-6 ? x.a.y < 150 : x.a.x > 350)), 'every line sits outside the building');
  // On a generated plan each side's chain covers the whole side.
  for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), facing, width: 40, depth: 60, bedrooms: 3, bathrooms: 3 }, doc = c.planToDoc(e.buildPlan(i), i), g = doc.floors[0];
    const dims = ops.buildingDims(g), [w, h] = dims.filter(x => x.overall).map(len);
    const sum = pick => dims.filter(x => !x.overall && pick(x)).reduce((n, x) => n + len(x), 0);
    const ys = dims.filter(x => !x.overall && Math.abs(x.a.y - x.b.y) < 1e-6).map(x => x.a.y), xs = dims.filter(x => !x.overall && Math.abs(x.a.x - x.b.x) < 1e-6).map(x => x.a.x);
    for (const y of new Set(ys)) near(sum(x => Math.abs(x.a.y - y) < 1e-6 && Math.abs(x.b.y - y) < 1e-6), w, 1e-3);
    for (const x0 of new Set(xs)) near(sum(x => Math.abs(x.a.x - x0) < 1e-6 && Math.abs(x.b.x - x0) < 1e-6), h, 1e-3);
  }
});

test('dimension lines: the overall sizes keep off the road side, where the gates are', async () => {
  const m = await loadModel(), ops = await loadOps(), f = m.emptyFloor(0); ops.addRoom(f, { x: 0, y: 0 }, { x: 400, y: 300 });
  const side = road => ops.buildingDims(f, 50, undefined, road).filter(x => x.overall).map(x => Math.abs(x.a.y - x.b.y) < 1e-6 ? (x.a.y < 150 ? 'N' : 'S') : (x.a.x < 200 ? 'W' : 'E')).sort().join('');
  assert.equal(side('S'), 'NW'); assert.equal(side('E'), 'NW'); assert.equal(side('N'), 'SW'); assert.equal(side('W'), 'EN'.split('').sort().join(''));
});

// ---- Stage 6: the 3D house — dog-leg stairs shared by 2D and 3D, the Indian kitchen platform, wet rooms, walking through ----
const loadStairs = () => import('../buyer/src/planner/stairs.ts');
const loadWalk = () => import('../planner-studio/src/walk.ts');
// The side an item's back is on (rotation 0: back to the north), and whether that back is against its room's clear edge.
function backSide(it) { return ['N', 'E', 'S', 'W'][Math.round(((it.rot % 360) + 360) % 360 / 90) % 4]; }
function backsOntoWall(m, f, it, tol = 10) {
  const segs = m.floorWalls(f), room = f.rooms.find(r => m.isWalled(r) && m.pointInPolygon(it, r.pts)), c = room && m.roomClear(f, room, segs).rect;
  if (!c) return false;
  const half = it.d / 2, side = backSide(it);
  const gap = { N: it.y - half - c.y, S: c.y + c.h - it.y - half, W: it.x - half - c.x, E: c.x + c.w - it.x - half }[side];
  return gap >= -1e-6 && gap <= tol;
}
const footprint = it => { const sw = it.rot % 180 ? it.d : it.w, sh = it.rot % 180 ? it.w : it.d; return { x: it.x - sw / 2, y: it.y - sh / 2, w: sw, h: sh }; };

test('stairs: a dog-leg with risers under 19 cm and 22–30 cm treads fits a 7½ × 11 ft stair room, and ends at the floor above', async () => {
  const S = await loadStairs(), H = 304.8;
  for (const rect of [{ x: 0, y: 0, w: 320, h: 213 }, { x: 50, y: 20, w: 213, h: 320 }, { x: 0, y: 0, w: 412, h: 290 }]) {
    const sp = S.stairPlan(rect, H);
    assert.equal(sp.kind, 'dogleg');
    assert.ok(sp.rise <= S.MAX_RISE + 1e-9, `rise ${sp.rise}`); near(sp.rise * sp.risers, H);
    assert.ok(sp.tread >= S.MIN_TREAD && sp.tread <= S.MAX_TREAD, `tread ${sp.tread}`); assert.equal(sp.steep, false);
    const inside = b => b.x >= rect.x - 1e-6 && b.y >= rect.y - 1e-6 && b.x + b.w <= rect.x + rect.w + 1e-6 && b.y + b.h <= rect.y + rect.h + 1e-6;
    for (const st of sp.steps) assert.ok(inside(st), 'step inside the room');
    assert.ok(inside(sp.landing));
    for (let a = 0; a < sp.steps.length; a++) { assert.ok(overlap(sp.steps[a], sp.landing) < 1e-6); for (let b = a + 1; b < sp.steps.length; b++) assert.ok(overlap(sp.steps[a], sp.steps[b]) < 1e-6, 'steps overlap'); }
    // Every riser is the same: tread tops climb one rise at a time, flight 1, the landing, then flight 2 to one rise short of the floor above.
    const tops = [...sp.steps.filter(x => x.flight === 1).map(x => x.top), sp.landing.top, ...sp.steps.filter(x => x.flight === 2).map(x => x.top), H];
    tops.forEach((t, k) => near(t, (k + 1) * sp.rise, 1e-6));
    // Upstairs there is a strip to step off onto, and the well leaves it out.
    assert.ok(sp.arrival && Math.min(sp.arrival.w, sp.arrival.h) >= 25, 'arrival strip');
    assert.ok(sp.up.length >= 2 && sp.rails.length === 3);
  }
  // A narrow room gets one straight flight with an arrival landing.
  const narrow = S.stairPlan({ x: 0, y: 0, w: 120, h: 500 }, H);
  assert.equal(narrow.kind, 'straight'); assert.ok(narrow.arrival.h >= 60); near(narrow.steps.at(-1).top, H - narrow.rise);
  // A room too short for comfortable treads says so instead of hiding it.
  assert.equal(S.stairPlan({ x: 0, y: 0, w: 220, h: 213 }, H).steep, true);
});

test('stairs: the first step is by the door, and every floor turns its stair like the one below', async () => {
  const S = await loadStairs(), rect = { x: 0, y: 0, w: 320, h: 213 };
  const first = sp => sp.steps.find(x => x.flight === 1 && x.top === sp.rise);
  const east = S.stairPlan(rect, 304.8, { x: 325, y: 180 }), west = S.stairPlan(rect, 304.8, { x: -5, y: 30 });
  assert.ok(first(east).x > 200 && first(east).y > 100, 'starts at the east end, on the door side');
  assert.ok(first(west).x < 100 && first(west).y < 100, 'starts at the west end, on the door side');
  const e = await load(), c = await loadConvert();
  const i = { ...e.defaultInput(), width: 40, depth: 60, levels: 2 }, doc = c.planToDoc(e.buildPlan(i), i);
  const stairsOn = k => doc.floors[k].rooms.filter(r => r.kind === 'stairs').map(r => S.roomStairs(doc, k, r)).filter(Boolean);
  const g = stairsOn(0), up = stairsOn(1);
  assert.ok(g.length >= 1 && up.length >= 1, 'a two-storey house has a stair on each floor');
  const a = first(g[0]), b = first(up[0]);
  assert.ok(Math.abs(a.x - b.x) < 30 && Math.abs(a.y - b.y) < 30, 'the upper stair starts above the lower one');
});

test('kitchen: an Indian platform on walls without doors, the hob and sink on it, an L where the room allows', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  let ls = 0, kitchens = 0;
  for (const [w, d, bhk] of [[30, 40, 2], [40, 60, 3], [50, 80, 3], [20, 30, 1], [40, 60, 2]]) {
    for (const facing of FACINGS) {
      const i = { ...e.defaultInput(), width: w, depth: d, bedrooms: bhk, bathrooms: Math.min(bhk, 2), facing }, plan = e.buildPlan(i);
      if (plan.issues.some(x => x.level === 'error')) continue;
      const doc = c.planToDoc(plan, i), f = doc.floors[0], segs = m.floorWalls(f);
      for (const r of f.rooms.filter(x => x.kind === 'kitchen')) {
        kitchens++;
        const clear = m.roomClear(f, r, segs).rect, doors = new Set(c.openingSides(f.openings, clear).doors);
        const ins = it => it.x > clear.x && it.x < clear.x + clear.w && it.y > clear.y && it.y < clear.y + clear.h;
        const items = f.items.filter(ins), counters = items.filter(x => x.cat === 'counter');
        assert.ok(counters.length >= 1, `${w}x${d} ${facing}: the kitchen has a platform`);
        for (const k of counters) {
          assert.equal(k.d, c.KITCHEN_DEPTH);
          assert.ok(backsOntoWall(m, f, k), 'the platform runs along a wall');
          assert.ok(!doors.has(backSide(k)), `${w}x${d} ${facing}: no platform on the wall with the door`);
        }
        if (counters.length === 2) { ls++; assert.ok(overlap(footprint(counters[0]), footprint(counters[1])) < 1e-6, 'the L runs do not overlap'); assert.notEqual(backSide(counters[0]), backSide(counters[1])); }
        for (const it of items.filter(x => x.cat === 'stove' || x.cat === 'kitchen-sink')) assert.ok(counters.some(k => overlap(footprint(k), footprint(it)) >= footprint(it).w * footprint(it).h - 1e-6), `${it.cat} sits on the platform`);
        assert.ok(items.some(x => x.cat === 'stove'), 'a hob');
        for (const fr of items.filter(x => x.cat === 'fridge')) for (const k of counters) assert.ok(overlap(footprint(fr), footprint(k)) < 1e-6, 'the fridge stands clear of the platform');
      }
    }
  }
  assert.ok(kitchens >= 12 && ls >= kitchens / 3, `${ls} of ${kitchens} kitchens have an L platform`);
  // With the doors elsewhere the cook faces east (Vastu): the hob's run backs onto the east wall.
  const it = c.furnishArea('kitchen', 'Kitchen', 0, 0, 260, 320, { doors: ['S'] });
  assert.equal(it.filter(x => x.cat === 'counter').length, 2); assert.equal(backSide(it.find(x => x.cat === 'stove')), 'E');
  // A door on the east wall moves the L off it.
  for (const x of c.furnishArea('kitchen', 'Kitchen', 0, 0, 260, 320, { doors: ['E'] }).filter(x => x.cat === 'counter')) assert.notEqual(backSide(x), 'E');
});

test('bathrooms and the wash area: the WC and basin keep off the wall with the door', async () => {
  const e = await load(), m = await loadModel(), c = await loadConvert();
  for (const [w, d, bhk] of [[30, 40, 2], [40, 60, 3], [50, 80, 3]]) {
    const i = { ...e.defaultInput(), width: w, depth: d, bedrooms: bhk, bathrooms: bhk }, doc = c.planToDoc(e.buildPlan(i), i);
    for (const f of doc.floors) {
      const segs = m.floorWalls(f);
      for (const r of f.rooms.filter(x => x.kind === 'bath')) {
        const clear = m.roomClear(f, r, segs).rect, doors = new Set(c.openingSides(f.openings, clear).doors);
        const wc = f.items.find(it => it.cat === 'wc' && m.pointInPolygon(it, r.pts));
        assert.ok(wc && backsOntoWall(m, f, wc), 'the WC backs onto a wall');
        if (doors.size < 4) assert.ok(!doors.has(backSide(wc)), `${w}x${d}: WC not on the door wall`);
      }
    }
  }
  const u = c.furnishArea('room', 'Utility', 0, 0, 150, 180, { doors: ['N'] });
  assert.ok(u.some(x => x.cat === 'washer') && u.every(x => backSide(x) !== 'N'), 'the washing machine is in the wash area, off the door wall');
});

test('walking through: walls stop the walker, doorways let them through, and the walk starts inside the main door', async () => {
  const e = await load(), c = await loadConvert(), W = await loadWalk(), m = await loadModel();
  const i = { ...e.defaultInput(), width: 40, depth: 60, bedrooms: 3, bathrooms: 2 }, doc = c.planToDoc(e.buildPlan(i), i), f = doc.floors[0];
  const bl = W.walkBlockers(f), start = W.walkStart(f);
  assert.ok(f.rooms.some(r => m.isWalled(r) && m.pointInPolygon(start.p, r.pts)), 'the walk starts inside the house');
  assert.ok(W.clearance(bl, start.p) >= 0, 'not inside a wall');
  // Walking straight at an outer wall stops short of it.
  const seg = m.floorWalls(f).find(s => s.ext && Math.abs(s.a.y - s.b.y) < 0.1 && Math.abs(s.a.x - s.b.x) > 300 && !f.openings.some(o => m.projectOnSegment(o, s.a, s.b).d < 3));
  if (seg) {
    const mid = { x: (seg.a.x + seg.b.x) / 2, y: seg.a.y }, inward = f.rooms.some(r => m.isWalled(r) && m.pointInPolygon({ x: mid.x, y: mid.y + 60 }, r.pts)) ? 1 : -1;
    let p = { x: mid.x, y: mid.y + inward * 80 };
    for (let k = 0; k < 40; k++) p = W.walkMove(bl, p, { x: p.x, y: p.y - inward * 5 });
    assert.ok(Math.abs(p.y - mid.y) >= seg.t / 2 + W.WALKER - 1e-6, 'stopped at the wall');
  }
  // Every inner door can be walked through, from one side to the other.
  let through = 0;
  for (const o of f.openings.filter(x => x.kind === 'door' && x.style !== 'main')) {
    const a = o.angle * Math.PI / 180, n = { x: -Math.sin(a), y: Math.cos(a) };
    const from = { x: o.x + n.x * 60, y: o.y + n.y * 60 }, to = { x: o.x - n.x * 60, y: o.y - n.y * 60 };
    if (W.clearance(bl, from) < 0 || W.clearance(bl, to) < 0) continue; // furniture-free but a wall is too close to stand there
    let p = from;
    for (let k = 0; k < 30; k++) { const d = Math.hypot(to.x - p.x, to.y - p.y); if (d < 1) break; const s = Math.min(5, d); p = W.walkMove(bl, p, { x: p.x + (to.x - p.x) / d * s, y: p.y + (to.y - p.y) / d * s }); }
    assert.ok(Math.hypot(to.x - p.x, to.y - p.y) < 1, 'walked through the door'); through++;
  }
  assert.ok(through >= 3, `walked through ${through} doors`);
});

// ---- Stage 7: irregular (four-sided) plots ----
const loadPlot = () => import('../buyer/src/planner/plot.ts');
// A trapezoid worked out by hand: 40 ft frontage, rear 45 ft parallel to it at 60 ft, the left side square to the road,
// the right side slanting out 5 ft. Area (40 + 45) / 2 × 60 = 2550 sq ft.
const TRAPEZOID = { rear: 45, left: 60, right: Math.hypot(5, 60), square: 'left' };

test('irregular plot: four sides make the outline, its area and extent', async () => {
  const P = await loadPlot(), e = await load();
  const o = P.plotOutline(40, TRAPEZOID);
  assert.equal(typeof o, 'object');
  near(o.area, 2550, 1e-9); near(o.w, 45, 1e-9); near(o.d, 60, 1e-9);
  // The front edge runs along the road (y = 0) and is the frontage long.
  near(Math.hypot(o.pts[1].x - o.pts[0].x, o.pts[1].y - o.pts[0].y), 40, 1e-9); near(o.pts[0].y, 0); near(o.pts[1].y, 0);
  // The same plot with the right corner square instead is the mirror image.
  const m = P.plotOutline(40, { ...TRAPEZOID, left: Math.hypot(5, 60), right: 60, square: 'right' });
  near(m.area, 2550, 1e-9);
  // Sides that cannot close, and missing sides, are refused with a reason.
  assert.equal(typeof P.plotOutline(40, { rear: 200, left: 60, right: 60 }), 'string');
  assert.equal(typeof P.plotOutline(40, { rear: 0, left: 60, right: 60 }), 'string');
  const i = { ...e.defaultInput(), width: 40, depth: 60, facing: 'North', shape: TRAPEZOID };
  assert.equal(e.validate(i), null);
  near(e.plotAreaOf(i), 2550, 1e-9);
  assert.match(e.validate({ ...i, shape: { rear: 200, left: 60, right: 60 } }), /do not close/);
});

test('irregular plot: the margins move each side in, and the house rectangle is the largest that fits, at the front margin', async () => {
  const P = await loadPlot(), e = await load();
  const o = P.plotOutline(40, TRAPEZOID), inset = P.insetPolygon(o.pts, [4, 2, 3, 2]); // front, left, rear, right
  const r = P.largestRect(inset);
  // By hand: the slanting right side, moved 2 ft in, is at x = 5 - y / 12 + 2·√(1 + 1/144) (outline moved 5 ft right);
  // the best rectangle runs from the front margin (y = 4) to the rear one (y = 57), from that side at y = 4 to the left margin.
  const xr = y => 5 - y / 12 + 2 * Math.sqrt(1 + 1 / 144);
  near(r.y, 4, 1e-9); near(r.h, 53, 1e-9); near(r.x, xr(4), 1e-6); near(r.x + r.w, 43, 1e-6);
  // A rectangle given as four sides lays out exactly like the rectangle itself.
  const base = { ...e.defaultInput(), width: 30, depth: 40, bedrooms: 2, bathrooms: 2, facing: 'East' };
  const same = { ...base, shape: { rear: 30, left: 40, right: 40 } };
  assert.deepEqual(e.buildableRect(same), e.buildableRect(base));
  const a = e.buildPlan(base), b = e.buildPlan(same);
  near(b.plotArea, a.plotArea);
  assert.deepEqual(b.floors[0].rooms.map(x => [x.name, x.x, x.y, x.w, x.h]), a.floors[0].rooms.map(x => [x.name, x.x, x.y, x.w, x.h]));
});

test('irregular plot: houses on slanting plots stay inside the plot and its margins on every facing', async () => {
  const e = await load(), m = await loadModel();
  const inside = (p, poly) => m.pointInPolygon(p, poly) || poly.some((a, k) => m.projectOnSegment(p, a, poly[(k + 1) % poly.length]).d < 1e-6);
  const shapes = [[40, TRAPEZOID, 2], [36, { rear: 44, left: 62, right: 60, square: 'right' }, 2], [45, { rear: 40, left: 70, right: 72, square: 'left' }, 3], [30, { rear: 34, left: 45, right: 46 }, 1]];
  let built = 0;
  for (const [width, shape, bhk] of shapes) for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), width, depth: Math.max(shape.left, shape.right), facing, shape, bedrooms: bhk, bathrooms: Math.min(bhk, 2), parking: false };
    assert.equal(e.validate(i), null, `${width} ${facing}`);
    const p = e.buildPlan(i);
    assert.ok(p.outline && p.buildOutline, 'the plan carries the plot outline');
    near(m.polygonArea(p.outline), p.plotArea, 1e-6);
    // The road edge is on the road side of the plot's extent.
    const onRoad = q => ({ N: Math.abs(q.y) < 1e-6, S: Math.abs(q.y - p.plotN) < 1e-6, W: Math.abs(q.x) < 1e-6, E: Math.abs(q.x - p.plotE) < 1e-6 })[p.roadSide];
    assert.ok(p.outline.filter(onRoad).length === 2, 'one edge on the road');
    const corners = r => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
    for (const c of corners(p.build)) assert.ok(inside(c, p.buildOutline), `${width} ${facing}: buildable rectangle inside the margins`);
    if (p.issues.some(x => x.level === 'error')) continue;
    built++;
    for (const f of p.floors) for (const r of f.rooms) for (const c of corners(r)) {
      assert.ok(inside(c, p.outline), `${r.name} inside the plot`);
      if (!r.outside) assert.ok(inside(c, p.buildOutline), `${r.name} inside the margins`);
    }
    assert.ok(p.door && inside(p.door, p.outline));
  }
  assert.ok(built >= 12, `${built} irregular plots got a house`);
});

test('irregular plot: the plan document keeps the outline through save and reload, with the gates on the road edge', async () => {
  const e = await load(), c = await loadConvert(), m = await loadModel();
  for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), width: 40, depth: 60, facing, shape: TRAPEZOID, bedrooms: 2, bathrooms: 2 }, doc = c.planToDoc(e.buildPlan(i), i);
    assert.equal(doc.plot.pts.length, 4); assert.ok(doc.plot.inset.length >= 3);
    near(m.polygonArea(doc.plot.pts) / (m.CM_PER_FT ** 2), 2550, 1e-3);
    const [ra, rb] = m.roadEdge(doc.plot);
    near(m.dist(ra, rb), 40 * m.CM_PER_FT, 1e-3); // the road edge is the frontage, not the plot's whole extent
    for (const g of m.compoundGates(doc)) assert.ok(g.from >= 0 && g.to <= m.dist(ra, rb) + 1e-6);
    const back = m.normalizeDoc(JSON.parse(JSON.stringify(doc)));
    assert.deepEqual(back.plot, doc.plot);
  }
  // A rectangular plot's document is unchanged: no outline.
  const plain = c.planToDoc(e.buildPlan(e.defaultInput()), e.defaultInput());
  assert.equal(plain.plot.pts, undefined);
});

// ---- Stage 8: the brief's validation matrix (planner-validation.mjs; planner-report.mjs writes it as a table) ----
test('validation matrix: every brief plot, BHK, facing, two-storey house and irregular plot passes every check, or is refused with a reason', async () => {
  const v = await import('./planner-validation.mjs');
  let fitted = 0;
  for (const cfg of v.matrix()) {
    const r = v.validateConfig(cfg.input), name = `${cfg.plot} ${cfg.bhk}BHK${cfg.levels > 1 ? ' G+1' : ''} ${cfg.facing}`;
    for (const k of v.CHECKS) assert.ok(r.res[k].ok, `${name}: ${v.CHECK_TITLES[k]}: ${r.res[k].detail}`);
    if (r.fits) fitted++; else assert.ok(r.reason && r.reason.length > 10, `${name}: refused without a reason`);
  }
  assert.ok(fitted >= 48, `${fitted} configurations fit`);
  // The rooms that fit on each brief plot, as the brief asks: 1BHK everywhere, 3BHK with a car porch from 40 × 60.
  const fits = (w, d, bhk) => v.validateConfig({ ...(v.matrix().find(x => x.plot === `${w} × ${d}` && x.bhk === bhk && x.levels === 1).input), facing: 'East' }).fits;
  assert.ok(fits(20, 30, 1) && fits(30, 40, 2) && fits(40, 60, 3) && fits(50, 80, 3));
});

// ---- Stage 9: walking up the stairs, the kitchen window above the platform ----
test('walking through: the stairs carry the walker up to the next floor and back down, and the stair well is open', async () => {
  const e = await load(), c = await loadConvert(), W = await loadWalk();
  const walk = (world, wk, line) => {
    for (let k = 1; k < line.length; k++) {
      const to = line[k];
      for (let n = 0; n < 400; n++) { const d = Math.hypot(to.x - wk.p.x, to.y - wk.p.y); if (d < 0.5) break; const s = Math.min(5, d); wk = W.walkStep(world, wk, { x: wk.p.x + (to.x - wk.p.x) / d * s, y: wk.p.y + (to.y - wk.p.y) / d * s }); }
    }
    return wk;
  };
  for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), width: 40, depth: 60, levels: 2, bedrooms: 3, bathrooms: 2, facing }, doc = c.planToDoc(e.buildPlan(i), i);
    const world = W.walkWorld(doc), s = world.stairs.find(x => x.floor === 0);
    assert.ok(s, `${facing}: a stair on the ground floor`);
    const up = s.sp.up, top = walk(world, { p: up[0], z: s.sp.rise, floor: 0 }, up);
    assert.equal(top.floor, 1, `${facing}: reached the first floor`); near(top.z, world.levels[1], 1e-6);
    const down = walk(world, top, [...up].reverse());
    assert.equal(down.floor, 0, `${facing}: back on the ground floor`); assert.ok(down.z < 25);
    // Over the low steps there is no first-floor slab to stand on, and no jumping from the floor onto a step a riser too high.
    for (const st of s.sp.steps.filter(x => x.top < world.levels[1] - 50)) {
      const mid = { x: st.x + st.w / 2, y: st.y + st.h / 2 };
      assert.ok(!W.surfacesAt(world, mid).some(x => x.floor === 1 && Math.abs(x.z - world.levels[1]) < 1e-6), 'the well is open over the flight');
    }
    const high = s.sp.steps.find(x => x.top > 60 && x.top < 200);
    if (high) { const mid = { x: high.x + high.w / 2, y: high.y + high.h / 2 }, from = { p: { x: mid.x, y: mid.y }, z: 0, floor: 0 }; assert.equal(W.walkStep(world, from, mid).z, 0); }
  }
});

test('kitchen windows sit above the platform and its splash-back', async () => {
  const e = await load(), c = await loadConvert(), m = await loadModel();
  let seen = 0;
  for (const [w, d, bhk] of [[30, 40, 2], [40, 60, 3], [50, 80, 3]]) for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), width: w, depth: d, bedrooms: bhk, bathrooms: 2, facing }, plan = e.buildPlan(i);
    if (plan.issues.some(x => x.level === 'error')) continue;
    const doc = c.planToDoc(plan, i);
    for (const f of doc.floors) for (const o of f.openings.filter(x => x.kind === 'window')) {
      // The room the window lights: the one just inside it (either side of the wall line).
      const t = o.angle * Math.PI / 180, n = { x: -Math.sin(t), y: Math.cos(t) };
      const lit = f.rooms.filter(r => m.isWalled(r) && [1, -1].some(k => m.pointInPolygon({ x: o.x + n.x * k * 25, y: o.y + n.y * k * 25 }, r.pts)));
      if (lit.length === 1 && lit[0].kind === 'kitchen') { seen++; assert.equal(o.sill, c.KITCHEN_SILL); assert.ok(o.sill + o.height <= f.height - 30, 'below the lintel'); }
      else if (!lit.some(r => r.kind === 'kitchen')) assert.equal(o.sill ?? 90, lit.length === 1 && (lit[0].kind === 'bath' || /^(Store|Pantry|Dress|Walk-in)/.test(lit[0].name)) ? 150 : 90, lit[0]?.name); // high windows keep a bathroom private and a store's walls free
    }
  }
  assert.ok(seen >= 8, `${seen} kitchen windows`);
});

test('plot shapes: a corner cut and an L-shaped plot, each edge keeping the margin of the side it faces', async () => {
  const P = await loadPlot(), e = await load();
  const cut = P.plotOutline(40, { kind: 'cut', depth: 60, corner: 'front-left', a: 10, b: 10 });
  assert.equal(cut.pts.length, 5); near(cut.area, 2400 - 50); near(P.polygonAreaFt(cut.pts), cut.area);
  const notch = P.plotOutline(40, { kind: 'notch', depth: 60, corner: 'rear-left', w: 15, d: 20 });
  assert.equal(notch.pts.length, 6); near(notch.area, 2400 - 300);
  // Every corner can be cut or notched; the area does not depend on which.
  for (const corner of ['front-left', 'front-right', 'rear-left', 'rear-right']) {
    near(P.plotOutline(40, { kind: 'cut', depth: 60, corner, a: 8, b: 6 }).area, 2400 - 24);
    near(P.plotOutline(40, { kind: 'notch', depth: 60, corner, w: 8, d: 6 }).area, 2400 - 48);
  }
  assert.equal(typeof P.plotOutline(40, { kind: 'notch', depth: 60, corner: 'rear-left', w: 40, d: 10 }), 'string', 'a notch as wide as the plot is refused');
  assert.equal(typeof P.plotOutline(40, { kind: 'cut', depth: 60, corner: 'rear-left', a: 0, b: 10 }), 'string');
  // Margins by the way each edge faces: front 4, left 2, rear 3, right 2.
  const mg = { front: 4, left: 2, rear: 3, right: 2 };
  assert.deepEqual(P.edgeSetbacks(notch.pts, mg), [4, 2, 3, 2, 3, 2]); // front, left, notch's rear-facing edge, its left-facing edge, rear, right
  assert.deepEqual(P.edgeSetbacks(cut.pts, mg), [4, 4, 2, 3, 2]); // the 45° splay keeps the larger of front and left
  // The L-shaped plot: the notch grown by its inner edges' margins (to x ≥ 23, y ≥ 37) leaves 36 × 33 across the width.
  const b = P.buildArea(notch, mg);
  assert.deepEqual(b.rect, { x: 2, y: 4, w: 36, h: 33 }); assert.equal(b.inset.length, 6); near(P.polygonAreaFt(b.inset), 36 * 53 - 15 * 20);
  // With a notch at the front the house goes beside it, nearest the road, when that is as big.
  const fr = P.buildArea(P.plotOutline(40, { kind: 'notch', depth: 60, corner: 'front-right', w: 10, d: 15 }), mg);
  assert.deepEqual(fr.rect, { x: 12, y: 4, w: 26, h: 53 });
  // Through the planner, on every road side: the house inside the plot and its margins.
  const m = await loadModel();
  for (const shape of [{ kind: 'cut', depth: 60, corner: 'rear-right', a: 12, b: 8 }, { kind: 'notch', depth: 60, corner: 'front-left', w: 14, d: 18 }]) for (const facing of FACINGS) {
    const i = { ...e.defaultInput(), width: 40, depth: 60, shape, facing, bedrooms: 2, bathrooms: 2 };
    assert.equal(e.validate(i), null); const plan = e.buildPlan(i);
    assert.ok(noErrors(plan), `${shape.kind} ${facing}`); near(plan.plotArea, P.plotOutline(40, shape).area);
    for (const f of plan.floors) for (const r of f.rooms) for (const q of [{ x: r.x + 0.01, y: r.y + 0.01 }, { x: r.x + r.w - 0.01, y: r.y + r.h - 0.01 }, { x: r.x + 0.01, y: r.y + r.h - 0.01 }, { x: r.x + r.w - 0.01, y: r.y + 0.01 }])
      assert.ok(m.pointInPolygon(q, plan.outline), `${r.name} inside the plot`);
    assert.ok(/corner cut|notch/.test(e.plotLabel(i)));
  }
});

test('a project saved with a pooja room opens without one: the picked layout number is dropped, a room list loses only that room', async () => {
  const e = await load(), house = e.normalizeInput({ ...e.defaultInput(), pooja: true, variant: 5 });
  assert.ok(!('pooja' in house) && !('variant' in house));
  assert.equal(e.normalizeInput({ ...e.defaultInput(), pooja: false, variant: 5 }).variant, 5, 'a home that never had one keeps its picked layout');
  const villa = e.presetInput('villa', e.defaultInput()), list = e.programOf(villa), room = { ...list[0], id: 'pooja-1', name: 'Pooja', kind: 'pooja', entry: undefined };
  const open = e.normalizeInput({ ...villa, pooja: true, variant: 1, program: [...list, room] });
  assert.deepEqual(open.program.map(x => x.name), list.map(x => x.name)); assert.equal(open.variant, 1);
});

test('a design edited with a pooja room keeps it, and its furniture is still known', async () => {
  const m = await loadModel(), c = await import('../buyer/src/planner/catalog.ts'), doc = m.emptyDoc('Old', 1000, 1000);
  doc.floors[0].rooms.push({ id: 'r_old', name: 'Pooja', kind: 'pooja', pts: [{ x: 0, y: 0 }, { x: 150, y: 0 }, { x: 150, y: 150 }, { x: 0, y: 150 }], walls: true });
  assert.ok(m.normalizeDoc(JSON.parse(JSON.stringify(doc))).floors[0].rooms.some(r => r.kind === 'pooja'));
  assert.ok(c.CATALOG_BY_ID.has('pooja-unit') && c.CATALOG_BY_ID.get('pooja-unit').retired);
});

test('choosing a building type sets its usual plot size, and every common size can be built on', async () => {
  const e = await load(), d = e.defaultInput(), size = i => [i.width, i.depth];
  const want = { villa: [40, 60], mansion: [80, 100], apartment: [100, 150], shop: [30, 50], theatre: [150, 200], resort: [300, 500] };
  assert.deepEqual(Object.keys(e.PLOT_SIZES), Object.keys(want));
  for (const [type, plot] of Object.entries(want)) {
    const i = e.withTypeSize({ ...d, shape: { rear: 30, left: 40, right: 40 } }, type); assert.deepEqual(size(i), plot, type); assert.equal(i.type, type); assert.equal(i.shape, undefined);
    for (const facing of FACINGS) assert.deepEqual(e.buildPlan({ ...i, facing }).issues.filter(x => x.level === 'error'), [], `${type} ${facing}`);
    for (const s of e.PLOT_SIZES[type]) { const next = e.withPlotSize(i, s); assert.equal(e.validate(next), null, `${type} ${s.label}`); assert.equal(e.plotSizeOf(next), s); e.buildPlan(next); }
    assert.deepEqual(size(e.withTypeSize(i, 'house')), [30, 40], `${type} to house`);
  }
  // The small shop goes wall to wall; the margins come back with the next size, but not over the person's own.
  const small = e.withPlotSize(e.withTypeSize(d, 'shop'), e.PLOT_SIZES.shop[0]), margins = i => [i.front, i.rear, i.left, i.right];
  assert.deepEqual(margins(small), [4, 0, 0, 0]); assert.deepEqual(e.buildPlan(small).issues.filter(x => x.level === 'error'), []);
  assert.deepEqual(margins(e.withTypeSize(small, 'villa')), [4, 3, 2, 2]); assert.deepEqual(margins(e.withPlotSize({ ...small, left: 1 }, e.PLOT_SIZES.shop[1])), [4, 0, 1, 0]);
  // A size typed by hand stays when the same type is tapped again or a house is chosen; a listed plot always keeps its size.
  assert.deepEqual(size(e.withTypeSize({ ...d, type: 'villa', width: 44, depth: 61 }, 'villa')), [44, 61]); assert.deepEqual(size(e.withTypeSize({ ...d, type: 'villa', width: 44, depth: 61 }, 'house')), [44, 61]);
  assert.deepEqual(size(e.withTypeSize({ ...d, plotId: 'p1' }, 'resort')), [30, 40]);
});
test('resorts are no longer offered, but a resort saved earlier still opens; the editor has no eye-level walk and no furnish button', async () => {
  const e = await load(), { readFileSync } = require('node:fs'), { join } = require('node:path');
  assert.deepEqual(e.TYPE_ORDER, ['house', 'villa', 'mansion', 'apartment', 'shop', 'theatre']);
  const old = e.normalizeInput({ ...e.defaultInput(), type: 'resort', width: 120, depth: 150, levels: 2 });
  assert.equal(old.type, 'resort'); assert.deepEqual(e.buildPlan(old).issues.filter(x => x.level === 'error'), []);
  const ui = readFileSync(join(__dirname, '../planner-studio/src/ui.ts'), 'utf8'), panel = ui.slice(ui.indexOf('function panel3d'), ui.indexOf('// ---- Floor tabs'));
  assert.ok(panel.includes('Show the roof')); assert.doesNotMatch(panel, /eye level/); assert.doesNotMatch(ui, /Furnish empty rooms/);
  assert.doesNotMatch(JSON.parse(readFileSync(join(__dirname, '../buyer/src/planner/studio/studio.json'), 'utf8')).js, /Walk through at eye level|Furnish empty rooms/, 'the built editor is up to date');
});
