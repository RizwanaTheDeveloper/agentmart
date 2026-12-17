// Home Planner engine: turns plot measurements and choices into a dimensioned, compass-aligned concept layout
// (real wall thickness, doors, windows), a geometry-based Vastu review and an indicative construction budget.
// Pure functions, no UI. All lengths are feet internally; x runs east, y runs south (north is up).
// Concept only: not a construction drawing, approval or promise of any outcome.

export type Facing = 'North' | 'East' | 'South' | 'West';
export type Zone = 'NW' | 'N' | 'NE' | 'W' | 'C' | 'E' | 'SW' | 'S' | 'SE';
export type Style = 'balanced' | 'open';
export type Quality = 'economy' | 'standard' | 'premium';
type Side = 'N' | 'E' | 'S' | 'W';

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

// Saved projects from older versions may lack newer fields or hold bad numbers: fill from defaults.
export function normalizeInput(raw: Partial<PlanInput> | null | undefined): PlanInput {
  const d = defaultInput(), r = (raw || {}) as Partial<PlanInput>, out = { ...d, ...r } as PlanInput;
  for (const k of ['width', 'depth', 'front', 'rear', 'left', 'right', 'rate', 'land', 'external', 'interiors', 'contingency', 'budget', 'bedrooms', 'bathrooms'] as const) if (!Number.isFinite(out[k])) out[k] = d[k] as never;
  if (![1, 2, 3].includes(out.levels)) out.levels = 1;
  return out;
}

// ---- Unit conversion (one place, used by every screen) ----
export const FT_PER_M = 1 / 0.3048;
export const SQFT_PER_SQM = FT_PER_M * FT_PER_M;
export const SQFT_PER_SQYD = 9;
export const toFeet = (value: number, unit: 'ft' | 'm') => unit === 'm' ? value * FT_PER_M : value;
export const fromFeet = (value: number, unit: 'ft' | 'm') => unit === 'm' ? value / FT_PER_M : value;
export const sqftToSqm = (v: number) => v / SQFT_PER_SQM;
export const sqftToSqyd = (v: number) => v / SQFT_PER_SQYD;
const r1 = (n: number) => Math.round(n * 10) / 10;

// ---- Geometry configuration (nothing below is hardcoded to one plan) ----
export const PLAN_CONFIG = {
  extWall: 0.75, intWall: 0.375, // 9 in external, 4.5 in internal walls
  door: 3, bathDoor: 2.5, mainDoor: 3.5, window: 4, smallWindow: 2, kitchenWindow: 3,
  minClear: { bed: 7.5, master: 7.5, kitchen: 5.9, bath: 4, living: 6.5, pooja: 2.5, stairs: 3.5, room: 3.5, utility: 3 } as Record<string, number>,
  minArea: { bed: 70, kitchen: 40, bath: 18 } as Record<string, number>,
  rowClear: [8, 6.5, 8], colClear: [8, 8, 8], // smallest clear size wanted for the top/middle/bottom rows and left/middle/right columns
  bayW: 9, bayLen: 15, // car bay, ft
  minBuild: 15,
};
export type PlanConfig = typeof PLAN_CONFIG;

export type Rect = { x: number; y: number; w: number; h: number };
export type RoomKind = 'room' | 'bath' | 'bed' | 'kitchen' | 'pooja' | 'stairs' | 'open' | 'living';
export type RoomCat = 'habitable' | 'service' | 'circulation';
// x, y, w, h are the cell between wall centre-lines (outer face on the boundary). `inner` is the clear usable room after wall thickness.
export type Room = { id: string; name: string; zone: Zone; vz: Zone; kind: RoomKind; cat: RoomCat; x: number; y: number; w: number; h: number; inner: Rect; area: number };
export type Door = { id: string; room: string; from: string | null; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; swing: { x: number; y: number }; hinge: 'lo' | 'hi'; entry?: boolean };
export type Opening = { id: string; room: string; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; type: 'window' | 'vent' };
export type FloorArea = { gross: number; usable: number; circulation: number; walls: number };
export type Floor = { label: string; rooms: Room[]; doors: Door[]; windows: Opening[]; area: FloorArea };
export type CheckStatus = 'pass' | 'fail' | 'warn' | 'na';
export type Check = { id: string; title: string; tag: string; status: CheckStatus; detail: string };
export type Issue = { id: string; level: 'error' | 'warn'; message: string };
export type Alternative = { bedrooms: number; bathrooms: number; utility: boolean; note: string };
export type Plan = {
  plotE: number; plotN: number; // plot extent east-west and north-south
  build: Rect;
  setbacks: Record<Side, number>;
  roadSide: Side;
  entrance: Zone;
  door: { x: number; y: number }; // entry opening on the road-side wall, in plot feet
  floors: Floor[];
  checks: Check[];
  issues: Issue[];
  alternative: Alternative | null;
  warnings: string[];
  cols: number[]; rows: number[]; // cell boundaries in plot feet, for dimension chains
  parking: (Rect & { fits: boolean }) | null;
  footprint: number; grossBuiltUp: number; plotArea: number; openArea: number;
  wallsTotal: number; usableTotal: number; circulationTotal: number;
};

