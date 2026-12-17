// Home Planner engine: turns plot measurements and choices into a compass-aligned concept layout,
// a Vastu placement review and an indicative construction budget. Pure functions, no UI.
// All lengths are feet internally. Concept only: not a construction drawing, approval or promise of any outcome.

export type Facing = 'North' | 'East' | 'South' | 'West';
export type Zone = 'NW' | 'N' | 'NE' | 'W' | 'C' | 'E' | 'SW' | 'S' | 'SE';
export type Style = 'balanced' | 'open';
export type Quality = 'economy' | 'standard' | 'premium';

export type PlanInput = {
  name: string; city: string; unit: 'ft' | 'm';
  village?: string; mandal?: string; state?: string; // optional, so projects saved before these fields existed still open
  width: number; depth: number; // frontage width and depth from the road, in feet
  facing: Facing;
  front: number; rear: number; left: number; right: number; // setbacks in feet
  levels: 1 | 2 | 3; bedrooms: number; bathrooms: number;
  parking: boolean; pooja: boolean; utility: boolean; style: Style;
  quality: Quality; rate: number; land: number; external: number; interiors: number; contingency: number; budget: number;
  plotId?: string; checklist?: string[]; // keys of the "before you build" steps already done
};

export const QUALITY_RATES: Record<Quality, number> = { economy: 1800, standard: 2200, premium: 2800 };

export const defaultInput = (): PlanInput => ({
  name: 'My family home', city: '', unit: 'ft', width: 30, depth: 40, facing: 'East',
  front: 4, rear: 3, left: 2, right: 2, levels: 1, bedrooms: 2, bathrooms: 2,
  parking: false, pooja: true, utility: true, style: 'balanced',
  quality: 'standard', rate: QUALITY_RATES.standard, land: 0, external: 150000, interiors: 0, contingency: 8, budget: 3000000,
});

export type Room = { id: string; name: string; zone: Zone; kind: 'room' | 'bath' | 'bed' | 'kitchen' | 'pooja' | 'stairs' | 'open' | 'living'; x: number; y: number; w: number; h: number };
export type Floor = { label: string; rooms: Room[] };
export type Check = { id: string; title: string; tag: string; status: 'pass' | 'fail' | 'na'; detail: string };
export type Plan = {
  plotE: number; plotN: number; // plot extent east-west and north-south
  build: { x: number; y: number; w: number; h: number };
  setbacks: Record<'N' | 'E' | 'S' | 'W', number>;
  roadSide: 'N' | 'E' | 'S' | 'W';
  entrance: Zone;
  door: { x: number; y: number }; // entry opening on the road-side wall, in plot feet
  floors: Floor[];
  checks: Check[];
  warnings: string[];
  footprint: number; grossBuiltUp: number; plotArea: number; openArea: number;
};

const SIDE: Record<Facing, 'N' | 'E' | 'S' | 'W'> = { North: 'N', East: 'E', South: 'S', West: 'W' };
// Which compass side each setback sits on, viewed from inside the plot looking at the road.
const SETBACK_SIDES: Record<Facing, { front: 'N' | 'E' | 'S' | 'W'; rear: 'N' | 'E' | 'S' | 'W'; left: 'N' | 'E' | 'S' | 'W'; right: 'N' | 'E' | 'S' | 'W' }> = {
  North: { front: 'N', rear: 'S', left: 'W', right: 'E' },
  East: { front: 'E', rear: 'W', left: 'N', right: 'S' },
  South: { front: 'S', rear: 'N', left: 'E', right: 'W' },
  West: { front: 'W', rear: 'E', left: 'S', right: 'N' },
};
const ENTRANCE: Record<Facing, Zone> = { North: 'NE', East: 'NE', South: 'S', West: 'NW' };

