// The Home Planner validation matrix (the brief's section 8): every brief plot × 1/2/3 BHK × every facing, two-storey houses
// irregular plots (four unequal sides, a corner cut, L-shaped) and room-list homes (villa, duplex, own rooms), each checked for plot area, buildable area, room sizes, overlaps, wall connectivity, door and window
// placement, 2D/3D synchronisation and save-and-reload accuracy. Used by the tests (test-planner.cjs) and by
// planner-report.mjs, which writes the results table. Run with node --experimental-strip-types (it imports the TypeScript).
const R = '../buyer/src/planner/';
const [e, c, m, S, rooms] = await Promise.all([import(R + 'engine.ts'), import(R + 'convert.ts'), import(R + 'model.ts'), import(R + 'stairs.ts'), import(R + 'rooms.ts')]);

export const BRIEF_PLOTS = [[20, 30], [30, 40], [40, 60], [50, 80]];
export const FACINGS = ['North', 'East', 'South', 'West'];
const IRREGULAR = [
  { width: 40, shape: { rear: 45, left: 60, right: Math.hypot(5, 60), square: 'left' }, label: '40 front / 45 rear, sides 60 & 60.2' },
  { width: 36, shape: { rear: 44, left: 62, right: 60, square: 'right' }, label: '36 front / 44 rear, sides 62 & 60' },
  { width: 45, shape: { rear: 40, left: 70, right: 72, square: 'left' }, label: '45 front / 40 rear, sides 70 & 72' },
  { width: 40, shape: { kind: 'cut', depth: 60, corner: 'front-left', a: 10, b: 10 }, label: '40 × 60, front-left corner cut 10 × 10' },
  { width: 30, shape: { kind: 'cut', depth: 45, corner: 'rear-right', a: 8, b: 6 }, label: '30 × 45, rear-right corner cut 8 × 6' },
  { width: 40, shape: { kind: 'notch', depth: 60, corner: 'rear-left', w: 15, d: 20 }, label: '40 × 60 L-shaped, 15 × 20 notch rear-left' },
  { width: 45, shape: { kind: 'notch', depth: 65, corner: 'front-right', w: 12, d: 15 }, label: '45 × 65 L-shaped, 12 × 15 notch front-right' },
];
export const CHECKS = ['plot', 'buildable', 'sizes', 'overlap', 'walls', 'openings', 'sync', 'reload'];
export const CHECK_TITLES = { plot: 'Plot area', buildable: 'Buildable area', sizes: 'Room sizes', overlap: 'No overlap', walls: 'Wall connectivity', openings: 'Doors & windows', sync: '2D/3D sync', reload: 'Save & reload' };

// Every configuration of the matrix, with a label for the report.
export function matrix() {
  const out = [], base = e.defaultInput();
  for (const [width, depth] of BRIEF_PLOTS) for (const bhk of [1, 2, 3]) for (const facing of FACINGS)
    out.push({ plot: `${width} × ${depth}`, bhk, levels: 1, facing, input: { ...base, width, depth, facing, bedrooms: bhk, bathrooms: bhk, pooja: bhk > 1, parking: bhk === 3, levels: 1 } });
  for (const [width, depth] of [[40, 60], [50, 80]]) for (const facing of FACINGS)
    out.push({ plot: `${width} × ${depth}`, bhk: 3, levels: 2, facing, input: { ...base, width, depth, facing, bedrooms: 3, bathrooms: 3, pooja: true, parking: true, levels: 2 } });
  for (const p of IRREGULAR) for (const facing of ['North', 'East'])
    out.push({ plot: p.label, bhk: 2, levels: 1, facing, irregular: true, input: { ...base, width: p.width, depth: p.shape.depth ?? Math.max(p.shape.left, p.shape.right), shape: p.shape, facing, bedrooms: 2, bathrooms: 2, pooja: true, parking: false, levels: 1 } });
  // Room-list homes (the person's own rooms and sizes): the villa and duplex quick starts and a custom 3 BHK.
  for (const [key, width, depth, home, extra] of [['villa', 35, 65, 'Villa G+1 (room list)', {}], ['duplex', 45, 65, 'Duplex G+1 (room list)', {}], ['custom', 40, 60, '3 BHK + porch (own room list)', { bedrooms: 3, bathrooms: 3, pooja: true, parking: true }]])
    for (const facing of FACINGS) { const input = { ...e.presetInput(key, base), ...extra, width, depth, facing }; out.push({ plot: `${width} × ${depth}`, bhk: input.bedrooms, levels: input.levels, facing, custom: true, home, input }); }
  return out;
}

const close = (a, b, tol) => Math.abs(a - b) <= tol;
const rectOverlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const corners = r => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
const onOrIn = (p, poly) => m.pointInPolygon(p, poly) || poly.some((a, k) => m.projectOnSegment(p, a, poly[(k + 1) % poly.length]).d < 1e-6);
const SLAB = 15; // the 3D view's floor slab (cm): openings must fit under it