const SIDE: Record<Facing, Side> = { North: 'N', East: 'E', South: 'S', West: 'W' };
// Which compass side each setback sits on, viewed from inside the plot looking at the road.
const SETBACK_SIDES: Record<Facing, { front: Side; rear: Side; left: Side; right: Side }> = {
  North: { front: 'N', rear: 'S', left: 'W', right: 'E' },
  East: { front: 'E', rear: 'W', left: 'N', right: 'S' },
  South: { front: 'S', rear: 'N', left: 'E', right: 'W' },
  West: { front: 'W', rear: 'E', left: 'S', right: 'N' },
};
const ENTRANCE: Record<Facing, Zone> = { North: 'NE', East: 'NE', South: 'S', West: 'W' };
const EPS = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;

// Compass side that each setback field sits on for a plot facing `facing`.
export function setbackSides(facing: Facing, i: Pick<PlanInput, 'front' | 'rear' | 'left' | 'right'>): Record<Side, number> {
  const s = SETBACK_SIDES[facing], sb = { N: 0, E: 0, S: 0, W: 0 } as Record<Side, number>;
  sb[s.front] = i.front; sb[s.rear] = i.rear; sb[s.left] = i.left; sb[s.right] = i.right;
  return sb;
}
export function plotExtent(i: Pick<PlanInput, 'width' | 'depth' | 'facing'>) {
  const alongEW = SIDE[i.facing] === 'N' || SIDE[i.facing] === 'S';
  return { plotE: alongEW ? i.width : i.depth, plotN: alongEW ? i.depth : i.width };
}
export function buildableRect(i: PlanInput): Rect {
  const sb = setbackSides(i.facing, i), { plotE, plotN } = plotExtent(i);
  return { x: sb.W, y: sb.N, w: plotE - sb.W - sb.E, h: plotN - sb.N - sb.S };
}

export function validate(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): string | null {
  if (!i.name.trim()) return 'Enter a project name.';
  const nums: [string, number][] = [['Plot width', i.width], ['Plot depth', i.depth], ['Front margin', i.front], ['Rear margin', i.rear], ['Left margin', i.left], ['Right margin', i.right]];
  for (const [label, v] of nums) if (!Number.isFinite(v)) return `${label} must be a number.`;
  if (!(i.width >= cfg.minBuild && i.depth >= cfg.minBuild)) return 'Plot width and depth must be at least 15 ft (4.6 m).';
  for (const [label, v] of nums.slice(2)) if (v < 0) return `${label} cannot be negative.`;
  const b = buildableRect(i);
  if (b.w < cfg.minBuild || b.h < cfg.minBuild) return `The setbacks leave ${r1(Math.max(0, b.w))} × ${r1(Math.max(0, b.h))} ft to build on; at least ${cfg.minBuild} ft each way is needed. Reduce the margins or use a larger plot.`;
  return null;
}

type Part = { name: string; kind: RoomKind; weight?: number; size?: number };

// Splits a cell along `axis` into the listed parts, ascending in x (west to east) or y (north to south).
// Parts with `size` take that many feet; the rest share what remains by weight.
function split(cell: Rect, parts: Part[], axis: 'x' | 'y'): Rect[] {
  const len = axis === 'x' ? cell.w : cell.h;
  const fixed = parts.reduce((n, p) => n + (p.size ?? 0), 0), wsum = parts.reduce((n, p) => n + (p.size === undefined ? (p.weight ?? 1) : 0), 0);
  const scale = wsum === 0 ? (fixed ? len / fixed : 1) : fixed > len * 0.7 ? len * 0.7 / fixed : 1, rest = Math.max(0, len - fixed * scale);
  let used = 0;
  return parts.map(p => {
    const l = p.size !== undefined ? p.size * scale : wsum ? rest * (p.weight ?? 1) / wsum : 0;
    const rect = axis === 'x' ? { x: cell.x + used, y: cell.y, w: l, h: cell.h } : { x: cell.x, y: cell.y + used, w: cell.w, h: l };
    used += l; return rect;
  });
}

// Bathrooms: stack along the wall when each bath stays wide enough, otherwise use columns.
function bathGrid(cell: Rect, n: number, minClear: number, wall: number): Rect[] {
  let best = 1, bestMin = -1;
  for (let cols = 1; cols <= Math.min(n, 3); cols++) {
    const rows = Math.ceil(n / cols), m = Math.min(cell.w / cols, cell.h / rows) - wall;
    if (m >= minClear) { best = cols; bestMin = m; break; }
    if (m > bestMin) { best = cols; bestMin = m; }
  }
  const rows = Math.ceil(n / best), out: Rect[] = [];
  for (let k = 0; k < n; k++) {
    const c = Math.floor(k / rows), inCol = Math.min(rows, n - c * rows), rr = k % rows;
    out.push({ x: cell.x + c * cell.w / best, y: cell.y + rr * cell.h / inCol, w: cell.w / best, h: cell.h / inCol });
  }
  return out;
}