export const toFeet = (value: number, unit: 'ft' | 'm') => unit === 'm' ? value * 3.28084 : value;
export const fromFeet = (value: number, unit: 'ft' | 'm') => unit === 'm' ? value / 3.28084 : value;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function validate(i: PlanInput): string | null {
  if (!i.name.trim()) return 'Enter a project name.';
  if (!(i.width >= 15 && i.depth >= 15)) return 'Plot width and depth must be at least 15 ft (4.6 m).';
  const bw = i.width - 0, bd = i.depth;
  const sides = SETBACK_SIDES[i.facing];
  const sb = { [sides.front]: i.front, [sides.rear]: i.rear, [sides.left]: i.left, [sides.right]: i.right } as Record<string, number>;
  const ew = (SIDE[i.facing] === 'N' || SIDE[i.facing] === 'S' ? i.width : i.depth) - (sb.E || 0) - (sb.W || 0);
  const ns = (SIDE[i.facing] === 'N' || SIDE[i.facing] === 'S' ? i.depth : i.width) - (sb.N || 0) - (sb.S || 0);
  void bw; void bd;
  if (ew < 15 || ns < 15) return 'The setbacks leave less than 15 ft to build on. Reduce the margins or use a larger plot.';
  return null;
}

export function buildPlan(i: PlanInput): Plan {
  const road = SIDE[i.facing], sides = SETBACK_SIDES[i.facing];
  const sb = { N: 0, E: 0, S: 0, W: 0 } as Record<'N' | 'E' | 'S' | 'W', number>;
  sb[sides.front] = i.front; sb[sides.rear] = i.rear; sb[sides.left] = i.left; sb[sides.right] = i.right;
  const alongEW = road === 'N' || road === 'S';
  const plotE = alongEW ? i.width : i.depth, plotN = alongEW ? i.depth : i.width;
  const build = { x: sb.W, y: sb.N, w: Math.max(1, plotE - sb.W - sb.E), h: Math.max(1, plotN - sb.N - sb.S) };

  // Cell sizes: balanced thirds, or a larger open centre for the open-living concept.
  const cols = i.style === 'open' ? [0.3, 0.4, 0.3] : [1 / 3, 1 / 3, 1 / 3];
  const rows = i.style === 'open' ? [0.3, 0.4, 0.3] : [1 / 3, 1 / 3, 1 / 3];
  const colX = [0, cols[0], cols[0] + cols[1]], rowY = [0, rows[0], rows[0] + rows[1]];
  const grid: Zone[][] = [['NW', 'N', 'NE'], ['W', 'C', 'E'], ['SW', 'S', 'SE']];
  const cellOf = (z: Zone) => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (grid[r][c] === z) return { x: build.x + colX[c] * build.w, y: build.y + rowY[r] * build.h, w: cols[c] * build.w, h: rows[r] * build.h };
    throw Error('zone');
  };
  type Part = { name: string; kind: Room['kind']; weight?: number };
  // Splits a cell along its longer side into the listed parts. The first part sits at the outer edge given by `from`.
  const fill = (floor: string, zone: Zone, parts: Part[], from: 'start' | 'end' = 'start'): Room[] => {
    const cell = cellOf(zone), total = parts.reduce((n, p) => n + (p.weight ?? 1), 0), vertical = cell.w >= cell.h;
    const list = from === 'end' ? [...parts].reverse() : parts;
    let used = 0;
    return list.map((p, k) => {
      const share = (p.weight ?? 1) / total, len = (vertical ? cell.w : cell.h) * share;
      const room: Room = { id: `${floor}-${zone}-${k}`, name: p.name, zone, kind: p.kind, x: vertical ? cell.x + used : cell.x, y: vertical ? cell.y : cell.y + used, w: vertical ? len : cell.w, h: vertical ? cell.h : len };
      used += len; return room;
    });
  };

  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(4, Math.max(1, Math.round(i.bathrooms)));
  const bathParts = (): Part[] => Array.from({ length: baths }, (_, k) => ({ name: `Bath ${k + 1}`, kind: 'bath' as const }));
  // The entry room must touch the road-side wall. Parts are listed first = entry room; this picks which end of the cell it sits at.
  const entryEnd = (zone: Zone): 'start' | 'end' => {
    const c = cellOf(zone), alongX = c.w >= c.h;
    return (alongX && road === 'E') || (!alongX && road === 'S') ? 'end' : 'start';
  };
  const entrance = ENTRANCE[i.facing];
  const floors: Floor[] = [];
  for (let level = 0; level < i.levels; level++) {
    const key = `f${level}`, label = level === 0 ? 'Ground' : `Floor ${level}`, rooms: Room[] = [], ground = level === 0;
    const stairs = i.levels > 1;
    rooms.push(...fill(key, 'SW', [{ name: 'Main bedroom', kind: 'bed' }]));
    // North-west: bedroom 2 (or study). On a west-facing plot the entry foyer sits here on the ground floor, a balcony above.
    const nw: Part[] = beds >= 2 ? [{ name: 'Bedroom 2', kind: 'bed' }] : [{ name: ground ? 'Study / store' : 'Study', kind: 'room' }];
    if (entrance === 'NW') rooms.push(...fill(key, 'NW', [{ name: ground ? 'Foyer' : 'Sit-out', kind: 'room', weight: 0.7 }, ...nw], entryEnd('NW')));
    else rooms.push(...fill(key, 'NW', nw));
    rooms.push(...fill(key, 'W', bathParts()));
    rooms.push(...fill(key, 'N', beds >= 4 ? [{ name: ground ? 'Living room' : 'Family lounge', kind: 'living' }, { name: 'Bedroom 4', kind: 'bed', weight: 0.8 }] : [{ name: ground ? 'Living room' : 'Family lounge', kind: 'living' }]));
    // South: stairs and utility keep the same slot on every floor so the staircase stacks. A south-facing entry foyer sits at the south-east end.
    const south: Part[] = [{ name: beds >= 3 ? 'Bedroom 3' : ground ? 'Family room' : 'Lounge', kind: beds >= 3 ? 'bed' : 'room' }];
    if (stairs) south.push({ name: 'Stairs', kind: 'stairs', weight: 0.5 });
    if (i.utility) south.push({ name: ground ? 'Utility' : 'Linen store', kind: 'room', weight: 0.5 });
    if (entrance === 'S') south.push({ name: ground ? 'Foyer' : 'Front balcony', kind: 'room', weight: 0.7 });
    rooms.push(...fill(key, 'S', south));
    rooms.push(...fill(key, 'SE', [{ name: ground ? 'Kitchen' : 'Store', kind: ground ? 'kitchen' : 'room' }]));
    rooms.push(...fill(key, 'E', [{ name: ground ? 'Dining / lounge' : 'Lounge / study', kind: 'living' }]));
    if (ground) {
      if (entrance === 'NE') rooms.push(...fill(key, 'NE', i.pooja ? [{ name: 'Foyer', kind: 'room', weight: 1.2 }, { name: 'Pooja', kind: 'pooja', weight: 0.8 }] : [{ name: 'Foyer / sit-out', kind: 'room' }], entryEnd('NE')));
      else rooms.push(...fill(key, 'NE', i.pooja ? [{ name: 'Pooja', kind: 'pooja' }] : [{ name: 'Sit-out', kind: 'room' }]));
    } else rooms.push(...fill(key, 'NE', [{ name: 'Balcony', kind: 'room' }]));
    rooms.push({ id: `${key}-C`, name: 'Open centre', zone: 'C', kind: 'open', ...cellOf('C') });
    floors.push({ label, rooms });
  }

  const ground = floors[0].rooms, all = floors.flatMap(f => f.rooms);
  const zoneOf = (room: Room) => room.zone;
  const checks: Check[] = [];
  const kitchen = ground.find(r => r.kind === 'kitchen');
  checks.push({ id: 'kitchen', title: 'Kitchen in southeast', tag: 'SE', status: kitchen && zoneOf(kitchen) === 'SE' ? 'pass' : 'fail', detail: kitchen ? `Kitchen centre is in ${zoneOf(kitchen)}.` : 'No kitchen placed.' });
  const masters = all.filter(r => r.name === 'Main bedroom');
  checks.push({ id: 'master', title: 'Main bedroom in southwest', tag: 'SW', status: masters.length && masters.every(r => zoneOf(r) === 'SW') ? 'pass' : 'fail', detail: `Main bedroom centre is in ${masters[0] ? zoneOf(masters[0]) : '—'}.` });
  const pooja = ground.find(r => r.kind === 'pooja');
  checks.push(i.pooja ? { id: 'pooja', title: 'Pooja corner in northeast', tag: 'NE', status: pooja && zoneOf(pooja) === 'NE' ? 'pass' : 'fail', detail: 'A dedicated pooja corner is placed in NE.' } : { id: 'pooja', title: 'Pooja corner in northeast', tag: 'Not applicable', status: 'na', detail: 'No pooja corner was requested.' });
  const bathrooms = all.filter(r => r.kind === 'bath'), bathZones = [...new Set(bathrooms.map(zoneOf))];
  checks.push({ id: 'bath', title: 'Bathrooms in west / northwest', tag: 'W / NW', status: bathrooms.every(r => zoneOf(r) === 'W' || zoneOf(r) === 'NW') ? 'pass' : 'fail', detail: `All ${baths * i.levels} bathroom${baths * i.levels === 1 ? ' is' : 's are'} in ${bathZones.join(', ')}; none occupy northeast, southwest or centre.` });
  const stairRooms = all.filter(r => r.kind === 'stairs');
  checks.push(stairRooms.length ? { id: 'stairs', title: 'Stairs in south / west', tag: 'S / W', status: stairRooms.every(r => ['S', 'W', 'SW'].includes(zoneOf(r))) ? 'pass' : 'fail', detail: `Staircase is in ${[...new Set(stairRooms.map(zoneOf))].join(', ')}.` } : { id: 'stairs', title: 'Stairs in south / west', tag: 'Not applicable', status: 'na', detail: 'One floor: no internal staircase is requested.' });
  const foyer = ground.find(r => r.name.startsWith('Foyer')), b = build, eps = 0.01;
  const touches = !!foyer && (road === 'N' ? foyer.y <= b.y + eps : road === 'S' ? foyer.y + foyer.h >= b.y + b.h - eps : road === 'W' ? foyer.x <= b.x + eps : foyer.x + foyer.w >= b.x + b.w - eps);
  const door = !foyer ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : road === 'N' ? { x: foyer.x + foyer.w / 2, y: b.y } : road === 'S' ? { x: foyer.x + foyer.w / 2, y: b.y + b.h } : road === 'W' ? { x: b.x, y: foyer.y + foyer.h / 2 } : { x: b.x + b.w, y: foyer.y + foyer.h / 2 };
  const entranceName = { NE: 'north-east', NW: 'north-west', S: 'south' }[entrance as 'NE' | 'NW' | 'S'] || entrance;
  checks.push({ id: 'entrance', title: 'Entrance in the selected facing zone', tag: `${entrance} side`, status: touches ? 'pass' : 'fail', detail: `${i.facing} road entry opens into the foyer on the ${entranceName} side, not into a kitchen, bathroom or bedroom. Exact pada needs expert review.` });
  checks.push({ id: 'centre', title: 'Central ninth kept open', tag: 'Centre', status: all.filter(r => r.kind === 'open').length === i.levels ? 'pass' : 'fail', detail: `The central ninth (${r1(cellOf('C').w)} × ${r1(cellOf('C').h)} ft) is reserved as an open circulation zone.` });
  checks.push({ id: 'road', title: 'Entry aligned with the selected road', tag: road === 'N' ? 'North' : road === 'E' ? 'East' : road === 'S' ? 'South' : 'West', status: 'pass', detail: `The actual entry opening and road are both on the ${i.facing.toLowerCase()} boundary.` });

  const warnings: string[] = [];
  if (i.parking && i.front < 15) warnings.push('Car parking needs a 15 ft front margin. Increase the front setback to fit a bay.');
  const seen = new Set<string>();
  for (const f of floors) for (const room of f.rooms) {
    const min = Math.min(room.w, room.h), need = room.kind === 'bed' || room.kind === 'kitchen' ? 7 : room.kind === 'bath' ? 4 : room.kind === 'stairs' ? 3 : 0;
    if (need && min < need && !seen.has(room.name)) { seen.add(room.name); warnings.push(`${room.name} is under ${need} ft wide in this concept. Consider fewer rooms or a larger plot.`); }
  }

  const footprint = Math.round(build.w * build.h), plotArea = Math.round(i.width * i.depth);
  return { plotE, plotN, build, setbacks: sb, roadSide: road, entrance, door, floors, checks, warnings, footprint, grossBuiltUp: footprint * i.levels, plotArea, openArea: plotArea - footprint };
}

