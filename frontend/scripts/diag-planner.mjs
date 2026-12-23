// Diagnostic only: measures the generated layouts for the plot sizes in the planner brief. Not part of the test suite.
const e = await import('../buyer/src/planner/engine.ts');
const m = await import('../buyer/src/planner/model.ts');
const c = await import('../buyer/src/planner/convert.ts');
const r1 = n => Math.round(n * 10) / 10;
const PLOTS = [[20, 30], [30, 40], [40, 60], [50, 80]], BHK = [1, 2, 3];
const adj = (a, b) => { const t = 0.01; const v = (Math.abs(a.x + a.w - b.x) < t || Math.abs(b.x + b.w - a.x) < t) && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2; const h = (Math.abs(a.y + a.h - b.y) < t || Math.abs(b.y + b.h - a.y) < t) && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2; return v || h; };
const summary = [];
for (const facing of ['East', 'North']) for (const [w, d] of PLOTS) for (const b of BHK) {
  const input = { ...e.defaultInput(), width: w, depth: d, facing, bedrooms: b, bathrooms: b, pooja: b > 1, parking: b === 3 };
  const p = e.buildPlan(input), f = p.floors[0], flags = [];
  for (const r of f.rooms) {
    const W = Math.max(r.inner.w, r.inner.h), S = Math.min(r.inner.w, r.inner.h), ratio = W / Math.max(S, 0.1);
    if (r.kind === 'bath' && (W > 9 || ratio > 2.2)) flags.push(`${r.name} ${r1(W)}x${r1(S)} (bath stretched to the bedroom column width)`);
    if (r.kind === 'bed' && (S < 9.5 || ratio > 1.9)) flags.push(`${r.name} ${r1(W)}x${r1(S)}${S < 9.5 ? ' narrow' : ' long and thin'}`);
    if (r.kind === 'living' && ratio > 2.6) flags.push(`${r.name} ${r1(W)}x${r1(S)} corridor-shaped`);
    if (r.kind === 'kitchen' && (S < 7 || ratio > 2.4)) flags.push(`${r.name} ${r1(W)}x${r1(S)}`);
    if (r.kind === 'bath' && Math.abs(Math.min(r.h, r.w) - 5.2) > 0.05 && Math.abs(Math.max(r.h, r.w) - 5.2) > 0.05) flags.push(`${r.name} cell resized from 5.2 ft to ${r1(Math.min(r.w, r.h))}`);
  }
  const kit = f.rooms.find(r => r.kind === 'kitchen'), din = f.rooms.find(r => /dining/i.test(r.name));
  if (kit && din && !adj(kit, din)) flags.push('kitchen not next to dining');
  const pooja = f.rooms.find(r => r.kind === 'pooja'); if (pooja && pooja.vz !== 'NE') flags.push(`pooja in ${pooja.vz}`);
  const master = f.rooms.find(r => r.name === 'Main bedroom'); if (master && master.vz !== 'SW') flags.push(`master in ${master.vz}`);
  // The document draws each wall centred on the room edge; the engine treats the boundary as the outer wall face.
  const doc = c.planToDoc(p, input), segs = m.floorWalls(doc.floors[0]), bx = m.ftToCm(p.build.x), by = m.ftToCm(p.build.y), bw = m.ftToCm(p.build.w), bh = m.ftToCm(p.build.h);
  const out = segs.filter(s => s.ext).some(s => [s.a, s.b].some(q => q.x - s.t / 2 < bx - 0.5 || q.y - s.t / 2 < by - 0.5 || q.x + s.t / 2 > bx + bw + 0.5 || q.y + s.t / 2 > by + bh + 0.5));
  if (out) flags.push('2D/3D external walls stick 4.5 in outside the buildable area');
  const errs = p.issues.filter(x => x.level === 'error').map(x => x.message);
  summary.push({ plot: `${w}x${d} ${facing[0]}`, bhk: b, buildable: r1(p.build.w * p.build.h), errors: errs.length, flags: flags.length, list: [...errs.map(x => 'ERROR ' + x), ...flags] });
}
for (const s of summary) { console.log(`${s.plot} ${s.bhk}BHK buildable ${s.buildable} sqft: ${s.errors} errors, ${s.flags} flags`); for (const l of s.list) console.log('   - ' + l); }