export function zoneOfRect(r: Rect, b: Rect): Zone {
  const grid: Zone[][] = [['NW', 'N', 'NE'], ['W', 'C', 'E'], ['SW', 'S', 'SE']];
  let best: Zone = 'C', bestA = -1;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const x0 = b.x + b.w * col / 3, x1 = b.x + b.w * (col + 1) / 3, y0 = b.y + b.h * row / 3, y1 = b.y + b.h * (row + 1) / 3;
    const a = Math.max(0, Math.min(r.x + r.w, x1) - Math.max(r.x, x0)) * Math.max(0, Math.min(r.y + r.h, y1) - Math.max(r.y, y0));
    if (a > bestA + EPS) { bestA = a; best = grid[row][col]; }
  }
  return best;
}
const overlapArea = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const dirWord = (z: Zone) => ({ NW: 'north-west', N: 'north', NE: 'north-east', W: 'west', C: 'centre', E: 'east', SW: 'south-west', S: 'south', SE: 'south-east' })[z];

function catOf(name: string, kind: RoomKind): RoomCat {
  if (kind === 'open' || kind === 'stairs' || /^(Foyer|Sit-out|Balcony)/.test(name)) return 'circulation';
  if (kind === 'bath' || kind === 'kitchen' || kind === 'pooja' || /^(Utility|Linen|Store)/.test(name)) return 'service';
  return 'habitable';
}
const isTransit = (r: Room) => r.kind === 'open' || r.kind === 'living' || r.kind === 'stairs' || r.name.startsWith('Foyer');