// Runs every check on one configuration. fits: the requested rooms fit (otherwise reason says why, and the layout checks are
// not applicable: the planner shows an error instead of a squeezed plan). Each check: { ok, detail } (detail on failure).
export function validateConfig(i) {
  const plan = e.buildPlan(i), res = {}, fail = (k, d) => { if (res[k].ok) res[k] = { ok: false, detail: d }; };
  for (const k of CHECKS) res[k] = { ok: true };

  // Plot area: frontage × depth, or the irregular outline's own area.
  const area = i.shape ? m.polygonArea(plan.outline ?? []) : i.width * i.depth;
  if (!close(plan.plotArea, area, 1e-6) || (i.shape && !close(plan.plotArea, e.plotAreaOf(i), 1e-6))) fail('plot', `plot area ${plan.plotArea} ≠ ${area}`);

  // Buildable area: inside the setbacks (exactly the plot less the margins for a rectangle).
  const b = plan.build, sb = plan.setbacks;
  if (i.shape) { for (const q of corners(b)) if (!onOrIn(q, plan.buildOutline)) fail('buildable', 'buildable rectangle crosses a margin'); }
  else if (!(close(b.x, sb.W, 1e-9) && close(b.y, sb.N, 1e-9) && close(b.w, plan.plotE - sb.W - sb.E, 1e-9) && close(b.h, plan.plotN - sb.N - sb.S, 1e-9))) fail('buildable', 'buildable rectangle is not the plot less its setbacks');

  const error = plan.issues.find(x => x.level === 'error');
  if (error) {
    for (const k of ['sizes', 'overlap', 'walls', 'openings', 'sync', 'reload']) res[k] = { ok: true, na: true };
    return { fits: false, reason: error.message, plan, res };
  }

  // Room sizes: every room at or above its Indian preset minimum, and nothing narrower than asked (no silent resizing).
  for (const f of plan.floors) for (const r of f.rooms) {
    if (r.kind === 'parking' || r.outdoor || r.outside) continue;
    const door = f.doors.find(d => d.room === r.id), from = door?.from ? f.rooms.find(x => x.id === door.from) : null, found = rooms.minimumFor(r, from);
    if (!found || found.key === 'passage') continue;
    const min = found.key ? rooms.houseMinimum(found.key) : found.min;
    if (Math.min(r.inner.w, r.inner.h) < min.w - 1e-6 || r.inner.w * r.inner.h < min.area - 1e-6) fail('sizes', `${r.name} ${r.inner.w.toFixed(1)} × ${r.inner.h.toFixed(1)} ft is below its minimum`);
  }

  // No overlap: rooms of a floor never share area; all of them stay inside the plot (and walled ones inside the margins).
  for (const f of plan.floors) {
    for (let a = 0; a < f.rooms.length; a++) for (let k = a + 1; k < f.rooms.length; k++) if (rectOverlap(f.rooms[a], f.rooms[k]) > 1e-6) fail('overlap', `${f.rooms[a].name} overlaps ${f.rooms[k].name}`);
    for (const r of f.rooms) {
      const inPlot = plan.outline ? corners(r).every(q => onOrIn(q, plan.outline)) : r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= plan.plotE + 1e-9 && r.y + r.h <= plan.plotN + 1e-9;
      if (!inPlot) fail('overlap', `${r.name} is outside the plot`);
      if (!r.outside && !r.outdoor && corners(r).some(q => q.x < b.x - 1e-6 || q.y < b.y - 1e-6 || q.x > b.x + b.w + 1e-6 || q.y > b.y + b.h + 1e-6)) fail('overlap', `${r.name} is in the setback`);
    }
  }

  const doc = c.planToDoc(plan, i);
  doc.floors.forEach((f, k) => {
    const segs = m.floorWalls(f), walled = f.rooms.filter(m.isWalled), H = f.height - SLAB;
    // Wall connectivity: every wall end meets another wall (a corner or a T), and every walled room is closed on all sides.
    for (const s of segs) for (const p of [s.a, s.b]) if (!segs.some(o => o !== s && m.projectOnSegment(p, o.a, o.b).d < 0.5)) fail('walls', `${f.name}: a wall ends in the open at ${p.x.toFixed(0)}, ${p.y.toFixed(0)} cm`);
    for (const r of walled) r.pts.forEach((a, j) => { if (m.sideThickness(a, r.pts[(j + 1) % r.pts.length], segs) <= 0) fail('walls', `${f.name}: ${r.name} has a side with no wall`); });

    // Doors and windows: on walls; every walled room reached through doors from the main door; windows in outer walls; the
    // bedrooms, living room and kitchen each with a window.
    for (const o of f.openings) if (!m.onAnyWall(f, o, segs)) fail('openings', `${f.name}: a ${o.kind} is not on a wall`);
    const doors = f.openings.filter(o => o.kind === 'door'), roomAt = p => f.rooms.find(r => m.pointInPolygon(p, r.pts));
    const sides = o => { const a = o.angle * Math.PI / 180, n = { x: -Math.sin(a), y: Math.cos(a) }; return [roomAt({ x: o.x + n.x * 25, y: o.y + n.y * 25 }), roomAt({ x: o.x - n.x * 25, y: o.y - n.y * 25 })]; };
    const start = k === 0 ? doors.filter(o => o.style === 'main').flatMap(sides).filter(Boolean) : f.rooms.filter(r => r.kind === 'stairs');
    const seen = new Set(start.map(r => r.id)), queue = [...start];
    while (queue.length) { const cur = queue.shift(); for (const o of doors) { const [p, q] = sides(o); for (const [x, y] of [[p, q], [q, p]]) if (x?.id === cur.id && y && !seen.has(y.id)) { seen.add(y.id); queue.push(y); } } }
    for (const r of walled) if (!seen.has(r.id)) fail('openings', `${f.name}: ${r.name} cannot be reached through a door`);
    for (const o of f.openings.filter(x => x.kind === 'window')) if (!segs.some(s => s.ext && m.projectOnSegment(o, s.a, s.b).d < 3)) fail('openings', `${f.name}: a window is on an inner wall`);
    for (const r of walled.filter(x => x.kind === 'bed' || x.kind === 'kitchen' || (x.kind === 'living' && /living|lounge/i.test(x.name)))) {
      const bb = m.bounds(r.pts);
      if (!f.openings.some(o => o.kind === 'window' && o.x >= bb.x - 15 && o.x <= bb.x + bb.w + 15 && o.y >= bb.y - 15 && o.y <= bb.y + bb.h + 15)) fail('openings', `${f.name}: ${r.name} has no window`);
    }

    // 2D/3D sync: the 3D view builds from this same document. Each clear room is its generator size; every opening is cut
    // into a wall the 3D view finds (within 3 cm, as it does) and fits under the slab; each stair rises exactly one floor.
    const src = plan.floors[k].rooms;
    for (const r of walled) {
      const clear = m.roomClear(f, r, segs).rect, g = clear && src.find(x => x.name === r.name && Math.abs(x.inner.x * m.CM_PER_FT - clear.x) < 1 && Math.abs(x.inner.y * m.CM_PER_FT - clear.y) < 1);
      if (!clear || !g) { fail('sync', `${f.name}: ${r.name} has no matching generator room`); continue; }
      if (!close(clear.w, g.inner.w * m.CM_PER_FT, 1) || !close(clear.h, g.inner.h * m.CM_PER_FT, 1)) fail('sync', `${f.name}: ${r.name} is ${clear.w.toFixed(0)} × ${clear.h.toFixed(0)} cm in 2D/3D, ${(g.inner.w * m.CM_PER_FT).toFixed(0)} × ${(g.inner.h * m.CM_PER_FT).toFixed(0)} in the generator`);
    }
    for (const o of f.openings) {
      const host = segs.find(s => { const q = m.projectOnSegment(o, s.a, s.b); return q.d <= 3 && q.t > 0 && q.t < 1; });
      if (!host) fail('sync', `${f.name}: a ${o.kind} has no wall to cut in 3D`);
      else if (o.width > m.dist(host.a, host.b) + 1) fail('sync', `${f.name}: a ${o.kind} is wider than its wall`);
      if ((o.kind === 'window' ? (o.sill ?? 90) : 0) + o.height > H) fail('sync', `${f.name}: a ${o.kind} is taller than the wall`);
    }
    for (const r of f.rooms.filter(x => x.kind === 'stairs')) {
      const sp = S.roomStairs(doc, k, r), cl = m.roomClear(f, r, segs).rect;
      if (!sp) { fail('sync', `${f.name}: ${r.name} has no stair`); continue; }
      if (!close(sp.rise * sp.risers, f.height, 1e-6)) fail('sync', `${f.name}: the stair does not reach the floor above`);
      for (const st of sp.steps) if (st.x < cl.x - 1e-6 || st.y < cl.y - 1e-6 || st.x + st.w > cl.x + cl.w + 1e-6 || st.y + st.h > cl.y + cl.h + 1e-6) fail('sync', `${f.name}: a step is outside the stair room`);
    }
  });

  // Save and reload: the document survives a JSON round trip unchanged, and the saved inputs rebuild the same plan.
  const back = m.normalizeDoc(JSON.parse(JSON.stringify(doc)));
  if (JSON.stringify(back) !== JSON.stringify(doc)) fail('reload', 'the document changes when saved and reopened');
  const again = e.buildPlan(JSON.parse(JSON.stringify(i)));
  const key = p => JSON.stringify(p.floors.map(f => f.rooms.map(r => [r.name, r.x, r.y, r.w, r.h])));
  if (key(again) !== key(plan)) fail('reload', 'the saved inputs rebuild a different plan');
  return { fits: true, plan, doc, res };
}
