// The OR-Tools solver in the Home Planner (buyer/src/planner/solver, backend/src/lib/layout-solver.ts): what is sent, what is accepted back, and that the
// planner's own layout stays whenever anything is wrong. A stand-in answers in place of Python, with the planner's own rectangles.
// Run from frontend/: npm run test:solver
require('./ts-resolve.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const P = '../buyer/src/planner/';
const load = async () => Object.assign({}, ...await Promise.all([`${P}engine.ts`, `${P}convert.ts`, `${P}validate.ts`, `${P}solver/request.ts`, `${P}solver/plan.ts`, `${P}solver/improve.ts`, `${P}solver/client.ts`, '../buyer/src/api-error.ts', '../../backend/src/lib/layout-solver.ts'].map(f => import(f))));
const clone = x => JSON.parse(JSON.stringify(x));
const house = (m, o = {}) => ({ ...m.defaultInput(), width: 40, depth: 60, parking: true, ...o });
const typed = (m, type, o = {}) => ({ ...m.withTypeSize({ ...m.defaultInput(), width: 40, depth: 60 }, type), type, ...o });

// A layout of the planner as the solver would answer it.
function asAnswer(m, asked, plan) {
  const rooms = m.roomsIn(asked, plan), id = new Map([...rooms].map(([k, r]) => [r.id, k])), start = m.startFrom(asked, plan).start;
  const floors = plan.floors.map((f, floor) => {
    const inside = f.rooms.filter(r => !r.outside), out = { floor, rooms: [], extras: [], doors: f.doors.filter(d => !d.exit).map(d => ({ from: d.from === null ? null : id.get(d.from) ?? d.from, to: id.get(d.room) ?? d.room })) };
    inside.forEach((r, k) => { const { role, x, y, w, h } = start.floors[floor][k]; if (role === 'room') out.rooms.push({ id: id.get(r.id), x, y, w, h }); else out.extras.push({ id: r.id, role, x, y, w, h }); });
    return out;
  });
  const door = plan.floors[0].doors.find(d => d.entry), flat = plan.roadSide === 'N' || plan.roadSide === 'S';
  return { status: 'feasible', relaxed: [], ms: 1, footprint: { ...plan.shell }, entry: flat ? door.x : door.y, floors };
}
const answering = answer => ({ solve: async () => answer });
// A home whose present layout is not the planner's best one for the solver's wishes, with a better arrangement of the planner as the "solver's" answer.
function pair(m) {
  for (const facing of ['East', 'North', 'South', 'West']) for (const levels of [1, 2]) {
    const input = house(m, { facing, levels }), ids = m.arrangementIds(input, 40), plans = ids.map(variant => ({ input: { ...input, variant }, plan: m.buildPlan({ ...input, variant }) }));
    for (const low of plans) {
      const asked = m.askedOf(low.input, low.plan);
      if (!asked.ok) continue;
      const score = p => { const r = m.roomsIn(asked, p); return r ? m.ratePlan(asked.request, p, r).score : -1; }, now = score(low.plan);
      for (const high of plans) if (score(high.plan) > now + 1 && m.startFrom(asked, high.plan)) { const answer = asAnswer(m, asked, high.plan); if (m.acceptLayout(asked, m.readAnswer(answer), low.input)) return { ...low, asked, answer }; }
    }
  }
  assert.fail('no pair of layouts to test with');
}

test('the solver is asked for houses, villas and mansions; every other building stays with the planner', async () => {
  const m = await load(), ask = i => m.askedOf(i, m.buildPlan(i));
  for (const type of ['apartment', 'shop', 'theatre', 'resort']) { const i = typed(m, type); assert.deepEqual(ask(i), { ok: false, reason: 'type' }, type); assert.equal(m.solverPlans(i), false); assert.ok(m.buildPlan(i).floors.length, `${type}: still laid out by the planner`); }
  for (const i of [house(m), house(m, { levels: 2, bedrooms: 3, bathrooms: 3 }), typed(m, 'villa', { levels: 1 }), typed(m, 'mansion', { levels: 1, parking: false })]) {
    const a = ask(i), plan = m.buildPlan(i);
    assert.ok(a.ok, `${i.type} ${i.levels}: ${a.reason}`);
    assert.deepEqual(a.request.buildable, plan.build); assert.equal(a.request.roadSide, plan.roadSide); assert.equal(a.request.floors, i.levels);
    assert.ok(a.request.rooms.every(r => r.minWidth <= r.target.width + 0.01 && r.minArea <= r.target.width * r.target.length + 0.5), 'no wish is below the smallest size');
  }
  const big = ask(typed(m, 'mansion', { levels: 2, parking: true }));
  assert.ok(big.ok, big.reason); assert.equal(big.request.parking.cars, 2, 'a garage for two is never made smaller'); assert.ok(big.request.lift, 'the lift is asked for');
  assert.ok(ask(typed(m, 'villa', { levels: 3, bedrooms: 5, bathrooms: 5 })).ok, 'three floors');
  assert.equal(ask(typed(m, 'villa', { levels: 1, arch: 'traditional' })).reason, 'rooms', 'a courtyard');
});

test('a better answer becomes a plan, an editable document and a saved project, and goes when the plot changes', async () => {
  const m = await load(), { input, plan, answer } = pair(m), before = clone(input), got = await m.improveLayout(input, plan, plan, answering(m.readAnswer(answer)));
  assert.ok(got.ok, got.reason); assert.deepEqual(input, before, 'the design itself is not changed');
  assert.ok(!got.now || got.next.score > got.now.score);
  const again = m.normalizeInput(clone(got.input)), opened = m.solvedPlan(again);
  assert.deepEqual(clone(opened), clone(got.plan), 'the same plan after saving and opening');
  const doc = m.planToDoc(opened, again);
  assert.equal(doc.kind, 'ismart-house-plan'); assert.equal(doc.floors.length, plan.floors.length); assert.deepEqual(m.validateDoc(doc).filter(f => f.level === 'error'), []);
  assert.ok(doc.floors.every(f => f.rooms.length && f.openings.length && f.items.length), 'rooms, doors and furniture on every floor');
  for (const change of [{ width: 41 }, { facing: input.facing === 'East' ? 'West' : 'East' }, { front: input.front + 1 }, { bedrooms: 3 }, { variant: 99999 }]) assert.equal(m.solvedPlan({ ...again, ...change }), null, JSON.stringify(change));
  assert.ok(m.solvedPlan({ ...again, quality: 'premium', name: 'Other' }), 'the budget and the name do not matter');
});

test('whatever goes wrong, the planner’s layout stays', async () => {
  const m = await load(), { input, plan, answer } = pair(m), ask = solver => m.improveLayout(input, plan, plan, solver);
  for (const status of ['timeout', 'busy', 'unavailable', 'error']) assert.equal((await ask(answering({ status }))).reason, status);
  assert.deepEqual(await ask(answering({ status: 'infeasible', conflicts: ['x'] })), { ok: false, reason: 'infeasible', details: ['x'] });
  const post = f => m.serverSolver(async () => f());
  assert.equal((await ask(post(() => { throw new Error('offline'); }))).reason, 'unavailable');
  assert.equal((await ask(post(() => { throw new m.ApiError('off', 503, { status: 'unavailable' }); }))).reason, 'unavailable');
  for (const junk of [null, 'x', {}, { status: 'feasible' }, { ...answer, floors: [{}] }, { ...answer, footprint: { x: NaN, y: 0, w: 1, h: 1 } }]) assert.equal((await ask(post(() => junk))).reason, 'error');
  assert.equal((await ask(post(() => ({ ...answer, relaxed: ['strict Vastu'] })))).reason, 'infeasible', 'a rule given up is not an answer');
  // Broken layouts: each is refused, whatever the solver says of it.
  const spoil = f => { const a = clone(answer); f(a); return post(() => a); }, first = a => a.floors[0].rooms[0];
  for (const [name, f] of Object.entries({
    'a room outside the margins': a => { first(a).x -= 30; }, 'a room over another': a => { first(a).w += 4; first(a).h += 4; }, 'a room that is too small': a => { first(a).w = 3; }, 'a missing room': a => { a.floors[0].rooms.shift(); },
    'no main door': a => { a.floors[0].doors = a.floors[0].doors.filter(d => d.from !== null); }, 'a room without a door': a => { a.floors[0].doors = a.floors[0].doors.filter(d => d.to !== first(a).id); }, 'an unknown room': a => { first(a).id = 'nobody'; },
    'no car porch': a => { a.floors[0].extras = a.floors[0].extras.filter(r => r.role !== 'porch'); },
  })) assert.equal((await ask(spoil(f))).reason, 'unsound', name);
});

test('a saved layout that was tampered with is never drawn', async () => {
  const m = await load(), { input, plan, answer } = pair(m), got = await m.improveLayout(input, plan, plan, answering(m.readAnswer(answer)));
  const bad = clone(got.input); bad.solved.layout.floors[0].rooms[0].w += 5;
  assert.equal(m.solvedPlan(m.normalizeInput(bad)), null);
  for (const solved of [5, {}, { version: 1 }, { ...clone(got.input.solved), layout: { floors: [] } }]) assert.ok(!('solved' in m.normalizeInput({ ...clone(input), solved })));
});

test('the server takes only sound requests and passes on only what it knows', async () => {
  const m = await load(), input = house(m, { levels: 2 }), plan = m.buildPlan(input), asked = m.askedOf(input, plan), body = clone({ request: { ...asked.request, minAligned: 0, repair: true }, starts: m.startsFor(asked, input, plan, () => 0) });
  const good = m.checkSolveBody(body);
  assert.ok(good.ok, good.problem); assert.ok(!('minAligned' in good.request) && !('repair' in good.request)); assert.ok(good.starts.length); assert.equal(good.request.rooms.length, asked.request.rooms.length);
  const wrong = (f, problem) => { const b = clone(body); f(b); const r = m.checkSolveBody(b); assert.equal(r.ok, false, problem); assert.equal(r.problem, problem); };
  wrong(b => { b.request.rooms[0].minArea = 5; }, 'room size'); wrong(b => { b.request.rooms[0].type = 'pooja'; }, 'room type'); wrong(b => { b.request.rooms[1].id = b.request.rooms[0].id; }, 'room id'); wrong(b => { b.request.rooms[0].id = '../x'; }, 'room id');
  wrong(b => { b.request.floors = 9; }, 'floors'); wrong(b => { b.request.buildable.w = 1e9; }, 'buildable'); wrong(b => { b.request.parking.cars = 3; }, 'parking'); wrong(b => { b.starts = Array(9).fill(b.starts[0]); }, 'starts'); wrong(b => { delete b.request.stairs; }, 'stairs');
  wrong(b => { b.request.lift = { minWidth: 2, minArea: 4 }; }, 'lift'); wrong(b => { b.request.rooms.find(r => r.type !== 'store').door = 'bedroom'; }, 'room door');
  for (const junk of [null, [], 'x', {}]) assert.equal(m.checkSolveBody(junk).ok, false);
});

test('the server says it has no solver when it is switched off, and in production unless it is switched on', async () => {
  const m = await load(), old = { on: process.env.LAYOUT_SOLVER_ENABLED, env: process.env.NODE_ENV }, set = (k, v) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  try {
    set('LAYOUT_SOLVER_ENABLED', 'false'); assert.equal(m.solverOn(), false); assert.deepEqual(await m.layoutService.solve({}), { status: 'unavailable' });
    set('LAYOUT_SOLVER_ENABLED', undefined); set('NODE_ENV', 'production'); assert.equal(m.solverOn(), false);
  } finally { set('LAYOUT_SOLVER_ENABLED', old.on); set('NODE_ENV', old.env); }
});

test('homes of several floors: no room is sent standing over an open terrace, and every start has the rooms at their own sizes', async () => {
  const m = await load(), over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.1;
  for (const input of [typed(m, 'villa', { levels: 2, bedrooms: 4, bathrooms: 4, parking: true }), { ...typed(m, 'villa', { levels: 3, bedrooms: 6, bathrooms: 6, parking: true }), width: 50, depth: 80 }, typed(m, 'mansion', { levels: 2, bedrooms: 5, bathrooms: 5, parking: false }), typed(m, 'mansion', { levels: 3, bedrooms: 6, bathrooms: 6, parking: false })]) {
    const plan = m.buildPlan(input), before = clone(plan), asked = m.askedOf(input, plan), label = `${input.type} ${input.levels}`;
    assert.ok(asked.ok, label); assert.deepEqual(clone(plan), before, 'the plan on the screen is not changed');
    const starts = m.startsFor(asked, input, plan, () => 0); assert.ok(starts.length, label);
    for (const { start } of starts) {
      assert.deepEqual(start.floors.flat().filter(r => r.role === 'room').map(r => r.id).sort(), asked.request.rooms.map(r => r.id).sort(), `${label}: every room once`);
      for (let f = 1; f < start.floors.length; f++) for (const r of start.floors[f]) if (r.role !== 'yard') assert.ok(!start.floors[f - 1].some(y => y.role === 'yard' && over(r, y)), `${label}: ${r.id ?? r.role} over a terrace`);
      for (const role of ['stairs', 'lift']) { const at = start.floors.map(f => f.filter(r => r.role === role)); assert.ok(at.every(l => l.length === at[0].length && JSON.stringify(l) === JSON.stringify(at[0])), `${label}: one ${role} through all floors`); }
    }
    const pantry = asked.request.rooms.find(r => r.name === 'Pantry'), store = asked.request.rooms.find(r => r.name === 'Store' && r.floor === pantry?.floor);
    if (pantry && store) { const at = id => starts[0].start.floors[0].find(r => r.id === id), drawn = asked.rooms.get(pantry.id); assert.ok(Math.abs(at(pantry.id).w - drawn.w) < 0.1 && Math.abs(at(pantry.id).h - drawn.h) < 0.1, `${label}: the pantry is not the store`); }
  }
});

test('a mansion with a lift and a garage for two is drawn, saved and opened; a lift or a garage that is wrong is refused', async () => {
  const m = await load(), input = typed(m, 'mansion', { levels: 2, bedrooms: 5, bathrooms: 5, parking: false }), plan = m.buildPlan(input), asked = m.askedOf(input, plan), answer = m.readAnswer(asAnswer(m, asked, plan)), made = m.acceptLayout(asked, answer, input);
  assert.ok(made, 'the planner’s own mansion passes every check');
  assert.ok(made.plan.floors.every(f => f.rooms.filter(r => r.kind === 'lift').length === 1)); assert.deepEqual(m.validateDoc(m.planToDoc(made.plan, input)).filter(f => f.level === 'error'), []);
  const off = clone(answer); off.floors[1].extras.find(r => r.role === 'lift').h -= 1; assert.equal(m.acceptLayout(asked, off, input), null, 'a shaft that is not over itself');
  const two = { ...asked, request: { ...asked.request, parking: { cars: 2 } } }; assert.equal(m.acceptLayout(two, answer, input), null, 'no garage');
});