export function buildPlan(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Plan {
  const road = SIDE[i.facing], sb = setbacksOf(i), { plotE, plotN } = plotExtent(i);
  const rawBuild = buildableRect(i), build: Rect = { x: sb.W, y: sb.N, w: Math.max(1, rawBuild.w), h: Math.max(1, rawBuild.h) };
  const te = cfg.extWall, ti = cfg.intWall;

  // Column and row sizes: each gets the clear size it needs plus walls, and the spare length is shared by style.
  const base = i.style === 'open' ? [0.3, 0.4, 0.3] : [1 / 3, 1 / 3, 1 / 3];
  const sizes = (total: number, clear: number[]) => {
    const need = clear.map((c, k) => c + (k === 1 ? ti : te + ti / 2)), slack = total - need.reduce((a, b) => a + b, 0);
    return slack >= 0 ? need.map((n, k) => n + slack * base[k]) : base.map(f => f * total);
  };
  const colW = sizes(build.w, cfg.colClear), rowH = sizes(build.h, cfg.rowClear);
  const cols = [build.x, build.x + colW[0], build.x + colW[0] + colW[1], build.x + build.w];
  const rows = [build.y, build.y + rowH[0], build.y + rowH[0] + rowH[1], build.y + build.h];
  const grid: Zone[][] = [['NW', 'N', 'NE'], ['W', 'C', 'E'], ['SW', 'S', 'SE']];
  const cellOf = (z: Zone): Rect => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (grid[r][c] === z) return { x: cols[c], y: rows[r], w: colW[c], h: rowH[r] };
    throw Error('zone');
  };

  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(4, Math.max(1, Math.round(i.bathrooms)));
  const entrance = ENTRANCE[i.facing], alongRoad: 'x' | 'y' = road === 'N' || road === 'S' ? 'x' : 'y';
  const floors: Floor[] = [], issues: Issue[] = [];
  const issue = (id: string, level: Issue['level'], message: string) => { if (!issues.some(x => x.id === id)) issues.push({ id, level, message }); };

  for (let level = 0; level < i.levels; level++) {
    const key = `f${level}`, label = level === 0 ? 'Ground' : `Floor ${level}`, ground = level === 0, stairs = i.levels > 1;
    const rooms: Room[] = [];
    const put = (zone: Zone, parts: Part[], rects: Rect[]) => parts.forEach((p, k) => {
      const c = rects[k];
      rooms.push({ id: `${key}-${zone}-${k}`, name: p.name, zone, vz: zone, kind: p.kind, cat: catOf(p.name, p.kind), x: c.x, y: c.y, w: c.w, h: c.h, inner: { ...c }, area: 0 });
    });
    const lay = (zone: Zone, parts: Part[], axis: 'x' | 'y') => put(zone, parts, split(cellOf(zone), parts, axis));

    lay('SW', [{ name: 'Main bedroom', kind: 'bed' }], 'x');
    const bed2: Part = beds >= 2 ? { name: 'Bedroom 2', kind: 'bed' } : { name: ground ? 'Study / store' : 'Study', kind: 'room' };
    const livingName = ground ? 'Living room' : 'Family lounge';
    // A west-facing entry opens into an open foyer and living room in the west cell; the bathrooms move to the north-west corner and the bedrooms use the north cell.
    // Baths: stacked along the west wall, or in columns when that would make them too narrow.
    const bathParts: Part[] = Array.from({ length: baths }, (_, k) => ({ name: `Bath ${k + 1}`, kind: 'bath' as const }));
    const westEntry = entrance === 'W';
    if (westEntry) put('NW', bathParts, bathGrid(cellOf('NW'), baths, cfg.minClear.bath, te + ti / 2));
    else lay('NW', [bed2], 'x');
    if (westEntry) lay('W', [{ name: ground ? 'Foyer / living' : 'Family lounge', kind: 'living' }], 'y');
    else put('W', bathParts, bathGrid(cellOf('W'), baths, cfg.minClear.bath, te + ti / 2));
    const northParts: Part[] = westEntry ? (beds >= 4 ? [bed2, { name: 'Bedroom 4', kind: 'bed' }] : [bed2]) : beds >= 4 ? [{ name: 'Bedroom 4', kind: 'bed', weight: 0.8 }, { name: livingName, kind: 'living' }] : [{ name: livingName, kind: 'living' }];
    lay('N', northParts, 'x');
    // South: stairs keep the same slot on every floor so the staircase stacks. A south-facing entry foyer sits at the east end.
    // The filler family room is dropped (never a bedroom) when the foyer and stairs leave it too narrow.
    const fixedS = (stairs ? 4.5 : 0) + (entrance === 'S' ? 4.5 : 0), mainFits = cellOf('S').w - fixedS >= cfg.minClear.living + te + ti / 2 + 0.5;
    const south: Part[] = [];
    if (beds >= 3 || mainFits || !fixedS) south.push({ name: beds >= 3 ? 'Bedroom 3' : ground ? 'Family room' : 'Lounge', kind: beds >= 3 ? 'bed' : 'living' });
    if (stairs) south.push({ name: 'Stairs', kind: 'stairs', size: 4.5 });
    if (entrance === 'S') south.push(south.length ? { name: ground ? 'Foyer' : 'Front balcony', kind: 'room', size: 4.5 } : { name: ground ? 'Foyer / family room' : 'Front balcony', kind: 'room' });
    lay('S', south, 'x');
    // Utility sits beside the kitchen (a linen store beside the store room upstairs) at the east end of the south-east cell.
    lay('SE', i.utility ? [{ name: ground ? 'Kitchen' : 'Store', kind: ground ? 'kitchen' : 'room' }, { name: ground ? 'Utility' : 'Linen store', kind: 'room', size: 4 }] : [{ name: ground ? 'Kitchen' : 'Store', kind: ground ? 'kitchen' : 'room' }], 'x');
    lay('E', [{ name: ground ? 'Dining / lounge' : 'Lounge / study', kind: 'living' }], 'y');
    if (ground) {
      if (entrance === 'NE') {
        const pooja: Part = { name: 'Pooja', kind: 'pooja', size: 3.6 }, foyer: Part = { name: 'Foyer', kind: 'room' };
        // Foyer on the road wall towards the middle of the frontage, pooja in the north-east corner.
        if (i.pooja) lay('NE', alongRoad === 'y' ? [pooja, foyer] : [foyer, pooja], alongRoad);
        else lay('NE', [{ name: 'Foyer / sit-out', kind: 'room' }], 'x');
      } else lay('NE', i.pooja ? [{ name: 'Study / sit-out', kind: 'room' }, { name: 'Pooja', kind: 'pooja', size: 4 }] : [{ name: 'Sit-out', kind: 'room' }], 'x');
    } else lay('NE', [{ name: 'Balcony', kind: 'room' }], 'x');
    put('C', [{ name: 'Open centre', kind: 'open' }], [cellOf('C')]);
    rooms.find(r => r.kind === 'open')!.id = `${key}-C`;
    floors.push({ label, rooms, doors: [], windows: [], area: { gross: 0, usable: 0, circulation: 0, walls: 0 } });
  }

  // ---- Clear sizes after wall thickness, geometric Vastu zone, minimum-size issues ----
  const onEdge = (r: Rect) => ({ N: near(r.y, build.y), S: near(r.y + r.h, build.y + build.h), W: near(r.x, build.x), E: near(r.x + r.w, build.x + build.w) });
  const footprint = build.w * build.h;
  for (const f of floors) {
    for (const r of f.rooms) {
      const e = onEdge(r), l = e.W ? te : ti / 2, rt = e.E ? te : ti / 2, tp = e.N ? te : ti / 2, bt = e.S ? te : ti / 2;
      r.inner = { x: r.x + l, y: r.y + tp, w: Math.max(0, r.w - l - rt), h: Math.max(0, r.h - tp - bt) };
      r.area = r.inner.w * r.inner.h; r.vz = zoneOfRect(r, build);
      if (r.kind === 'open') continue;
      const min = Math.min(r.inner.w, r.inner.h), group = r.name === 'Main bedroom' ? 'master' : /^(Utility|Linen|Store)/.test(r.name) ? 'utility' : r.kind;
      const need = cfg.minClear[group] ?? 0, areaNeed = cfg.minArea[r.kind] ?? 0;
      if (need && min < need - 1e-6) issue(`min-${r.name}`, 'error', `${r.name} is only ${r1(min)} ft wide inside the walls; at least ${need} ft is needed.`);
      else if (areaNeed && r.area < areaNeed - 1e-6) issue(`area-${r.name}`, 'error', `${r.name} is only ${Math.round(r.area)} sq ft inside the walls; at least ${areaNeed} sq ft is needed.`);
    }
    const sum = (cat: RoomCat[]) => f.rooms.filter(r => cat.includes(r.cat)).reduce((n, r) => n + r.area, 0);
    const clear = f.rooms.reduce((n, r) => n + r.area, 0);
    f.area = { gross: footprint, usable: sum(['habitable', 'service']), circulation: sum(['circulation']), walls: footprint - clear };
  }

  // ---- Doors: each room opens towards the entry foyer through rooms that people may pass through ----
  const shared = (a: Room, b: Room) => {
    if (near(a.x + a.w, b.x) || near(b.x + b.w, a.x)) {
      const lo = Math.max(a.y, b.y), hi = Math.min(a.y + a.h, b.y + b.h);
      if (hi - lo > EPS) return { wall: 'v' as const, at: near(a.x + a.w, b.x) ? b.x : a.x, lo, hi };
    }
    if (near(a.y + a.h, b.y) || near(b.y + b.h, a.y)) {
      const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w);
      if (hi - lo > EPS) return { wall: 'h' as const, at: near(a.y + a.h, b.y) ? b.y : a.y, lo, hi };
    }
    return null;
  };
  const doorWidth = (r: Room) => r.kind === 'bath' || r.kind === 'pooja' ? cfg.bathDoor : cfg.door;
  let entryDoor: Door | null = null;
  for (const f of floors) {
    const ground = f === floors[0];
    const start = f.rooms.find(r => r.name.startsWith('Foyer')) || f.rooms.find(r => r.kind === 'living') || f.rooms[0];
    const dist = new Map<string, number>(), parent = new Map<string, Room | null>();
    const open = [start]; dist.set(start.id, 0); parent.set(start.id, null);
    const done = new Set<string>();
    while (open.length) {
      open.sort((a, b) => dist.get(a.id)! - dist.get(b.id)!);
      const cur = open.shift()!;
      if (done.has(cur.id)) continue; done.add(cur.id);
      const attached = cur.kind === 'bed' || cur.kind === 'kitchen' || cur.name.startsWith('Store'); // a bedroom can open into its own bath, but nobody walks through it to reach other rooms
      if (cur !== start && !isTransit(cur) && !attached) continue; // bedrooms, baths and the kitchen are never passed through
      for (const nb of f.rooms) {
        if (nb === cur || done.has(nb.id)) continue;
        const s = shared(cur, nb);
        if (!s || s.hi - s.lo < doorWidth(nb) + 0.5) continue;
        if (cur !== start && !isTransit(cur) && !(nb.kind === 'bath' && cur.kind === 'bed') && !(/^(Utility|Linen)/.test(nb.name) && (cur.kind === 'kitchen' || cur.name.startsWith('Store')))) continue;
        const d = dist.get(cur.id)! + (cur.kind === 'open' ? 1 : cur.kind === 'bed' ? 0.5 : 1.5);
        if (d < (dist.get(nb.id) ?? Infinity)) { dist.set(nb.id, d); parent.set(nb.id, cur); open.push(nb); }
      }
    }
    for (const r of f.rooms) {
      const p = parent.get(r.id);
      if (p === null && r === start && ground) {
        // Entry door on the road wall of the foyer.
        const w = cfg.mainDoor, e = onEdge(r);
        if (!e[road]) continue;
        const horizontal = road === 'N' || road === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h, mid = (lo + hi) / 2;
        const x = horizontal ? mid : road === 'W' ? build.x : build.x + build.w, y = horizontal ? (road === 'N' ? build.y : build.y + build.h) : mid;
        const inward = { x: road === 'W' ? 1 : road === 'E' ? -1 : 0, y: road === 'N' ? 1 : road === 'S' ? -1 : 0 };
        if (hi - lo >= w + 0.5) { entryDoor = { id: 'entry', room: r.id, from: null, x, y, wall: horizontal ? 'h' : 'v', width: w, t: te, swing: inward, hinge: 'lo', entry: true }; f.doors.push(entryDoor); }
        continue;
      }
      if (!p) { if (r !== start) issue(`access-${r.name}`, 'error', `${r.name} has no door-accessible neighbour; make the rooms around it larger or reduce the room count.`); continue; }
      const s = shared(p, r)!, w = doorWidth(r), mid = (s.lo + s.hi) / 2;
      const roomLo = s.wall === 'v' ? r.y : r.x, roomHi = s.wall === 'v' ? r.y + r.h : r.x + r.w;
      const hinge: 'lo' | 'hi' = (mid - w / 2 - roomLo) <= (roomHi - mid - w / 2) ? 'lo' : 'hi';
      const side = s.wall === 'v' ? (r.x >= s.at - EPS ? 1 : -1) : (r.y >= s.at - EPS ? 1 : -1);
      f.doors.push({ id: `d-${r.id}`, room: r.id, from: p.id, x: s.wall === 'v' ? s.at : mid, y: s.wall === 'v' ? mid : s.at, wall: s.wall, width: w, t: ti, swing: s.wall === 'v' ? { x: side, y: 0 } : { x: 0, y: side }, hinge });
    }
  }
  if (!entryDoor) issue('entry', 'error', 'The entry foyer is not wide enough on the road side for a door.');

  // ---- Windows and ventilation on external walls ----
  for (const f of floors) for (const r of f.rooms) {
    if (r.kind === 'open') continue;
    const e = onEdge(r), small = r.kind === 'bath' || r.kind === 'pooja' || r.kind === 'stairs' || /^(Utility|Linen|Store)/.test(r.name);
    const want = r.kind === 'kitchen' ? cfg.kitchenWindow : small ? cfg.smallWindow : cfg.window;
    let got = 0;
    for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
      if (!e[side]) continue;
      const horizontal = side === 'N' || side === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h, len = hi - lo - 2 * te;
      if (len < 1.5) continue;
      if (f.doors.some(d => d.entry && d.room === r.id && ((horizontal && d.wall === 'h' && near(d.y, side === 'N' ? build.y : build.y + build.h)) || (!horizontal && d.wall === 'v' && near(d.x, side === 'W' ? build.x : build.x + build.w))))) continue;
      const w = Math.min(want, len - 1), n = len >= 12 && !small ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const c = lo + (hi - lo) * (n === 1 ? 0.5 : k === 0 ? 0.28 : 0.72);
        f.windows.push({ id: `w-${r.id}-${side}${k}`, room: r.id, x: horizontal ? c : side === 'W' ? build.x : build.x + build.w, y: horizontal ? (side === 'N' ? build.y : build.y + build.h) : c, wall: horizontal ? 'h' : 'v', width: w, t: te, type: 'window' }); got++;
      }
    }
    if (!got) {
      if (r.kind === 'bath' || small) f.windows.push({ id: `v-${r.id}`, room: r.id, x: r.inner.x + r.inner.w / 2, y: r.inner.y + r.inner.h / 2, wall: 'h', width: 1, t: 0, type: 'vent' });
      else if (!f.doors.some(d => d.entry && d.room === r.id)) issue(`light-${r.name}`, 'warn', `${r.name} has no external wall for a window; add a light well or skylight.`);
    }
  }

  // ---- Parking bay inside the front setback ----
  let parking: Plan['parking'] = null;
  if (i.parking) {
    const front = sb[road], horizontal = road === 'N' || road === 'S', along = horizontal ? plotE : plotN, door = entryDoor as Door | null;
    const doorAt = door ? (horizontal ? door.x : door.y) : along / 2, gate = cfg.mainDoor / 2 + 1;
    const segs: [number, number][] = [[0, doorAt - gate], [doorAt + gate, along]].map(([a, b]) => [a, b] as [number, number]), seg = segs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
    const fits = front >= cfg.bayLen - 1e-6 && seg[1] - seg[0] >= cfg.bayW, pos = Math.min(Math.max(seg[0], (seg[0] + seg[1]) / 2 - cfg.bayW / 2), Math.max(seg[0], along - cfg.bayW));
    const depth = Math.min(front, cfg.bayLen);
    parking = horizontal
      ? { x: pos, y: road === 'N' ? 0 : plotN - depth, w: cfg.bayW, h: depth, fits }
      : { x: road === 'W' ? 0 : plotE - depth, y: pos, w: depth, h: cfg.bayW, fits };
    if (!fits) issue('parking', 'warn', `Car parking needs a ${cfg.bayLen} ft deep × ${cfg.bayW} ft wide bay in the front margin, but the ${i.facing.toLowerCase()} margin is ${r1(front)} ft. Alternative: set the front margin to ${cfg.bayLen} ft (the buildable depth becomes ${r1(horizontal ? plotN - cfg.bayLen - sb[SETBACK_SIDES[i.facing].rear] : plotE - cfg.bayLen - sb[SETBACK_SIDES[i.facing].rear])} ft), or park on the street.`);
  }

  // ---- Vastu review from the actual room rectangles ----
  const checks: Check[] = [], center = { x: build.x + build.w / 3, y: build.y + build.h / 3, w: build.w / 3, h: build.h / 3 };
  const rateRooms = (list: { f: Floor; r: Room }[], ok: Zone[], soft: Zone[]) => {
    const bad = list.filter(({ r }) => !ok.includes(r.vz) && !soft.includes(r.vz)), warn = list.filter(({ r }) => soft.includes(r.vz));
    return { status: (bad.length ? 'fail' : warn.length ? 'warn' : 'pass') as CheckStatus, where: [...new Set(list.map(({ f, r }) => `${f.label}: ${r.name} in ${r.vz}`))].join('; ') };
  };
  const all = floors.flatMap(f => f.rooms.map(r => ({ f, r })));
  const kitchens = all.filter(x => x.r.kind === 'kitchen');
  { const k = rateRooms(kitchens, ['SE'], ['NW']); checks.push({ id: 'kitchen', title: 'Kitchen in southeast', tag: 'SE', status: kitchens.length ? k.status : 'fail', detail: kitchens.length ? `${k.where}.${k.status === 'warn' ? ' North-west is a traditional alternative.' : ''}` : 'No kitchen placed.' }); }
  const masters = all.filter(x => x.r.name === 'Main bedroom');
  { const m = rateRooms(masters, ['SW'], ['S', 'W']); checks.push({ id: 'master', title: 'Main bedroom in southwest', tag: 'SW', status: masters.length ? m.status : 'fail', detail: masters.length ? m.where + '.' : 'No main bedroom placed.' }); }
  const poojas = all.filter(x => x.r.kind === 'pooja');
  checks.push(i.pooja ? (() => { const p = rateRooms(poojas, ['NE'], ['N', 'E']); return { id: 'pooja', title: 'Pooja corner in northeast', tag: 'NE', status: poojas.length ? p.status : 'fail', detail: poojas.length ? p.where + '.' : 'The pooja room could not be placed.' } as Check; })() : { id: 'pooja', title: 'Pooja corner in northeast', tag: 'Not applicable', status: 'na', detail: 'No pooja corner was requested.' });
  const bathrooms = all.filter(x => x.r.kind === 'bath'), bz = rateRooms(bathrooms, ['W', 'NW'], ['N', 'S', 'E']);
  const badBath = bathrooms.filter(x => ['NE', 'C', 'SW'].includes(x.r.vz));
  checks.push({ id: 'bath', title: 'Bathrooms in west / northwest', tag: 'W / NW', status: badBath.length ? 'fail' : bz.status, detail: `${bathrooms.length} bathroom${bathrooms.length === 1 ? '' : 's'}: ${[...new Set(bathrooms.map(x => x.r.vz))].join(', ')}.${badBath.length ? ' Bathrooms must stay out of north-east, centre and south-west.' : ''}` });
  const stairRooms = all.filter(x => x.r.kind === 'stairs');
  checks.push(stairRooms.length ? (() => { const s = rateRooms(stairRooms, ['S', 'W', 'SW'], ['E', 'N', 'NW', 'SE']), bad = stairRooms.some(x => ['NE', 'C'].includes(x.r.vz)); return { id: 'stairs', title: 'Stairs in south / west', tag: 'S / W', status: bad ? 'fail' : s.status, detail: `Staircase is in ${[...new Set(stairRooms.map(x => x.r.vz))].join(', ')} on every floor.` } as Check; })() : { id: 'stairs', title: 'Stairs in south / west', tag: 'Not applicable', status: 'na', detail: 'One floor: no internal staircase is requested.' });
  // Entrance: where the actual door sits along the road wall, and what room it opens into.
  const E_SET: Record<Side, { good: Zone[]; bad: Zone[] }> = { N: { good: ['N', 'NE'], bad: ['NW'] }, E: { good: ['E', 'NE'], bad: ['SE'] }, S: { good: ['S', 'SE'], bad: ['SW'] }, W: { good: ['W', 'NW'], bad: ['SW'] } };
  if (entryDoor) {
    const door = entryDoor as Door, horizontal = road === 'N' || road === 'S', t = horizontal ? (door.x - build.x) / build.w : (door.y - build.y) / build.h;
    const third = t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2;
    const zoneAlong: Zone = horizontal ? (road === 'N' ? (['NW', 'N', 'NE'] as Zone[]) : (['SW', 'S', 'SE'] as Zone[]))[third] : (road === 'E' ? (['NE', 'E', 'SE'] as Zone[]) : (['NW', 'W', 'SW'] as Zone[]))[third];
    const into = floors[0].rooms.find(r => r.id === door.room)!, sets = E_SET[road], ok = sets.good.includes(zoneAlong), bad = sets.bad.includes(zoneAlong);
    const wrongRoom = into.kind === 'kitchen' || into.kind === 'bath' || into.kind === 'bed';
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: `${zoneAlong} of ${i.facing.toLowerCase()} wall`, status: wrongRoom || bad ? 'fail' : ok ? 'pass' : 'warn', detail: `The ${i.facing.toLowerCase()} entry door sits in the ${dirWord(zoneAlong)} third of the wall and opens into the ${into.name.toLowerCase()}. Exact pada needs expert review.` });
    const onRoad = (road === 'N' && near(door.y, build.y)) || (road === 'S' && near(door.y, build.y + build.h)) || (road === 'W' && near(door.x, build.x)) || (road === 'E' && near(door.x, build.x + build.w));
    checks.push({ id: 'road', title: 'Entry on the selected road side', tag: road === 'N' ? 'North' : road === 'E' ? 'East' : road === 'S' ? 'South' : 'West', status: onRoad ? 'pass' : 'fail', detail: onRoad ? `The entry door and the road are both on the ${i.facing.toLowerCase()} boundary.` : `The entry door is not on the ${i.facing.toLowerCase()} boundary.` });
  } else {
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: i.facing, status: 'fail', detail: 'No entry door could be placed on the road side.' });
  }
  { const intr = floors.map(f => ({ f, a: f.rooms.filter(r => r.kind !== 'open').reduce((n, r) => n + overlapArea(r, center), 0) / (center.w * center.h) })), worst = intr.reduce((a, b) => b.a > a.a ? b : a);
    checks.push({ id: 'centre', title: 'Central ninth kept open', tag: 'Centre', status: worst.a <= 0.25 ? 'pass' : worst.a <= 0.4 ? 'warn' : 'fail', detail: `The central ninth (${r1(center.w)} × ${r1(center.h)} ft) is ${Math.round((1 - worst.a) * 100)}% free of rooms${i.levels > 1 ? ' on every floor' : ''}.` }); }

  // ---- Room fit: explain what does not fit and offer a valid alternative ----
  const errors = issues.filter(x => x.level === 'error');
  let alternative: Alternative | null = null;
  if (errors.length && !(cfg as PlanConfig & { _probe?: boolean })._probe) alternative = findAlternative(i, cfg);
  if (errors.length && alternative) issues.push({ id: 'alt', level: 'warn', message: alternative.note });
  if (errors.length && !alternative) issues.push({ id: 'alt', level: 'warn', message: 'No smaller room mix fits these margins. Reduce the margins or use a larger plot.' });

  const plotArea = i.width * i.depth, grossBuiltUp = footprint * i.levels;
  return {
    plotE, plotN, build, setbacks: sb, roadSide: road, entrance, door: entryDoor ? { x: (entryDoor as Door).x, y: (entryDoor as Door).y } : { x: build.x + build.w / 2, y: build.y + build.h / 2 },
    floors, checks, issues, alternative, warnings: issues.map(x => x.message), cols, rows, parking,
    footprint, grossBuiltUp, plotArea, openArea: plotArea - footprint,
    wallsTotal: floors.reduce((n, f) => n + f.area.walls, 0), usableTotal: floors.reduce((n, f) => n + f.area.usable, 0), circulationTotal: floors.reduce((n, f) => n + f.area.circulation, 0),
  };
}
function setbacksOf(i: PlanInput) { return setbackSides(i.facing, i); }

