// The Vastu review of a plan: reads the rooms, doors and furniture of a design (made by the planner or drawn by hand), finds the
// true direction of each by how its floor lies over the zones, and scores it by the rules in vastu-rules.ts. It only reports:
// nothing here moves a room. Runs on the device. Lengths are centimetres, as in the plan document (model.ts).
import { bounds, centroid, isRect, isWalled, pointInPolygon, polygonArea, type DocItem, type DocOpening, type DocRoom, type PlanDoc, type Pt, type Side } from './model.ts';
import { ZONES, ZONE_WORDS, cellPts, cleanNorth, directionOf, doorPada, frameOf, sideFaces, zoneAt, zoneShares, type Frame, type Zone } from './compass.ts';
import { IMPORTANCE, PROFILE_OF, READINGS, VASTU_PROFILES, ruleOfRoom, type Level, type ProfileId, type Reading, type RuleId, type VastuPrefs, type VastuRule } from './vastu-rules.ts';

type VastuFloor = { name: string; rooms: DocRoom[]; openings: DocOpening[]; items: DocItem[]; walls: PlanDoc['floors'][number]['walls']; ext: number; int: number };
export type VastuDoc = { floors: VastuFloor[]; plot: Pick<PlanDoc['plot'], 'w' | 'h' | 'road' | 'pts' | 'road2'>; north?: number; vastu?: VastuPrefs; source?: PlanDoc['source'] };
// One thing that was judged. room or item: its id on the drawing. shares: how its floor lies over the zones, largest first.
export type VastuFinding = { rule: RuleId; floor: number; room?: string; item?: string; name: string; zone: Zone; shares: { zone: Zone; share: number }[]; level: Level; score: number; text: string; why: string; to: Zone[]; advice?: string; swap?: string; gain?: number };
export type VastuPart = { rule: RuleId; label: string; weight: number; score: number; counts: number; of: number }; // counts: points it adds out of `of`, which add up to 100
export type VastuReview = { score: number; profile: ProfileId; reading: Reading; north: number; facing: Zone; findings: VastuFinding[]; parts: VastuPart[]; notes: string[] };

const RANK: Level[] = ['conflict', 'less', 'acceptable', 'preferred'];
export const worst = (a: Level, b: Level): Level => RANK.indexOf(a) < RANK.indexOf(b) ? a : b;
export const levelIn = (r: Pick<VastuRule, 'good' | 'ok' | 'avoid'>, z: Zone): Level => r.good.includes(z) ? 'preferred' : r.ok.includes(z) ? 'acceptable' : r.avoid.includes(z) ? 'conflict' : 'less';
const pct = (n: number) => Math.round(n * 100);
const wordsOf = (zones: Zone[]) => zones.map(z => ZONE_WORDS[z]).join(', ');

export const profileOf = (doc: Pick<VastuDoc, 'vastu' | 'source'>): ProfileId => doc.vastu?.profile && VASTU_PROFILES[doc.vastu.profile] ? doc.vastu.profile : PROFILE_OF[doc.source?.type ?? 'house'] ?? 'home';
// The frame of the building: every floor is read against the same outline, so a room means the same thing on each of them.
export function buildingFrame(doc: VastuDoc): Frame | null {
  const pts = doc.floors.flatMap(f => f.rooms.filter(isWalled).flatMap(r => r.pts));
  return pts.length ? frameOf(pts, cleanNorth(doc.north)) : null;
}
export const plotFrame = (doc: VastuDoc): Frame => frameOf(doc.plot.pts ?? [{ x: 0, y: 0 }, { x: doc.plot.w, y: 0 }, { x: doc.plot.w, y: doc.plot.h }, { x: 0, y: doc.plot.h }], cleanNorth(doc.north));
// What stands on the ground round the building is read against the plot.
const ON_PLOT = new Set<RuleId>(['parking', 'garden', 'pool', 'tankUnder', 'water']);

// The zones of a grid on the drawing, for the overlays in 2D and 3D and the report.
export const zoneCells = (f: Frame) => ZONES.map((zone, k) => ({ zone, pts: cellPts(f, 3, k % 3, Math.floor(k / 3)) }));

