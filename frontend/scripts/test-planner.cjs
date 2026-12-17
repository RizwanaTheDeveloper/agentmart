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
        assert.ok(r.x >= p.build.x - 1e-6 && r.y >= p.build.y - 1e-6 && r.x + r.w <= p.build.x + p.build.w + 1e-6 && r.y + r.h <= p.build.y + p.build.h + 1e-6, `${tag}: ${r.name} outside the buildable area`);
        assert.ok(r.inner.x >= r.x && r.inner.y >= r.y && r.inner.x + r.inner.w <= r.x + r.w + 1e-9 && r.inner.y + r.inner.h <= r.y + r.h + 1e-9, `${tag}: ${r.name} clear size exceeds its cell`);
        near(r.area, r.inner.w * r.inner.h); // room area is width × length of the clear rectangle
        gross += r.w * r.h; clear += r.area;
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

test('wall thickness: a clear room is the cell minus half the wall on each shared side and a full wall on external sides', async () => {
  const e = await load(), p = e.buildPlan(e.defaultInput()), c = e.PLAN_CONFIG;
  const master = p.floors[0].rooms.find(r => r.name === 'Main bedroom'); // south-west corner: external walls on the west and south
  near(master.inner.x - master.x, c.extWall); near(master.inner.y + master.inner.h, master.y + master.h - c.extWall);
  near(master.x + master.w - (master.inner.x + master.inner.w), c.intWall / 2); near(master.inner.y - master.y, c.intWall / 2);
});