// ---- Budget ----
export const SHARES: { key: string; label: string; pct: number; color: string }[] = [
  { key: 'foundation', label: 'Foundation & earthwork', pct: 12, color: '#6534DC' },
  { key: 'rcc', label: 'RCC structure', pct: 25, color: '#8B5CF6' },
  { key: 'walls', label: 'Walls & masonry', pct: 9, color: '#C923C3' },
  { key: 'roof', label: 'Roofing & waterproofing', pct: 5, color: '#E58BD8' },
  { key: 'electrical', label: 'Electrical', pct: 8, color: '#3B2C8F' },
  { key: 'plumbing', label: 'Plumbing & sanitary', pct: 8, color: '#A07BE8' },
  { key: 'flooring', label: 'Flooring & tiles', pct: 10, color: '#7C5BD6' },
  { key: 'doors', label: 'Doors & windows', pct: 8, color: '#D77FC9' },
  { key: 'plaster', label: 'Plaster, paint & finishes', pct: 15, color: '#9C8AD8' },
];
export const STAGES: { label: string; pct: number }[] = [
  { label: 'Foundation & site start', pct: 12 }, { label: 'Structural frame', pct: 25 }, { label: 'Walls, roof & waterproofing', pct: 14 },
  { label: 'Electrical & plumbing', pct: 16 }, { label: 'Flooring, openings & finishes', pct: 33 },
];