// The side a door lets out to: the one without a room (outer doors), or away from the given room.
function outOf(o: DocOpening, rooms: DocRoom[], room?: DocRoom): Pt | null {
  const a = o.angle * Math.PI / 180, n = { x: -Math.sin(a), y: Math.cos(a) }, at = (k: number) => ({ x: o.x + n.x * k, y: o.y + n.y * k }), inside = (p: Pt) => room ? pointInPolygon(p, room.pts) : rooms.some(r => isWalled(r) && pointInPolygon(p, r.pts));
  const fore = inside(at(40)), back = inside(at(-40));
  return fore === back ? null : fore ? { x: -n.x, y: -n.y } : n;
}
const ROAD_WAY: Record<Side, Pt> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
export function mainDoor(doc: VastuDoc): DocOpening | null {
  const g = doc.floors[0]; if (!g) return null;
  const outer = g.openings.filter(o => o.kind === 'door' && outOf(o, g.rooms)), road = ROAD_WAY[doc.plot.road];
  const rank = (o: DocOpening) => { const n = outOf(o, g.rooms)!; return (o.style === 'main' ? 1000 : 0) + (n.x * road.x + n.y * road.y > 0.7 ? 300 : 0) + o.width; };
  return outer.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}
// A door in the north-west or south-east is read with the wall it is in: a west door in the north-west is fine, a north one less so.
function doorLevel(z: Zone, faces: Zone): Level {
  if (z === 'N' || z === 'E' || z === 'NE') return 'preferred';
  if (z === 'SW') return 'conflict';
  if (z === 'NW') return faces === 'W' || faces === 'NW' ? 'acceptable' : 'less';
  if (z === 'SE') return faces === 'S' || faces === 'SE' ? 'acceptable' : 'less';
  return z === 'C' ? 'less' : 'acceptable';
}

