// Pinching and dragging in the Home Planner: the floor plan card and full-screen viewer (buyer/src/planner/pinch.ts) and the
// 2D editor (planner-studio/src/input.ts). Run from frontend/: npm run test:planner.
const test = require('node:test');
const assert = require('node:assert/strict');

const near = (a, b, tag, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${tag}: ${a} is not ${b}`);
const touch = (...points) => points.map(([x, y, id], k) => ({ locationX: x, locationY: y, identifier: id ?? k }));
const FRAME = { w: 360, h: 500, plotE: 30, plotN: 40, fit: 8.93, pad: 46, foot: 18, maxDrawn: Infinity };
// The spot of the plan, in feet, at a place in the window.
const spot = (f, v, x, y) => [(x - v.x) / v.scale, (y - v.y) / v.scale].map(p => (p - f.pad) / (f.fit * v.drawn));

test('a pinch keeps the spot between the fingers there, during it and after the plan is drawn again', async () => {
  const p = await import('../buyer/src/planner/pinch.ts'), shown = p.wholePlan(FRAME);
  let g = p.follow(FRAME, null, touch([150, 250], [210, 250]), shown);
  assert.deepEqual(g.last, shown);
  const at = spot(FRAME, shown, 180, 250);
  for (const d of [40, 50, 60, 75]) {
    g = p.follow(FRAME, g, touch([180 - d, 250], [180 + d, 250]), shown);
    near(p.zoomOf(g.last), d / 30, 'zoom'); assert.equal(g.last.drawn, 1, 'the drawing is not made again during the pinch');
    spot(FRAME, g.last, 180, 250).forEach((v, k) => near(v, at[k], 'spot during the pinch'));
  }
  const done = p.redrawAt(FRAME, g.last, p.zoomOf(g.last), g.mid);
  near(done.drawn, 2.5, 'drawn sharp at the zoom reached'); near(done.scale, 1, 'not enlarged');
  spot(FRAME, done, 180, 250).forEach((v, k) => near(v, at[k], 'spot after the pinch'));
});

test('the zoom stops at 100% and 500% and the plan never leaves its window', async () => {
  const p = await import('../buyer/src/planner/pinch.ts'), shown = p.wholePlan(FRAME), start = p.follow(FRAME, null, touch([170, 250], [190, 250]), shown);
  const wide = p.follow(FRAME, start, touch([-400, 250], [760, 250]), shown).last, tight = p.follow(FRAME, start, touch([179, 250], [181, 250]), shown).last;
  near(p.zoomOf(wide), 5, 'largest'); near(p.zoomOf(tight), 1, 'smallest'); assert.deepEqual(tight, shown);
  let g = p.follow(FRAME, null, touch([180, 250]), wide);
  for (const [x, y] of [[9999, 9999], [-9999, -9999]]) {
    const v = p.follow(FRAME, g, touch([x, y]), wide).last, s = p.drawnSize(FRAME, v.drawn);
    assert.ok(v.x <= 0 && v.y <= 0 && v.x + s.w * v.scale >= FRAME.w - 0.01 && v.y + s.h * v.scale >= FRAME.h - 0.01);
  }
});

test('adding or lifting a finger does not make the plan jump', async () => {
  const p = await import('../buyer/src/planner/pinch.ts'), shown = p.wholePlan(FRAME);
  let g = p.follow(FRAME, null, touch([150, 200], [210, 200]), shown);
  g = p.follow(FRAME, g, touch([100, 200], [260, 200]), shown);
  const before = g.last;
  g = p.follow(FRAME, g, touch([260, 200, 1]), shown); assert.deepEqual(g.last, before, 'one finger lifted');
  g = p.follow(FRAME, g, touch([240, 190, 1]), shown); near(g.last.x, before.x - 20, 'the other pans'); near(p.zoomOf(g.last), p.zoomOf(before), 'same zoom');
  const panned = g.last;
  g = p.follow(FRAME, g, touch([240, 190, 1], [50, 400, 2]), shown); assert.deepEqual(g.last, panned, 'a finger added');
});

test('a phone is never asked for a drawing larger than its limit; past it the drawing is enlarged', async () => {
  const p = await import('../buyer/src/planner/pinch.ts'), z = p.maxDrawnZoom(FRAME, 3, 12e6), f = { ...FRAME, maxDrawn: z }, s = p.drawnSize(f, z);
  assert.ok(z > 1 && z < 5 && s.w * s.h * 9 <= 12e6);
  const v = p.redrawAt(f, p.wholePlan(f), 5, { x: 180, y: 250 });
  near(v.drawn, z, 'drawn'); near(p.zoomOf(v), 5, 'zoom shown');
});

// ---- The 2D editor, with a stand-in for the page's canvas ----
async function editor() {
  const [{ attachInput }, { createStudio }, e, c] = await Promise.all(['../planner-studio/src/input.ts', '../planner-studio/src/state.ts', '../buyer/src/planner/engine.ts', '../buyer/src/planner/convert.ts'].map(f => import(f)));
  const on = {}, canvas = { addEventListener: (t, fn) => { (on[t] ||= []).push(fn); }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  globalThis.window ??= { addEventListener() {} };
  const st = createStudio(), i = e.defaultInput(); st.doc = c.planToDoc(e.buildPlan(i), i); st.view = { s: 0.3, ox: 20, oy: 20 };
  const nothing = () => {}; attachInput({ st, canvas, redraw: nothing, changed: nothing, selectionChanged: nothing, edit: fn => fn(), setTool: nothing, toast: nothing });
  let first = null;
  const send = (type, id, x, y) => { if (type === 'down' && first === null) first = id; for (const fn of on[`pointer${type}`] || []) fn({ pointerId: id, isPrimary: id === first, pointerType: 'touch', button: 0, clientX: x, clientY: y }); };
  return { st, send, fresh: () => { first = null; } };
}
const insideRoom = st => { const r = st.doc.floors[0].rooms[0].pts, x = r.reduce((a, p) => a + p.x, 0) / r.length, y = r.reduce((a, p) => a + p.y, 0) / r.length; return [st.view.ox + x * st.view.s, st.view.oy + y * st.view.s]; };

test('2D editor: a pinch that starts on a room zooms and leaves the selection and the plan as they were', async () => {
  const { st, send } = await editor(), [x, y] = insideRoom(st), doc = JSON.stringify(st.doc);
  send('down', 1, x, y); send('down', 2, x + 50, y); send('move', 2, x + 100, y);
  near(st.view.s, 0.6, 'zoom'); near(st.view.ox + (x - 20) / 0.3 * st.view.s, x, 'the spot stays under the finger', 0.5);
  send('up', 2, x + 100, y); send('up', 1, x, y);
  assert.equal(st.sel.size, 0); assert.equal(JSON.stringify(st.doc), doc);
});

test('2D editor: the pinch goes on when a third finger comes and goes', async () => {
  const { st, send } = await editor();
  send('down', 1, 100, 100); send('down', 2, 200, 100); send('down', 3, 150, 300); send('up', 3, 150, 300);
  send('move', 2, 300, 100); near(st.view.s, 0.6, 'zoom');
});

test('2D editor: when the system takes one finger away the other goes on moving the plan', async () => {
  const { st, send } = await editor();
  send('down', 1, 100, 100); send('down', 2, 200, 100); send('cancel', 2, 200, 100);
  send('move', 1, 130, 110); near(st.view.ox, 50, 'x'); near(st.view.oy, 30, 'y');
});

test('2D editor: a finger whose lift was never reported does not spoil the next pinch', async () => {
  const { st, send, fresh } = await editor();
  send('down', 1, 100, 100); fresh();
  send('down', 5, 100, 100); send('down', 6, 200, 100); send('move', 6, 300, 100); near(st.view.s, 0.6, 'zoom');
});