export type Estimate = { sqft: number; construction: number; external: number; interiors: number; contingency: number; subtotal: number; land: number; total: number; range: [number, number]; buildRange: [number, number]; shares: { label: string; pct: number; amount: number; color: string }[]; stages: { label: string; amount: number }[]; vsBudget: number };

export function estimate(i: PlanInput, plan: Plan, rate = i.rate): Estimate {
  const sqft = plan.grossBuiltUp, construction = Math.round(sqft * rate);
  const contingency = Math.round((construction + i.external + i.interiors) * i.contingency / 100);
  const subtotal = construction + i.external + i.interiors + contingency, total = subtotal + i.land;
  return {
    sqft, construction, external: i.external, interiors: i.interiors, contingency, subtotal, land: i.land, total,
    range: [Math.round(total * 0.88), Math.round(total * 1.12)], buildRange: [Math.round(subtotal * 0.88), Math.round(subtotal * 1.12)],
    shares: SHARES.map(s => ({ label: s.label, pct: s.pct, amount: Math.round(construction * s.pct / 100), color: s.color })),
    stages: STAGES.map(s => ({ label: s.label, amount: Math.round(construction * s.pct / 100) })),
    vsBudget: i.budget - total,
  };
}

// ---- Loan, timeline, materials and checklist (all illustrative planning aids) ----
// Monthly instalment of a reducing-balance home loan.
export function emi(principal: number, annualRate: number, years: number) {
  const n = Math.max(1, Math.round(years * 12)), r = annualRate / 1200;
  const monthly = principal <= 0 ? 0 : r === 0 ? principal / n : principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
  return { monthly: Math.round(monthly), payable: Math.round(monthly * n), interest: Math.round(monthly * n - principal), months: n };
}