type Draft = Omit<VastuFinding, 'why'> & { factor: number };
// quick: the score and levels only, without the advice (for comparing many layouts and for drawing while a room is dragged).
export function reviewVastu(doc: VastuDoc, quick = false): VastuReview {
  const profile = profileOf(doc), rules = VASTU_PROFILES[profile].rules, reading: Reading = doc.vastu?.reading && READINGS[doc.vastu.reading] ? doc.vastu.reading : 'balanced', points = READINGS[reading].points, north = cleanNorth(doc.north);
  const frame = buildingFrame(doc), plot = plotFrame(doc), drafts: Draft[] = [], notes: string[] = [];
  const empty: VastuReview = { score: 0, profile, reading, north, facing: sideFaces(doc.plot.road, north), findings: [], parts: [], notes };
  if (!frame) return empty;
  const byShares = (r: VastuRule, shares: VastuFinding['shares']) => {
    const sum: Record<Level, number> = { preferred: 0, acceptable: 0, less: 0, conflict: 0 };
    for (const s of shares) sum[levelIn(r, s.zone)] += s.share;
    // The level that most of the floor is in; a quarter or more in a zone to avoid is never better than less preferred.
    let level = RANK.reduce((a, b) => sum[b] > sum[a] + 1e-9 ? b : a, 'preferred' as Level);
    if (sum.conflict >= 0.25) level = worst(level, 'less');
    return { level, score: RANK.reduce((n, l) => n + sum[l] * points[l], 0) };
  };
  const single = (rule: RuleId, z: Zone, more: Pick<Draft, 'floor' | 'name' | 'text'> & Partial<Draft>, level?: Level) => { const r = rules[rule]!, l = level ?? levelIn(r, z); drafts.push({ rule, zone: z, shares: [], level: l, score: points[l], to: [], factor: 1, ...more }); };

  // ---- Rooms ----
  doc.floors.forEach((f, k) => f.rooms.forEach(r => {
    const id = ruleOfRoom(r, profile), rule = id && rules[id];
    if (!id || !rule || polygonArea(r.pts) < 900) return;
    const shares = zoneShares(r.pts, ON_PLOT.has(id) && k === 0 ? plot : frame); if (!shares.length) return;
    const { level, score } = byShares(rule, shares);
    // The main rooms count in full on every floor; upstairs the others count for less, as floors need not repeat each other.
    drafts.push({ rule: id, floor: k, room: r.id, name: r.name, zone: shares[0].zone, shares, level, score, to: [], factor: k === 0 || id === 'master' || id === 'kitchen' || id === 'stairs' || id === 'pooja' ? 1 : 0.6, text: shares[0].share >= 0.5 && !(shares[1]?.share >= 0.25) || !shares[1] ? `${r.name} is mostly in the ${ZONE_WORDS[shares[0].zone]} (${pct(shares[0].share)}%).` : `${r.name} lies across the ${ZONE_WORDS[shares[0].zone]} (${pct(shares[0].share)}%) and the ${ZONE_WORDS[shares[1].zone]} (${pct(shares[1].share)}%).` });
  }));

  // ---- Doors ----
  const main = mainDoor(doc), ground = doc.floors[0];
  if (main && rules.entrance) {
    const z = zoneAt(main, frame), faces = directionOf(outOf(main, ground.rooms)!, north), pada = doorPada(main, frame);
    single('entrance', z, { floor: 0, item: main.id, name: rules.entrance.label, text: `The main entrance faces ${ZONE_WORDS[faces]} and stands in the ${ZONE_WORDS[z]} part of the building.` }, doorLevel(z, faces));
    notes.push(pada.door ? `The main door is in the ${pada.name} pada of the mandala, one of those often named for a door.` : `The main door is in the ${pada.name} pada of the mandala.`);
  } else if (rules.entrance) notes.push('No main door to the outside was found, so the entrance is not scored.');
  if (rules.unitDoor) doc.floors.forEach((f, k) => f.rooms.filter(r => r.kind === 'unit').forEach(r => {
    const b = bounds(r.pts), door = f.openings.filter(o => o.kind === 'door' && o !== main && o.x > b.x - 20 && o.x < b.x + b.w + 20 && o.y > b.y - 20 && o.y < b.y + b.h + 20 && outOf(o, f.rooms, r)).sort((p, q) => q.width - p.width)[0]; if (!door) return;
    const faces = directionOf(outOf(door, f.rooms, r)!, north);
    single('unitDoor', faces, { floor: k, room: r.id, name: r.name, text: `The door of ${r.name} faces ${ZONE_WORDS[faces]}.` });
  }));

  // ---- Furniture that has a direction of its own ----
  doc.floors.forEach((f, k) => f.items.forEach(it => {
    const a = it.rot * Math.PI / 180, back = { x: Math.sin(a), y: -Math.cos(a) }, front = { x: -back.x, y: -back.y }, at = { x: it.x, y: it.y };
    if (rules.sleep && /^bed-/.test(it.cat)) { const d = directionOf(back, north); single('sleep', d, { floor: k, item: it.id, name: 'Bed', text: `The head of the bed is to the ${ZONE_WORDS[d]}.` }); }
    else if (rules.cook && it.cat === 'stove') { const d = directionOf(back, north); single('cook', d, { floor: k, item: it.id, name: 'Hob / stove', text: `The cook faces ${ZONE_WORDS[d]}.` }); }
    else if (it.cat === 'tank-under' && rules.tankUnder) { const z = zoneAt(at, plot); single('tankUnder', z, { floor: k, item: it.id, name: rules.tankUnder.label, text: `The underground water tank is in the ${ZONE_WORDS[z]} of the plot.` }); }
    else if (it.cat === 'tank-over' && rules.tankOver) { const z = zoneAt(at, frame); single('tankOver', z, { floor: k, item: it.id, name: rules.tankOver.label, text: `The overhead water tank is in the ${ZONE_WORDS[z]} of the building.` }); }
    else if (it.cat === 'electric-panel' && rules.electrical) { const z = zoneAt(at, frame); single('electrical', z, { floor: k, item: it.id, name: rules.electrical.label, text: `The electrical panel is in the ${ZONE_WORDS[z]} of the building.` }); }
    else if (it.cat === 'fountain') { const id: RuleId = rules.water ? 'water' : 'pool', z = zoneAt(at, plot); if (rules[id]) single(id, z, { floor: k, item: it.id, name: 'Water feature', text: `The water feature is in the ${ZONE_WORDS[z]} of the plot.` }); }
    else if (rules.cash && it.cat === 'reception') {
      // A counter inside a shop is its cash counter, read against that shop; in a lobby or reception it is the front desk, and the room is judged instead.
      const shop = f.rooms.find(r => r.kind === 'unit' && /shop|showroom|store/i.test(r.name) && pointInPolygon(at, r.pts)); if (!shop) return;
      const z = zoneAt(at, frameOf(shop.pts, north)), d = directionOf(front, north);
      single('cash', z, { floor: k, item: it.id, name: rules.cash.label, text: `The counter is in the ${ZONE_WORDS[z]} of ${shop.name}.` });
      single('cashFace', d, { floor: k, item: it.id, name: rules.cashFace!.label, text: `The cashier faces ${ZONE_WORDS[d]}.` });
    }
  }));
  if (rules.display) doc.floors.forEach((f, k) => f.rooms.filter(r => r.kind === 'unit' && /shop|showroom/i.test(r.name)).forEach(r => {
    const racks = f.items.filter(it => it.cat === 'rack' && pointInPolygon(it, r.pts)); if (!racks.length) return;
    const own = frameOf(r.pts, north), shares = ZONES.map(zone => ({ zone, share: racks.filter(it => zoneAt(it, own) === zone).length / racks.length })).filter(s => s.share).sort((a, b) => b.share - a.share), { level, score } = byShares(rules.display!, shares);
    drafts.push({ rule: 'display', floor: k, room: r.id, name: rules.display!.label, zone: shares[0].zone, shares, level, score, to: [], factor: k ? 0.6 : 1, text: `Most shelves of ${r.name} are in its ${ZONE_WORDS[shares[0].zone]} part.` });
  }));

  // ---- The open centre, and wet rooms above each other ----
  if (rules.centre) doc.floors.forEach((f, k) => {
    if (!f.rooms.length) return;
    const ninth = frame.w * frame.h / 9, filled = f.rooms.filter(r => ['kitchen', 'bath', 'stairs', 'lift'].includes(r.kind)).reduce((n, r) => n + polygonArea(r.pts) * (zoneShares(r.pts, frame).find(s => s.zone === 'C')?.share ?? 0), 0) / ninth;
    const level: Level = filled <= 0.1 ? 'preferred' : filled <= 0.25 ? 'acceptable' : filled <= 0.5 ? 'less' : 'conflict';
    single('centre', 'C', { floor: k, name: rules.centre!.label, factor: k ? 0.6 : 1, text: `${pct(1 - Math.min(1, filled))}% of the centre is free of kitchens, bathrooms, stairs and lifts.` }, level);
  });
  if (rules.wet) doc.floors.slice(1).forEach((f, n) => f.rooms.filter(r => r.kind === 'bath' && isRect(r.pts)).forEach(r => {
    const b = bounds(r.pts), under = (test: (q: DocRoom) => boolean) => doc.floors[n].rooms.filter(q => isRect(q.pts) && test(q)).reduce((m, q) => { const c = bounds(q.pts); return m + Math.max(0, Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x)) * Math.max(0, Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y)); }, 0) / (b.w * b.h);
    const holy = under(q => q.kind === 'kitchen' || q.kind === 'pooja'), wet = under(q => q.kind === 'bath' || /utility|wash|laundry/i.test(q.name)), living = under(q => q.kind === 'living' || q.kind === 'bed');
    const level: Level = holy > 0.3 ? 'conflict' : wet >= 0.5 ? 'preferred' : living > 0.5 ? 'less' : 'acceptable';
    const text = holy > 0.3 ? `${r.name} stands over the kitchen or prayer room below.` : wet >= 0.5 ? `${r.name} stands over a bathroom or wash area below.` : living > 0.5 ? `${r.name} stands over a living room or bedroom below.` : `${r.name} does not stand over a bathroom below.`;
    single('wet', zoneShares(r.pts, frame)[0]?.zone ?? 'C', { floor: n + 1, room: r.id, name: r.name, text }, level);
  }));

  // ---- The score: each rule's own mark is the average of what it judged, and counts by its weight ----
  const importance = (id: RuleId) => IMPORTANCE[doc.vastu?.importance?.[id] ?? 2]?.times ?? 1;
  const ids = [...new Set(drafts.map(d => d.rule))], rows = ids.map(id => { const own = drafts.filter(d => d.rule === id), sum = own.reduce((n, d) => n + d.factor, 0); return { rule: id, label: rules[id]!.label, weight: rules[id]!.weight * importance(id), score: own.reduce((n, d) => n + d.score * d.factor, 0) / sum }; }), total = rows.reduce((n, r) => n + r.weight, 0);
  const parts: VastuPart[] = rows.map(r => ({ ...r, of: total ? r.weight / total * 100 : 0, counts: total ? r.weight / total * 100 * r.score : 0 })).sort((a, b) => b.weight - a.weight);
  const score = Math.round(parts.reduce((n, p) => n + p.counts, 0));
  const findings = drafts.map(({ factor: _, ...d }): VastuFinding => {
    const r = rules[d.rule]!, bad = d.level === 'less' || d.level === 'conflict', to = bad ? [...r.good, ...r.ok] : [];
    return { ...d, why: r.why, to, ...(bad && r.good.length ? { advice: r.ok.length ? `Preferred: ${wordsOf(r.good)}. Also accepted: ${wordsOf(r.ok)}.` : `Preferred: ${wordsOf(r.good)}.` } : {}) };
  }).sort((a, b) => RANK.indexOf(a.level) - RANK.indexOf(b.level) || (rules[b.rule]!.weight - rules[a.rule]!.weight) || a.floor - b.floor);
  const out: VastuReview = { ...empty, score, findings, parts };
  if (!quick) addSwaps(doc, out);
  // The plot itself cannot be changed, so it is told and not scored.
  if (profile !== 'flat' && doc.plot.road2) {
    const corner = cornerOf(doc.plot.road, doc.plot.road2, north);
    if (corner) notes.push(`Corner plot with roads on two sides, meeting in the ${ZONE_WORDS[corner]}.`);
  }
  if (profile !== 'flat' && !findings.some(x => x.rule === 'tankUnder')) notes.push('No underground water tank is drawn. Tradition prefers the north-east of the plot.');
  if (profile !== 'flat' && !findings.some(x => x.rule === 'tankOver')) notes.push('No overhead water tank is drawn. Tradition prefers the south-west or west of the roof.');
  return out;
}
// The true direction of the corner where a corner plot's two roads meet.
export function cornerOf(a: Side, b: Side, north = 0): Zone | null { const p = ROAD_WAY[a], q = ROAD_WAY[b]; return p.x * q.x + p.y * q.y ? null : directionOf({ x: p.x + q.x, y: p.y + q.y }, north); }