test('every room has a door path from the entry and every external room has a window', async () => {
  const e = await load();
  for (const facing of FACINGS) for (const levels of [1, 3]) {
    const p = e.buildPlan({ ...e.defaultInput(), facing, levels, width: 40, depth: 60 });
    assert.equal(p.issues.filter(x => x.level === 'error').length, 0, `${facing}: ${p.issues.map(x => x.message).join(' | ')}`);
    for (const f of p.floors) {
      const reached = new Set(f.doors.map(d => d.room));
      // Every room has a door; upstairs the hub room that the others open from is the only one without its own.
      const without = f.rooms.filter(r => !reached.has(r.id));
      assert.ok(without.length <= (f === p.floors[0] ? 0 : 1), `${facing} ${f.label}: no door into ${without.map(r => r.name)}`);
      const ids = new Set(f.rooms.map(r => r.id));
      for (const d of f.doors) { assert.ok(ids.has(d.room)); if (d.from) assert.ok(ids.has(d.from)); assert.ok(d.width >= 2.5 && d.width <= 3.5); }
      // No room is reached only through a bedroom, bathroom or the kitchen, except its own attached bath / utility.
      const byId = new Map(f.rooms.map(r => [r.id, r]));
      for (const d of f.doors) if (d.from) { const from = byId.get(d.from), to = byId.get(d.room); if (!(from.kind === 'open' || from.kind === 'living' || from.kind === 'stairs' || from.name.startsWith('Foyer'))) assert.ok(from.kind === 'bed' && to.kind === 'bath' || /^(Utility|Linen)/.test(to.name), `${from.name} -> ${to.name}`); }
      for (const w of f.windows) if (w.type === 'window') {
        const room = byId.get(w.room), onWall = w.wall === 'h' ? (Math.abs(w.y - p.build.y) < 1e-6 || Math.abs(w.y - (p.build.y + p.build.h)) < 1e-6) : (Math.abs(w.x - p.build.x) < 1e-6 || Math.abs(w.x - (p.build.x + p.build.w)) < 1e-6);
        assert.ok(onWall, 'windows sit on external walls only');
        const along = w.wall === 'h' ? [w.x - w.width / 2, w.x + w.width / 2, room.x, room.x + room.w] : [w.y - w.width / 2, w.y + w.width / 2, room.y, room.y + room.h];
        assert.ok(along[0] >= along[2] - 1e-6 && along[1] <= along[3] + 1e-6, 'window stays inside its room');
      }
      for (const r of f.rooms) if (r.kind !== 'open' && !f.doors.some(d => d.entry && d.room === r.id)) assert.ok(f.windows.some(w => w.room === r.id), `${facing} ${f.label}: ${r.name} has no window or vent`);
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

test('open-living style enlarges the central open cell without moving rooms out of their compass zones', async () => {
  const e = await load(), i = { ...e.defaultInput(), width: 40, depth: 60 };
  const a = e.buildPlan({ ...i, style: 'balanced' }), b = e.buildPlan({ ...i, style: 'open' });
  const centre = p => p.floors[0].rooms.find(r => r.kind === 'open');
  assert.ok(centre(b).w * centre(b).h > centre(a).w * centre(a).h);
  for (const p of [a, b]) assert.equal(p.floors[0].rooms.find(r => r.kind === 'kitchen').vz, 'SE');
});

test('multiple floors: separate plans, stacked stairs, independent areas and Vastu per floor', async () => {
  const e = await load(), p = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, levels: 3 });
  assert.deepEqual(p.floors.map(f => f.label), ['Ground', 'Floor 1', 'Floor 2']);
  const stairs = p.floors.map(f => f.rooms.find(r => r.kind === 'stairs'));
  assert.ok(stairs.every(s => s && s.x === stairs[0].x && s.y === stairs[0].y && s.w === stairs[0].w && s.h === stairs[0].h));
  near(p.grossBuiltUp, 3 * p.footprint);
  assert.ok(p.floors[1].rooms.every(r => r.kind !== 'kitchen')); // the kitchen is on the ground floor only
  assert.equal(p.checks.find(c => c.id === 'stairs').status, 'pass');
  assert.equal(p.checks.find(c => c.id === 'master').status, 'pass');
  assert.match(p.checks.find(c => c.id === 'master').detail, /Floor 2/); // main bedroom is checked on every floor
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
  const e = await load(), p = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, pooja: false });
  const by = id => p.checks.find(c => c.id === id);
  assert.equal(by('pooja').status, 'na'); assert.equal(by('stairs').status, 'na');
  assert.equal(by('kitchen').status, 'pass'); assert.equal(by('bath').status, 'pass'); assert.equal(by('centre').status, 'pass');
  assert.ok(p.checks.every(c => ['pass', 'warn', 'fail', 'na'].includes(c.status)));
  // The entrance check depends on the selected facing: the south-east entrance third is inauspicious for an east-facing plot.
  const south = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, facing: 'South' });
  assert.match(south.checks.find(c => c.id === 'entrance').detail, /south entry door/);
  const west = e.buildPlan({ ...e.defaultInput(), width: 40, depth: 60, facing: 'West' });
  assert.equal(west.checks.find(c => c.id === 'entrance').status, 'pass');
});

test('car parking needs a bay in the front margin and is flagged, not dropped, when it does not fit', async () => {
  const e = await load(), small = e.buildPlan({ ...e.defaultInput(), parking: true });
  assert.equal(small.parking.fits, false);
  assert.ok(small.issues.some(x => x.id === 'parking' && /15 ft/.test(x.message)));
  const big = e.buildPlan({ ...e.defaultInput(), parking: true, front: 16, width: 40, depth: 60 });
  assert.equal(big.parking.fits, true);
  // East-facing: the bay lies east of the building, inside the front margin and the plot.
  assert.ok(big.parking.x >= big.build.x + big.build.w - 1e-6 && big.parking.x + big.parking.w <= big.plotE + 1e-6);
  assert.ok(big.parking.y >= 0 && big.parking.y + big.parking.h <= big.plotN);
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
  const g3 = e.buildPlan({ ...i, levels: 3 }); near(e.estimate({ ...i, levels: 3 }, g3).construction, e.estimate(i, p).construction * 1.5, 1e-9);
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
  assert.equal(old.levels, 1); assert.equal(old.contingency, 8); assert.equal(old.utility, true);
  assert.equal(e.normalizeInput({ ...i, front: NaN }).front, 4);
});