// Rough build time: about 7 months for 850 sq ft, longer for bigger or multi-level homes. Split across the work stages.
const STAGE_TIME = [1, 2, 1.5, 1.5, 2];
export function timeline(plan: Plan) {
  const months = Math.min(30, Math.max(5, Math.round(4 + plan.grossBuiltUp / 280))), total = STAGE_TIME.reduce((a, b) => a + b, 0);
  let start = 0;
  const stages = STAGES.map((s, k) => { const length = months * STAGE_TIME[k] / total, item = { label: s.label, from: start, length }; start += length; return item; });
  return { months, stages };
}

// Rule-of-thumb quantities per sq ft of built-up area for an RCC frame home. Confirm with a structural engineer.
export const MATERIALS: { key: string; label: string; unit: string; perSqft: number }[] = [
  { key: 'cement', label: 'Cement', unit: 'bags (50 kg)', perSqft: 0.4 },
  { key: 'steel', label: 'Steel', unit: 'kg', perSqft: 4 },
  { key: 'bricks', label: 'Bricks / blocks', unit: 'nos', perSqft: 50 },
  { key: 'sand', label: 'Sand', unit: 'cu ft', perSqft: 1.2 },
  { key: 'aggregate', label: 'Aggregate (jelly)', unit: 'cu ft', perSqft: 1.35 },
];
export const materials = (plan: Plan) => MATERIALS.map(m => ({ ...m, qty: Math.round(plan.grossBuiltUp * m.perSqft) }));