// Tries fewer bathrooms, then fewer bedrooms, then no utility room, until nothing is too small. Never changes the plan itself.
export function findAlternative(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Alternative | null {
  const probe = { ...cfg, _probe: true } as PlanConfig;
  const tries: { b: number; ba: number; u: boolean }[] = [];
  for (let b = Math.round(i.bedrooms); b >= 1; b--) for (let ba = Math.round(i.bathrooms); ba >= 1; ba--) for (const u of i.utility ? [true, false] : [false]) tries.push({ b, ba, u });
  tries.sort((a, c) => ((Math.round(i.bedrooms) - a.b) * 2 + (Math.round(i.bathrooms) - a.ba) + (i.utility && !a.u ? 1.5 : 0)) - ((Math.round(i.bedrooms) - c.b) * 2 + (Math.round(i.bathrooms) - c.ba) + (i.utility && !c.u ? 1.5 : 0)));
  for (const t of tries) {
    if (t.b === Math.round(i.bedrooms) && t.ba === Math.round(i.bathrooms) && t.u === i.utility) continue;
    const p = buildPlan({ ...i, bedrooms: t.b, bathrooms: t.ba, utility: t.u }, probe);
    if (!p.issues.some(x => x.level === 'error')) return { bedrooms: t.b, bathrooms: t.ba, utility: t.u, note: `These rooms do not all fit this plot. A valid alternative: ${t.b} bedroom${t.b > 1 ? 's' : ''} and ${t.ba} bathroom${t.ba > 1 ? 's' : ''} per floor${i.utility && !t.u ? ', without the utility room' : ''}.` };
  }
  return null;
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
  const passed = plan.checks.filter(c => c.status === 'pass').length, total = plan.checks.filter(c => c.status !== 'na').length, review = plan.checks.filter(c => c.status === 'warn' || c.status === 'fail').length;
  return [`${i.name} — iSmart Realty Home Planner`, `${i.city ? i.city + ' · ' : ''}${i.width} × ${i.depth} ft, ${i.facing}-facing plot (${Math.round(plan.plotArea)} sq ft)`,
    `${i.levels} level${i.levels > 1 ? 's' : ''}, ${i.bedrooms} bedroom${i.bedrooms > 1 ? 's' : ''} and ${i.bathrooms} bathroom${i.bathrooms > 1 ? 's' : ''} per floor`,
    `Gross built-up: ${Math.round(plan.grossBuiltUp)} sq ft at ${inr(i.rate)}/sq ft`, `Indicative total: ${lakh(e.total)} (planning range ${lakh(e.range[0])} – ${lakh(e.range[1])})`,
    `Estimated build time: about ${timeline(plan).months} months`,
    `Vastu placement review: ${passed} of ${total} selected checks passed${review ? `, ${review} need review` : ""}`, 'Concept only. Not a construction drawing, approval or guarantee; an architect must review the design.'].join('\n');
}