// For a room in a poor direction: another room of about the same size on its floor to change places with, when that lifts the
// whole score. Only a suggestion, with the doors, windows and pipes left for the person to check.
const FIXED = new Set(['stairs', 'lift', 'parking', 'garden', 'pool', 'open']);
function addSwaps(doc: VastuDoc, review: VastuReview) {
  if (doc.floors.reduce((n, f) => n + f.rooms.length, 0) > 60) return;
  for (const x of review.findings.filter(q => q.room && (q.level === 'conflict' || q.level === 'less') && !['wet', 'unitDoor', 'display'].includes(q.rule)).slice(0, 6)) {
    const f = doc.floors[x.floor], r = f.rooms.find(q => q.id === x.room)!; if (FIXED.has(r.kind) || r.outdoor || !isRect(r.pts)) continue;
    const size = polygonArea(r.pts); let best: { name: string; gain: number } | null = null;
    for (const q of f.rooms) {
      if (q === r || FIXED.has(q.kind) || q.outdoor || !isWalled(q) || !isRect(q.pts) || polygonArea(q.pts) < size * 0.75 || polygonArea(q.pts) > size * 1.4) continue;
      const rooms = f.rooms.map(p => p === r ? { ...r, pts: q.pts } : p === q ? { ...q, pts: r.pts } : p), gain = reviewVastu({ ...doc, floors: doc.floors.map((g, k) => k === x.floor ? { ...g, rooms } : g) }, true).score - review.score;
      if (gain >= 2 && gain > (best?.gain ?? 0)) best = { name: q.name, gain };
    }
    if (best) { x.gain = best.gain; x.swap = `Changing places with ${best.name} would raise the score by about ${best.gain}. Check doors, windows and pipes first.`; }
  }
}

// Where on the drawing a finding belongs, for its marker.
export const spotOf = (doc: VastuDoc, x: VastuFinding): Pt | null => {
  const f = doc.floors[x.floor]; if (!f) return null;
  const r = f.rooms.find(q => q.id === x.room); if (r) return centroid(r.pts);
  const i = f.items.find(q => q.id === x.item) ?? f.openings.find(q => q.id === x.item); return i ? { x: i.x, y: i.y } : null;
};