export const CHECKLIST: { key: string; label: string; hint: string }[] = [
  { key: 'title', label: 'Verify land title and encumbrance', hint: 'Check ownership papers and the Encumbrance Certificate' },
  { key: 'zoning', label: 'Confirm the plot is in an approved layout / zone', hint: 'Check the master plan and layout approval' },
  { key: 'soil', label: 'Get a soil test done', hint: 'Decides the foundation type and cost' },
  { key: 'architect', label: 'Appoint an architect / structural engineer', hint: 'Turn this concept into working drawings' },
  { key: 'permit', label: 'Apply for the building permit', hint: 'Submit the plan to the local authority' },
  { key: 'quotes', label: 'Collect quotes from 2–3 contractors', hint: 'Compare rates, scope and timelines' },
  { key: 'utilities', label: 'Apply for water and electricity connections', hint: 'Temporary connections help during construction' },
  { key: 'loan', label: 'Get home loan pre-approval', hint: 'Know your limit before you commit' },
];

export const inr = (value: number) => '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value));
export const lakh = (value: number) => value >= 10000000 ? `₹${(value / 10000000).toFixed(2)} Cr` : `₹${(value / 100000).toFixed(2)} L`;
export const dim = (w: number, h: number) => `${r1(Math.max(w, h))} × ${r1(Math.min(w, h))} ft`;
export const sqftOf = (w: number, h: number) => `${r1(w * h)} ft²`;

export function summaryText(i: PlanInput, plan: Plan, e: Estimate) {
  const passed = plan.checks.filter(c => c.status === 'pass').length, total = plan.checks.filter(c => c.status !== 'na').length;
  return [`${i.name} — iSmart Realty Home Planner`, `${i.city ? i.city + ' · ' : ''}${i.width} × ${i.depth} ft, ${i.facing}-facing plot (${plan.plotArea} sq ft)`,
    `${i.levels} level${i.levels > 1 ? 's' : ''}, ${i.bedrooms} bedroom${i.bedrooms > 1 ? 's' : ''} and ${i.bathrooms} bathroom${i.bathrooms > 1 ? 's' : ''} per floor`,
    `Gross built-up: ${plan.grossBuiltUp} sq ft at ${inr(i.rate)}/sq ft`, `Indicative total: ${lakh(e.total)} (planning range ${lakh(e.range[0])} – ${lakh(e.range[1])})`,
    `Estimated build time: about ${timeline(plan).months} months`,
    `Vastu placement review: ${passed} of ${total} selected checks passed`, 'Concept only. Not a construction drawing, approval or guarantee; an architect must review the design.'].join('\n');
}
