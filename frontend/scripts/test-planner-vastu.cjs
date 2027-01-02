// Vastu in the planner: compass directions, zones, rules, the score, every building type, and the PDF writer
// (buyer/src/planner/compass.ts, vastu-rules.ts, vastu.ts, pdf.ts).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const at = f => import(pathToFileURL(path.join(__dirname, '../buyer/src/planner', f)).href);
const load = async () => ({ k: await at('compass.ts'), r: await at('vastu-rules.ts'), v: await at('vastu.ts'), e: await at('engine.ts'), c: await at('convert.ts'), m: await at('model.ts'), p: await at('pdf.ts') });
const FACINGS = ['North', 'East', 'South', 'West'];
const box = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
// A 900 × 900 cm house of nine equal rooms, one in each zone; `kinds` says what stands where.
const nine = (kinds, extra = {}) => ({
  plot: { w: 1100, h: 1100, road: 'N' }, ...extra,
  floors: [{ name: 'Ground floor', height: 300, walls: [], ext: 23, int: 11.5, items: [], openings: [], labels: [], rooms: ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'].map((z, n) => { const [name, kind] = kinds[z] ?? [`Hall ${z}`, 'open']; return { id: z, name, kind, pts: box(100 + n % 3 * 300, 100 + Math.floor(n / 3) * 300, 300, 300) }; }) }],
});

test('directions: the four sides, the corners, and a turned plot', async () => {
  const { k } = await load();
  for (const [v, z] of [[[0, -1], 'N'], [[1, -1], 'NE'], [[1, 0], 'E'], [[1, 1], 'SE'], [[0, 1], 'S'], [[-1, 1], 'SW'], [[-1, 0], 'W'], [[-1, -1], 'NW']]) assert.equal(k.directionOf({ x: v[0], y: v[1] }), z);
  // True north turned 45° to the right of the page: the top of the page is then north-west.
  assert.equal(k.sideFaces('N', 45), 'NW'); assert.equal(k.sideFaces('N', -45), 'NE'); assert.equal(k.sideFaces('E', -45), 'SE'); assert.equal(k.sideFaces('E', 10), 'E');
  for (const north of [-45, -20, 0, 13, 45]) { const f = k.frameOf(box(0, 0, 600, 900), north), q = { x: 123, y: 456 }, back = k.fromCompass(k.toCompass(q, f), f); assert.ok(Math.hypot(back.x - q.x, back.y - q.y) < 1e-6); }
  assert.equal(k.cleanNorth(400), 45); assert.equal(k.cleanNorth('12'), 0); assert.equal(k.cleanNorth(NaN), 0);
});

test('zones: a room is shared out by the area it really covers', async () => {
  const { k } = await load(), f = k.frameOf(box(0, 0, 900, 900));
  assert.deepEqual(k.ZONES.map((z, n) => k.zoneShares(box(n % 3 * 300, Math.floor(n / 3) * 300, 300, 300), f)[0].zone), k.ZONES);
  const two = k.zoneShares(box(600, 200, 300, 300), f); // one third in the north-east, two thirds in the east
  assert.deepEqual(two.slice(0, 2).map(x => x.zone), ['E', 'NE']); assert.ok(Math.abs(two[0].share - 2 / 3) < 0.01 && Math.abs(two[1].share - 1 / 3) < 0.01);
  for (const north of [-45, -17, 30]) { const sum = k.zoneShares(box(200, 200, 400, 350), k.frameOf(box(0, 0, 900, 900), north)).reduce((n, x) => n + x.share, 0); assert.ok(Math.abs(sum - 1) < 0.01, `${north}: ${sum}`); }
});

test('the 9 × 9 mandala has 81 named parts, 32 of them on the outside', async () => {
  const { k } = await load(); let outer = 0;
  for (let row = 0; row < 9; row++) for (let col = 0; col < 9; col++) { const q = k.padaAt(col, row); assert.ok(q.name); if (q.outer) outer++; }
  assert.equal(outer, 32);
});

test('a good house scores well and a bad one badly, for the reasons given', async () => {
  const { v } = await load();
  const good = v.reviewVastu(nine({ SE: ['Kitchen', 'kitchen'], SW: ['Main bedroom', 'bed'], NW: ['Bathroom', 'bath'], NE: ['Living room', 'living'] }));
  const bad = v.reviewVastu(nine({ NE: ['Kitchen', 'kitchen'], SE: ['Main bedroom', 'bed'], SW: ['Bathroom', 'bath'], C: ['Stairs', 'stairs'] }));
  assert.ok(good.score >= 90, `good ${good.score}`); assert.ok(bad.score <= 20, `bad ${bad.score}`);
  const kitchen = bad.findings.find(x => x.rule === 'kitchen'); assert.equal(kitchen.level, 'conflict'); assert.equal(kitchen.zone, 'NE'); assert.match(kitchen.advice, /south-east/); assert.ok(kitchen.why);
  for (const q of [good, bad]) { const of = q.parts.reduce((n, x) => n + x.of, 0), counts = q.parts.reduce((n, x) => n + x.counts, 0); assert.ok(Math.abs(of - 100) < 0.2, `weights ${of}`); assert.ok(Math.abs(counts - q.score) <= 0.7, `${counts} is the score ${q.score}`); }
});

test('moving a room, or turning the compass, changes its analysis', async () => {
  const { v } = await load(), doc = nine({ SE: ['Kitchen', 'kitchen'] }), of = d => v.reviewVastu(d).findings.find(x => x.rule === 'kitchen');
  assert.equal(of(doc).level, 'preferred');
  const moved = structuredClone(doc), a = moved.floors[0].rooms.find(r => r.id === 'SE'), b = moved.floors[0].rooms.find(r => r.id === 'NE'); [a.pts, b.pts] = [b.pts, a.pts];
  assert.equal(of(moved).level, 'conflict'); assert.ok(v.reviewVastu(moved).score < v.reviewVastu(doc).score);
  // With north turned 45° either way, the bottom right corner of the page is no longer south-east.
  assert.notEqual(of({ ...doc, north: 45 }).zone, 'SE'); assert.notEqual(of({ ...doc, north: -45 }).zone, 'SE');
});

test('the review never changes the design', async () => {
  const { v, e, c } = await load(), i = { ...e.defaultInput(), facing: 'South' }, doc = c.planToDoc(e.buildPlan(i), i), before = JSON.stringify(doc);
  const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const review = v.reviewVastu(freeze(doc)); assert.ok(review.findings.length > 5); assert.equal(JSON.stringify(doc), before);
});

test('rule sets: a home, the inside of a flat, an apartment building and a shop are read differently', async () => {
  const { r, v } = await load();
  assert.deepEqual(Object.keys(r.VASTU_PROFILES).sort(), ['apartment', 'commercial', 'flat', 'home']);
  for (const [id, p] of Object.entries(r.VASTU_PROFILES)) for (const [key, x] of Object.entries(p.rules)) { assert.ok(x.label && x.why && x.weight > 0, `${id} ${key}`); assert.equal(new Set([...x.good, ...x.ok, ...x.avoid]).size, x.good.length + x.ok.length + x.avoid.length, `${id} ${key}: a direction stands in one list only`); }
  for (const x of ['parking', 'tankUnder', 'stairs']) assert.ok(!r.VASTU_PROFILES.flat.rules[x]);
  assert.ok(r.VASTU_PROFILES.commercial.rules.cash && !r.VASTU_PROFILES.home.rules.cash);
  assert.equal(r.ruleOfRoom({ name: 'Prayer room', kind: 'pooja' }, 'home'), 'pooja'); assert.equal(r.ruleOfRoom({ name: 'Living / dining', kind: 'living' }, 'home'), 'living'); // a prayer room someone drew is still judged
  const doc = nine({ NE: ['Kitchen', 'kitchen'], SE: ['Main bedroom', 'bed'], W: ['Living room', 'living'] }), score = vastu => v.reviewVastu({ ...doc, vastu }).score;
  assert.ok(score({ reading: 'strict' }) < score({ reading: 'flexible' }));
  assert.ok(!v.reviewVastu({ ...doc, vastu: { importance: { kitchen: 0 } } }).parts.some(x => x.rule === 'kitchen' && x.of > 0));
  assert.ok(score({ importance: { kitchen: 0 } }) > score(undefined));
});

test('saved choices are read safely', async () => {
  const { r, e, m } = await load();
  for (const x of [null, 5, [], 'strict', {}, { profile: 'toString', reading: '__proto__', importance: { kitchen: 9, nothing: 1 } }]) assert.equal(r.cleanPrefs(x), undefined);
  assert.deepEqual(r.cleanPrefs({ profile: 'flat', reading: 'strict', importance: { kitchen: 3, master: 2 } }), { profile: 'flat', reading: 'strict', importance: { kitchen: 3 } });
  const i = e.normalizeInput({ ...e.defaultInput(), north: 500, corner: 'up', vastuPrefs: { reading: 'x' } }); assert.equal(i.north, 45); assert.ok(!('corner' in i) && !('vastuPrefs' in i));
  const old = e.normalizeInput(e.defaultInput()); assert.ok(!('north' in old) && !('corner' in old)); // old projects stay as they were saved
  const c = (await load()).c, doc = c.planToDoc(e.buildPlan(i), i); assert.equal(m.normalizeDoc(JSON.parse(JSON.stringify(doc))).north, 45);
});

const HOMES = [['house', 30, 40, 1], ['villa', 50, 60, 2], ['mansion', 80, 100, 2], ['apartment', 60, 80, 3], ['shop', 40, 50, 1], ['theatre', 100, 120, 1]];
const inputOf = (e, [type, width, depth, levels], facing, more = {}) => e.normalizeInput({ ...e.defaultInput(), type, width, depth, levels, ...(type === 'house' ? {} : { program: undefined }), facing, ...more });
for (const home of HOMES) test(`${home[0]}: four facings, corner plots and a turned plot are all planned and judged`, async () => {
  const { e, c, v, k } = await load();
  for (const facing of FACINGS) for (const more of [{}, { corner: 'left' }, { corner: 'right', north: 15 }, { north: -45 }]) {
    const i = inputOf(e, home, facing, more), plan = e.buildPlan(i), doc = c.planToDoc(plan, i), tag = `${home[0]} ${facing} ${JSON.stringify(more)}`, review = v.reviewVastu(doc);
    assert.ok(!plan.issues.some(x => x.level === 'error'), `${tag}: ${plan.issues.filter(x => x.level === 'error').map(x => x.message)}`);
    assert.ok(Number.isInteger(review.score) && review.score >= 0 && review.score <= 100 && review.findings.length > 2, `${tag}: ${review.score}`);
    assert.equal(review.north, more.north ?? 0); assert.equal(plan.floors.length, home[3], tag);
    assert.ok(new Set(review.findings.map(x => x.floor)).size >= Math.min(2, home[3]), `${tag}: the upper floors are judged too`);
    if (more.corner) { const z = v.cornerOf(doc.plot.road, doc.plot.road2, doc.north); assert.ok(z && z.length === (more.north ? z.length : 2), tag); assert.ok(review.notes.some(n => /Corner plot/.test(n)), tag); }
    assert.equal(review.facing ?? k.sideFaces(doc.plot.road, doc.north), k.sideFaces(doc.plot.road, doc.north), tag);
  }
});

test('left and right corner plots of every facing give the right corner', async () => {
  const { e, v } = await load(), got = Object.fromEntries(FACINGS.map(f => [f, ['left', 'right'].map(corner => v.cornerOf(e.roadOf(f), e.secondRoad({ facing: f, corner })))]));
  assert.deepEqual(Object.fromEntries(FACINGS.map(f => [f, [...got[f]].sort()])), { North: ['NE', 'NW'], East: ['NE', 'SE'], South: ['SE', 'SW'], West: ['NW', 'SW'] });
  for (const f of FACINGS) assert.deepEqual(['left', 'right'].map(corner => e.secondRoad({ facing: f, corner })), ['left', 'right'].map(side => { const s = { N: 0, E: 0, S: 0, W: 0 }, j = { ...e.defaultInput(), facing: f, front: 3, rear: 3, left: 3, right: 3, [side]: 7 }, p = e.buildPlan(j); return Object.keys(s).find(q => p.setbacks[q] >= 6.9); }), f);
});

test('choosing other rules changes the score and never the rooms', async () => {
  const { e, c, v } = await load(), i = { ...e.defaultInput(), facing: 'West' }, other = { ...i, vastuPrefs: { reading: 'strict', importance: { kitchen: 0, entrance: 3 } } };
  const rooms = p => p.floors.map(f => f.rooms.map(r => [r.name, r.x, r.y, r.w, r.h])); assert.deepEqual(rooms(e.buildPlan(i)), rooms(e.buildPlan(other)));
  const doc = c.planToDoc(e.buildPlan(i), i); assert.notEqual(v.reviewVastu(c.docForVastu(doc, other)).score, v.reviewVastu(c.docForVastu(doc, i)).score);
  const turned = c.docForVastu({ ...doc, north: 20 }, { ...i, corner: 'left' }); assert.ok(!('north' in turned) && turned.plot.road2); assert.ok(!doc.plot.road2);
});

test('a shop has its counter in a good place', async () => {
  const { e, c, v } = await load();
  for (const facing of FACINGS) { const i = inputOf(e, HOMES[4], facing), cash = v.reviewVastu(c.planToDoc(e.buildPlan(i), i)).findings.find(x => x.rule === 'cash'); assert.ok(cash, facing); assert.notEqual(cash.level, 'conflict', `${facing}: ${cash.text}`); }
});

test('the editor page translates its texts, and leaves program text alone', async () => {
  const { pageTranslator } = await import(pathToFileURL(path.join(__dirname, '../buyer/src/master-plan/translate-page.ts')).href), win = {}, changed = [];
  const Observer = class { constructor(f) { Observer.f = f; } observe() {} };
  new Function('window', 'document', 'MutationObserver', `${pageTranslator}({'{v0} sides':'X {v0}','Corner plot with roads on two sides, meeting in the {v0}.':'Y {v0}','north-east':'ne','south':'s','Faces {v0}':'F {v0}'})`)(win, { body: { nodeType: 9 } }, Observer);
  assert.equal(win.STUDIO_TR('Corner plot with roads on two sides, meeting in the north-east.'), 'Y ne'); assert.equal(win.STUDIO_TR('Faces south, north-east'), 'F s, ne');
  // The 3D program arrives as the text of a script (1.6 MB): reading it as a sentence would hang the page.
  const text = { nodeType: 3, parentNode: { tagName: 'SCRIPT' }, get nodeValue() { changed.push(1); return 'x'; } }; Observer.f([{ type: 'childList', addedNodes: [text] }]); assert.equal(changed.length, 0);
});

test('the report is a well-formed PDF', async () => {
  const { p } = await load(), jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]), bytes = Buffer.from(p.pdfOfPictures([{ jpeg, w: 1240, h: 1754 }, { jpeg, w: 1240, h: 1754 }], 'My (home) \\ plan', new Date('2026-01-02T03:04:05Z'))), text = bytes.toString('latin1');
  assert.match(text, /^%PDF-1\./); assert.match(text, /%%EOF\s*$/); assert.match(text, /\/Count 2/);
  const start = Number(/startxref\s+(\d+)/.exec(text)[1]); assert.equal(text.slice(start, start + 4), 'xref');
  const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map(x => Number(x[1])); assert.ok(offsets.length >= 8);
  offsets.forEach((o, n) => assert.match(text.slice(o, o + 12), new RegExp(`^${n + 1} 0 obj`)));
});
