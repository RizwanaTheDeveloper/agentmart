// Home Planner engine: turns plot measurements and choices into a dimensioned, compass-aligned concept layout
// (real wall thickness, doors, windows), a geometry-based Vastu review and an indicative construction budget.
// Pure functions, no UI. All lengths are feet internally; x runs east, y runs south (north is up).
// Concept only: not a construction drawing, approval or promise of any outcome.
import { checkCapacity, requiredRooms } from './capacity.ts';
import { belowMinimum, minimumFor } from './rooms.ts';
import { ARCH_STYLES, BUILDING_TYPES, fitProgram, layoutProgram, shrinkSpace, suggestProgram, type ArchStyle, type BuildingType, type Space } from './program.ts';
export { ARCH_STYLES, BUILDING_TYPES, ROOM_CATALOG, STYLE_ORDER, TYPE_ORDER, newSpace, programArea, suggestProgram, type ArchStyle, type BuildingType, type Space } from './program.ts';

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
  levels: number; bedrooms: number; bathrooms: number; // levels: 1 to 3 for the Vastu house layout, up to the building type's limit otherwise
  parking: boolean; pooja: boolean; utility: boolean; style: Style;
  quality: Quality; rate: number; land: number; external: number; interiors: number; contingency: number; budget: number;
  plotId?: string; checklist?: string[]; // keys of the "before you build" steps already done
  type?: BuildingType; arch?: ArchStyle; // what is being built and its look (modern / present-day / old)
  customSizes?: boolean; // a house laid out from the person's own room sizes instead of the automatic Vastu layout
  program?: Space[]; // the rooms with counts and sizes the person edited; empty means "suggest from the plot"
  // Room-list options for houses, villas and mansions: balcony (upstairs, or a front sit-out on one floor), a utility / wash room,
  // stairs to the roof terrace on a single-storey home, and a duplex (family bedrooms upstairs, guest bedroom downstairs).
  balcony?: boolean; utilityRoom?: boolean; terraceStairs?: boolean; duplex?: boolean;
  variant?: number; // a layout arrangement the person picked from planVariants; none means the best one
};

export const QUALITY_RATES: Record<Quality, number> = { economy: 1800, standard: 2200, premium: 2800 };
// Every building type other than the automatic house, or a house with the person's own room sizes, uses the room programme.
export const isProgram = (i: Pick<PlanInput, 'type' | 'customSizes'>) => (i.type || 'house') !== 'house' || !!i.customSizes;
// Rate per sq ft for a quality level, adjusted for the building type (a theatre costs more than a shop) and the style.
export const suggestedRate = (i: Pick<PlanInput, 'type' | 'arch'>, q: Quality) => Math.round(QUALITY_RATES[q] * BUILDING_TYPES[i.type || 'house'].rate * ARCH_STYLES[i.arch || 'contemporary'].rate / 10) * 10;
// The rooms used for the plan: the person's edited list, or the suggestion for this plot.
function frontageAndDepth(i: PlanInput) { const b = buildableRect(i), along = i.facing === 'North' || i.facing === 'South'; return { bw: Math.max(1, along ? b.w : b.h), bd: Math.max(1, along ? b.h : b.w) }; }
export function programOf(i: PlanInput): Space[] {
  if (i.program && i.program.length) return i.program;
  const { bw, bd } = frontageAndDepth(i);
  return fitProgram(i, suggestProgram(i, bw, bd), bw, bd);
}
// How much of the suggested room list survives on this plot: 1 means every room at its full suggested size.
export function programFit(i: PlanInput) {
  const { bw, bd } = frontageAndDepth(i), area = (l: Space[]) => l.reduce((n, s) => n + s.w * s.l * s.count, 0), count = (l: Space[]) => l.reduce((n, s) => n + s.count, 0);
  const want = suggestProgram(i, bw, bd), got = fitProgram(i, want, bw, bd);
  return Math.min(area(got) / Math.max(1, area(want)), count(got) / Math.max(1, count(want)));
}

export const defaultInput = (): PlanInput => ({
  name: 'My family home', city: '', unit: 'ft', width: 30, depth: 40, facing: 'East',
  front: 4, rear: 3, left: 2, right: 2, levels: 1, bedrooms: 2, bathrooms: 2,
  parking: false, pooja: true, utility: false, style: 'balanced',
  quality: 'standard', rate: QUALITY_RATES.standard, land: 0, external: 150000, interiors: 0, contingency: 8, budget: 3000000,
  type: 'house', arch: 'contemporary', customSizes: false,
});

// Saved projects from older versions may lack newer fields or hold bad numbers: fill from defaults.
export function normalizeInput(raw: Partial<PlanInput> | null | undefined): PlanInput {
  const d = defaultInput(), r = (raw || {}) as Partial<PlanInput>, out = { ...d, ...r } as PlanInput;
  for (const k of ['width', 'depth', 'front', 'rear', 'left', 'right', 'rate', 'land', 'external', 'interiors', 'contingency', 'budget', 'bedrooms', 'bathrooms'] as const) if (!Number.isFinite(out[k])) out[k] = d[k] as never;
  if (!out.type || !BUILDING_TYPES[out.type]) out.type = 'house';
  if (!r.arch || !ARCH_STYLES[r.arch]) out.arch = r.style === 'open' ? 'modern' : 'contemporary'; // older saves: the open layout reads as modern
  out.customSizes = !!out.customSizes;
  if (Array.isArray(out.program)) out.program = out.program.filter(s => s && typeof s.name === 'string' && Number.isFinite(s.w) && Number.isFinite(s.l) && Number.isFinite(s.count)); else delete out.program;
  const maxLevels = isProgram(out) ? BUILDING_TYPES[out.type].maxLevels : 3;
  if (!Number.isInteger(out.levels) || out.levels < 1 || out.levels > maxLevels) out.levels = Number.isFinite(out.levels) ? Math.min(maxLevels, Math.max(1, Math.round(out.levels))) : 1;
  out.utility = false; // the planner no longer offers a utility room; old saves that asked for one open without it
  for (const k of ['balcony', 'utilityRoom', 'terraceStairs', 'duplex'] as const) if (k in out) { if (typeof out[k] === 'boolean') continue; delete out[k]; }
  if ('variant' in out && !(Number.isInteger(out.variant) && out.variant! >= 0 && out.variant! < 16)) delete out.variant;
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
  minClear: { bed: 7, master: 7, kitchen: 5.9, bath: 4, living: 6.5, pooja: 2.5, stairs: 3.5, room: 3.5, utility: 3 } as Record<string, number>,
  minArea: { bed: 70, kitchen: 40, bath: 18 } as Record<string, number>,
  rowClear: [8, 6.5, 8], colClear: [8, 8, 8], // smallest clear size wanted for the top/middle/bottom rows and left/middle/right columns
  bayW: 9, bayLen: 15, // car bay, ft
  minBuild: 15,
};
export type PlanConfig = typeof PLAN_CONFIG;

export type Rect = { x: number; y: number; w: number; h: number };
export type RoomKind = 'parking' | 'room' | 'bath' | 'bed' | 'kitchen' | 'pooja' | 'stairs' | 'open' | 'living' | 'hall' | 'unit' | 'lift' | 'garden' | 'pool';
export type RoomCat = 'habitable' | 'service' | 'circulation';
// x, y, w, h are the cell between wall centre-lines (outer face on the boundary). `inner` is the clear usable room after wall thickness.
// transit: people walk through it (corridor, entry, courtyard). outdoor: open to the sky. outside: outside the building walls (lawn, pool).
export type Room = { id: string; name: string; zone: Zone; vz: Zone; kind: RoomKind; cat: RoomCat; x: number; y: number; w: number; h: number; inner: Rect; area: number; transit?: boolean; outdoor?: boolean; outside?: boolean; entry?: boolean };
export type Door = { id: string; room: string; from: string | null; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; swing: { x: number; y: number }; hinge: 'lo' | 'hi'; entry?: boolean };
export type Opening = { id: string; room: string; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; type: 'window' | 'vent' };
export type FloorArea = { gross: number; usable: number; circulation: number; walls: number };
export type Floor = { label: string; rooms: Room[]; doors: Door[]; windows: Opening[]; area: FloorArea };
export type CheckStatus = 'pass' | 'fail' | 'warn' | 'na';
export type Check = { id: string; title: string; tag: string; status: CheckStatus; detail: string };
export type Issue = { id: string; level: 'error' | 'warn'; message: string };
export type Alternative = { bedrooms: number; bathrooms: number; utility: boolean; parking: boolean; note: string };
export type Plan = {
  plotE: number; plotN: number; // plot extent east-west and north-south
  build: Rect; // the buildable area inside the setbacks
  shell: Rect; // the building's outer walls: the whole buildable area for the automatic house, sized from the rooms otherwise
  type: BuildingType; program: boolean; // program: laid out from the room list and sizes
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
  if (kind === 'open' || kind === 'stairs' || kind === 'lift' || kind === 'garden' || kind === 'pool' || /^(Foyer|Grand foyer|Sit-out|Balcony|Landing|Lobby|Entrance|Upper|Lift lobby|Corridor|Passage)/.test(name)) return 'circulation';
  if (kind === 'bath' || kind === 'kitchen' || kind === 'pooja' || /^(Utility|Linen|Store|Pantry|Meter|Laundry)/.test(name)) return 'service';
  return 'habitable';
}
const isTransit = (r: Room) => !!r.transit || r.kind === 'open' || r.kind === 'living' || r.kind === 'stairs' || r.name.startsWith('Foyer');

type LRoom = { name: string; kind: RoomKind; x: number; y: number; w: number; h: number };
// The four choices the generator tries: which side the bedroom column sits on, which end the main bedroom takes, whether the kitchen is at the back or the front, and whether toilets sit in the middle of the column or at the back.
type Variant = { privRight: boolean; masterRear: boolean; serviceRear: boolean; bathsMid: boolean };
const VARIANTS: Variant[] = [];
for (const bathsMid of [false, true]) for (const serviceRear of [true, false]) for (const masterRear of [true, false]) for (const privRight of [false, true]) VARIANTS.push({ privRight, masterRear, serviceRear, bathsMid });

// One floor in a local frame: x runs across the frontage (left to right as seen from the road), y runs from the road to the back.
// A bedroom column (bedrooms each with a toilet beside them) sits along one side; a public column (entry, living, dining, kitchen, pooja) along the other.
function layoutLocal(i: PlanInput, cfg: PlanConfig, W: number, D: number, v: Variant, level: number) {
  const te = cfg.extWall, ti = cfg.intWall, ground = level === 0, stairs = i.levels > 1, open = i.style === 'open';
  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(4, Math.max(1, Math.round(i.bathrooms)));
  const minPriv = cfg.minClear.bed + te + ti / 2 + 0.6, minPub = cfg.minClear.living + te + ti / 2 + 0.6;
  let wp = W * (open ? 0.42 : 0.47);
  if (i.parking) wp = Math.max(wp, cfg.bayW + 1.5); // the same on every floor so walls line up
  wp = Math.max(minPriv, Math.min(wp, W - minPub));
  const wu = W - wp, privX = v.privRight ? wu : 0, pubX = v.privRight ? 0 : wp;
  const rooms: LRoom[] = [];
  const push = (rect: Rect, parts: Part[], axis: 'x' | 'y') => { const rs = split(rect, parts, axis); parts.forEach((p, k) => rooms.push({ name: p.name, kind: p.kind, ...rs[k] })); };

  // Bedroom column. A car porch takes the front of it when parking is asked for.
  const y0 = i.parking ? Math.min(cfg.bayLen, D * 0.4) : 0;
  if (i.parking) rooms.push({ name: ground ? 'Car porch' : 'Balcony', kind: (ground ? 'parking' : 'room') as RoomKind, x: privX, y: 0, w: wp, h: y0 });
  const names = ['Main bedroom', 'Bedroom 2', 'Bedroom 3', 'Bedroom 4'].slice(0, beds), rest = names.slice(1);
  const order = v.masterRear ? [...rest, names[0]] : names;
  const attached = new Set(names.slice(0, Math.min(baths, beds)));
  const seq: Part[] = [];
  for (let k = 0; k < baths - Math.min(baths, beds); k++) seq.push({ name: 'Bath', kind: 'bath', size: 5.2 }); // extra common bathrooms
  // Each toilet sits beside its bedroom, towards the middle of the column, so toilets pair up like in a real plan and every bedroom keeps a long wall on the hall.
  order.forEach((n, k) => { const bath: Part = { name: 'Bath', kind: 'bath', size: 5.2 }, bed: Part = { name: n, kind: 'bed' }; if (!attached.has(n)) seq.push(bed); else if (!v.bathsMid || k < order.length / 2) seq.push(bed, bath); else seq.push(bath, bed); });
  let bathNo = 0;
  for (const p of seq) if (p.kind === 'bath') p.name = `Bath ${++bathNo}`;
  push({ x: privX, y: y0, w: wp, h: D - y0 }, seq, 'y');

  // Public column, as bands from the road to the back.
  const dEntry = v.serviceRear ? 8 : 10, kitchenNeed = cfg.minClear.kitchen + te + ti / 2 + 0.6;
  const bands: { parts: Part[]; depth?: number }[] = [];
  // The pooja room always sits in the kitchen row at the back, right beside the kitchen, never at the entrance; it narrows on tight plots so the kitchen keeps its minimum width.
  const poojaSize = Math.min(5, Math.max(3.5, wu - kitchenNeed)), poojaW = i.pooja ? poojaSize : 0;
  const kitchenRowFits = wu >= kitchenNeed + poojaW + 5.5;
  if (!ground) bands.push({ depth: dEntry, parts: [{ name: 'Balcony', kind: 'room' }] });
  else if (v.serviceRear) {
    // Entry foyer at the road, with the utility room in the outer corner beside it when the kitchen row is too narrow for it.
    bands.push({ depth: dEntry, parts: [...(i.utility && !kitchenRowFits ? [{ name: 'Utility', kind: 'room' as RoomKind, size: 5 }] : []), { name: 'Foyer / verandah', kind: 'room' }] });
  }
  else bands.push({ depth: dEntry, parts: [{ name: 'Kitchen', kind: 'kitchen' }, ...(i.utility && wu >= kitchenNeed + 12.5 ? [{ name: 'Utility', kind: 'room' as RoomKind, size: 5 }] : []), { name: 'Foyer', kind: 'room', size: 7.5 }] });
  if (stairs) bands.push({ depth: 10, parts: [{ name: 'Stairs', kind: 'stairs', size: 8 }, { name: ground && !open ? 'Dining' : 'Lounge', kind: 'living' }] });
  // Rear bands, decided first so the living room gets what is left.
  const rear: { parts: Part[]; depth?: number }[] = [];
  if (!ground) rear.push({ depth: 9, parts: [{ name: 'Study', kind: 'room' }, ...(i.utility ? [{ name: 'Linen store', kind: 'room' as RoomKind, size: 5.5 }] : [])] });
  // The kitchen row gets shallower (never below the kitchen's minimum) so the back bedroom still has a door-wide wall on the hall in front of it.
  else if (v.serviceRear) rear.push({ depth: Math.min(9.5, Math.max(kitchenNeed, D - Math.max(...rooms.filter(r => r.kind === 'bed').map(r => r.y)) - 4.5)), parts: [...(i.pooja ? [{ name: 'Pooja', kind: 'pooja' as RoomKind, size: poojaSize }] : []), { name: 'Kitchen', kind: 'kitchen' }, ...(i.utility && kitchenRowFits ? [{ name: 'Utility', kind: 'room' as RoomKind, size: 5.5 }] : [])] });
  else {
    const small: Part[] = [...(i.utility && !(wu >= kitchenNeed + 12.5) ? [{ name: 'Utility', kind: 'room' as RoomKind, size: 5.5 }] : [])];
    rear.push({ depth: 9, parts: [{ name: open ? 'Study' : 'Dining', kind: open ? 'room' : 'living' }, ...small] });
  }
  const used = bands.reduce((n, b) => n + (b.depth || 0), 0) + rear.reduce((n, b) => n + (b.depth || 0), 0);
  const separateDining = ground && !open && !stairs && v.serviceRear && D - used >= 19;
  const hallName = ground ? (separateDining ? 'Living room' : !v.serviceRear && !open ? 'Living room' : 'Living / dining') : 'Family lounge';
  bands.push({ parts: [{ name: hallName, kind: 'living' }] });
  if (separateDining) bands.push({ depth: 9, parts: [{ name: 'Dining', kind: 'living' }] });
  bands.push(...rear);
  const bandRects = split({ x: pubX, y: 0, w: wu, h: D }, bands.map(b => ({ name: '', kind: 'room' as RoomKind, size: b.depth, weight: b.depth === undefined ? 1 : undefined })), 'y');
  bands.forEach((b, k) => push(bandRects[k], v.privRight ? b.parts : [...b.parts].reverse(), 'x'));
  const depthEdges = rooms.filter(r => r.kind === 'bed' || r.kind === 'bath' || r.kind === 'parking').flatMap(r => [r.y, r.y + r.h]);
  return { rooms, wp, privX, depthEdges };
}

function buildOnce(i: PlanInput, cfg: PlanConfig, v: Variant): Plan {
  const road = SIDE[i.facing], sb = setbacksOf(i), { plotE, plotN } = plotExtent(i);
  const rawBuild = buildableRect(i), build: Rect = { x: sb.W, y: sb.N, w: Math.max(1, rawBuild.w), h: Math.max(1, rawBuild.h) };
  const te = cfg.extWall, ti = cfg.intWall;

  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(4, Math.max(1, Math.round(i.bathrooms)));
  void beds; void baths;
  const floors: Floor[] = [], issues: Issue[] = [];
  const issue = (id: string, level: Issue['level'], message: string) => { if (!issues.some(x => x.id === id)) issues.push({ id, level, message }); };

  // Local frame (x across the frontage as seen from the road, y from the road inwards) to compass rectangles.
  const frontAlongX = road === 'N' || road === 'S', W = frontAlongX ? build.w : build.h, D = frontAlongX ? build.h : build.w;
  const pt = (x: number, y: number) => road === 'N' ? { X: build.x + build.w - x, Y: build.y + y } : road === 'E' ? { X: build.x + build.w - y, Y: build.y + build.h - x } : road === 'S' ? { X: build.x + x, Y: build.y + build.h - y } : { X: build.x + y, Y: build.y + x };
  const toWorld = (r: Rect): Rect => { const a = pt(r.x, r.y), b = pt(r.x + r.w, r.y + r.h); return { x: Math.min(a.X, b.X), y: Math.min(a.Y, b.Y), w: Math.abs(a.X - b.X), h: Math.abs(a.Y - b.Y) }; };
  const program = isProgram(i), type: BuildingType = i.type || 'house';
  let frontEdges: number[], depthEdges: number[], shell = build;
  const addFloor = (level: number, list: (LRoom & { transit?: boolean; outdoor?: boolean; outside?: boolean; entry?: boolean })[]) => {
    const key = `f${level}`, label = level === 0 ? 'Ground' : `Floor ${level}`;
    const rooms: Room[] = list.map((l, k) => { const w = toWorld(l); return { id: `${key}-${k}`, name: l.name, zone: 'C' as Zone, vz: 'C' as Zone, kind: l.kind, cat: catOf(l.name, l.kind), x: w.x, y: w.y, w: w.w, h: w.h, inner: { ...w }, area: 0, transit: l.transit, outdoor: l.outdoor, outside: l.outside, entry: l.entry }; });
    floors.push({ label, rooms, doors: [], windows: [], area: { gross: 0, usable: 0, circulation: 0, walls: 0 } });
  };
  if (program) {
    // Rooms from the programme (counts and sizes); mirroring and reversing the order are the variants tried for Vastu.
    const lay = layoutProgram(i, programOf(i), W, D, v.privRight, v.masterRear);
    lay.floors.forEach((list, level) => addFloor(level, list));
    shell = toWorld(lay.shell); frontEdges = lay.frontEdges; depthEdges = lay.depthEdges;
    for (const n of lay.notes) issue(`scale-${issues.length}`, n.level, n.message);
  } else {
    let wpLocal = 0, privXLocal = 0, depthLocal: number[] = [];
    for (let level = 0; level < i.levels; level++) {
      const lay = layoutLocal(i, cfg, W, D, v, level);
      wpLocal = lay.wp; privXLocal = lay.privX; if (level === 0) depthLocal = lay.depthEdges;
      addFloor(level, lay.rooms);
    }
    // Dimension chains: the frontage split into bedroom column and public column, and the depth split of the bedroom column.
    frontEdges = [0, privXLocal || wpLocal, privXLocal ? privXLocal + wpLocal : W, privXLocal ? privXLocal : W].filter((x, k, a) => a.indexOf(x) === k).sort((a, b) => a - b);
    depthEdges = [...new Set([0, D, ...depthLocal])].sort((a, b) => a - b);
  }
  const mapEdges = (edges: number[], along: 'x' | 'y', frontage: boolean) => [...new Set(edges.map(e => { const p = frontage ? pt(e, 0) : pt(0, e); return along === 'x' ? p.X : p.Y; }))].sort((a, b) => a - b);
  const cols = frontAlongX ? mapEdges(frontEdges, 'x', true) : mapEdges(depthEdges, 'x', false);
  const rows = frontAlongX ? mapEdges(depthEdges, 'y', false) : mapEdges(frontEdges, 'y', true);
  let entrance: Zone = 'C';

  // ---- Clear sizes after wall thickness, geometric Vastu zone, minimum-size issues ----
  const onEdge = (r: Rect) => ({ N: near(r.y, shell.y), S: near(r.y + r.h, shell.y + shell.h), W: near(r.x, shell.x), E: near(r.x + r.w, shell.x + shell.w) });
  const footprint = shell.w * shell.h;
  for (const f of floors) {
    for (const r of f.rooms) {
      // A side is an outer wall when no other walled room shares any of it: on the building edge, or facing a car porch,
      // lawn or courtyard. The same rule draws the walls in the editor and the 3D view (model.ts floorWalls, convert.ts).
      const e = sideContact(r, f.rooms), cut = (c: Contact) => c === 'outer' ? te : c === 'partial' ? te / 2 : ti / 2;
      const l = cut(e.W), rt = cut(e.E), tp = cut(e.N), bt = cut(e.S);
      r.inner = { x: r.x + l, y: r.y + tp, w: Math.max(0, r.w - l - rt), h: Math.max(0, r.h - tp - bt) };
      if (!isWalledRoom(r)) r.inner = { x: r.x, y: r.y, w: r.w, h: r.h }; // an open car porch, lawn or courtyard has no walls of its own: the rooms around it do
      r.area = r.inner.w * r.inner.h; r.vz = zoneOfRect(r, shell); r.zone = r.vz;
    }
    const inside = f.rooms.filter(r => !r.outside), sum = (cat: RoomCat[]) => inside.filter(r => cat.includes(r.cat)).reduce((n, r) => n + r.area, 0);
    const clear = inside.reduce((n, r) => n + r.area, 0);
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
    const start = f.rooms.find(r => r.entry) || f.rooms.find(r => r.name.startsWith('Foyer')) || f.rooms.find(r => r.kind === 'living') || f.rooms[0];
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
        if (nb === cur || done.has(nb.id) || nb.kind === 'parking' || nb.outside) continue;
        const s = shared(cur, nb);
        if (!s || s.hi - s.lo < doorWidth(nb) + 0.5) continue;
        if (cur !== start && !isTransit(cur) && !(nb.kind === 'bath' && cur.kind === 'bed') && !(/^(Utility|Linen)/.test(nb.name) && (cur.kind === 'kitchen' || cur.name.startsWith('Store')))) continue;
        const d = dist.get(cur.id)! + (cur.kind === 'open' ? 1 : cur.kind === 'bed' ? 0.5 : 1.5);
        if (d < (dist.get(nb.id) ?? Infinity)) { dist.set(nb.id, d); parent.set(nb.id, cur); open.push(nb); }
      }
    }
    for (const r of f.rooms) {
      if (r.kind === 'parking' || r.outside) continue;
      const p = parent.get(r.id);
      if (p === null && r === start && ground) {
        // Entry door on the road wall of the foyer.
        const w = cfg.mainDoor, e = onEdge(r);
        if (!e[road]) continue;
        const horizontal = road === 'N' || road === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h, mid = (lo + hi) / 2;
        const x = horizontal ? mid : road === 'W' ? shell.x : shell.x + shell.w, y = horizontal ? (road === 'N' ? shell.y : shell.y + shell.h) : mid;
        const inward = { x: road === 'W' ? 1 : road === 'E' ? -1 : 0, y: road === 'N' ? 1 : road === 'S' ? -1 : 0 };
        if (hi - lo >= w + 0.5) { entryDoor = { id: 'entry', room: r.id, from: null, x, y, wall: horizontal ? 'h' : 'v', width: w, t: te, swing: inward, hinge: 'lo', entry: true }; f.doors.push(entryDoor); }
        continue;
      }
      if (!p && ground && r.kind === 'unit' && onEdge(r)[road]) {
        // A shop in the front row opens straight onto the road.
        const w = Math.min(r.w - 1, Math.max(cfg.mainDoor, (road === 'N' || road === 'S' ? r.w : r.h) * 0.6)), horizontal = road === 'N' || road === 'S', mid = horizontal ? r.x + r.w / 2 : r.y + r.h / 2;
        if (w >= cfg.door) f.doors.push({ id: `road-${r.id}`, room: r.id, from: null, x: horizontal ? mid : road === 'W' ? shell.x : shell.x + shell.w, y: horizontal ? (road === 'N' ? shell.y : shell.y + shell.h) : mid, wall: horizontal ? 'h' : 'v', width: w, t: te, swing: { x: road === 'W' ? 1 : road === 'E' ? -1 : 0, y: road === 'N' ? 1 : road === 'S' ? -1 : 0 }, hinge: 'lo' });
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
  // ---- Every room against its Indian room preset (rooms.ts): smallest clear width and area. A bathroom whose door opens
  // from a bedroom is an attached bathroom; other rooms with no preset (study, store, shops) use the habitable-room rule.
  for (const f of floors) for (const r of f.rooms) {
    if (r.kind === 'parking' || r.outdoor || r.outside || r.kind === 'garden' || r.kind === 'pool' || r.kind === 'lift' || (r.transit && r.kind !== 'open')) continue;
    if (program && !BUILDING_TYPES[type].residential && !/^(Bath|Toilet|Kitchen|Stairs)/.test(r.name)) continue; // shops, halls: their own sizes
    const door = f.doors.find(d => d.room === r.id), from = door?.from ? f.rooms.find(x => x.id === door.from) : null;
    const rule = minimumFor(r, from);
    if (!rule) continue;
    const small = rule.key === 'passage' ? (Math.min(r.inner.w, r.inner.h) < rule.min.w - 1e-6 ? `${r.name} is only ${r1(Math.min(r.inner.w, r.inner.h))} ft wide; a passage needs at least ${Math.ceil(rule.min.w * 10) / 10} ft.` : null) : belowMinimum(rule.key, r.inner.w, r.inner.h, r.name);
    if (small) issue(`min-${f.label}-${r.name}`, 'error', small);
  }
  if (!entryDoor) issue('entry', 'error', `The ${program ? 'entry room' : 'entry foyer'} is not wide enough on the road side for a door.`);
  const glass = ARCH_STYLES[i.arch || 'contemporary'].window; // modern homes get wider windows, traditional ones smaller

  // ---- Windows and ventilation on external walls ----
  for (const f of floors) for (const r of f.rooms) {
    if (r.kind === 'open' || r.kind === 'parking' || r.outside || r.kind === 'garden' || r.kind === 'pool' || r.name.startsWith('Balcony')) continue;
    const e = onEdge(r), small = r.kind === 'bath' || r.kind === 'pooja' || r.kind === 'stairs' || /^(Utility|Linen|Store)/.test(r.name);
    const want = (r.kind === 'kitchen' ? cfg.kitchenWindow : small ? cfg.smallWindow : cfg.window) * (small ? 1 : glass);
    let got = 0;
    for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
      if (!e[side]) continue;
      const horizontal = side === 'N' || side === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h, len = hi - lo - 2 * te;
      if (len < 1.5) continue;
      if (f.doors.some(d => d.entry && d.room === r.id && ((horizontal && d.wall === 'h' && near(d.y, side === 'N' ? shell.y : shell.y + shell.h)) || (!horizontal && d.wall === 'v' && near(d.x, side === 'W' ? shell.x : shell.x + shell.w))))) continue;
      const w = Math.min(want, len - 1), n = len >= 12 && !small ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const c = lo + (hi - lo) * (n === 1 ? 0.5 : k === 0 ? 0.28 : 0.72);
        f.windows.push({ id: `w-${r.id}-${side}${k}`, room: r.id, x: horizontal ? c : side === 'W' ? shell.x : shell.x + shell.w, y: horizontal ? (side === 'N' ? shell.y : shell.y + shell.h) : c, wall: horizontal ? 'h' : 'v', width: w, t: te, type: 'window' }); got++;
      }
    }
    if (!got) {
      if (r.kind === 'bath' || small) f.windows.push({ id: `v-${r.id}`, room: r.id, x: r.inner.x + r.inner.w / 2, y: r.inner.y + r.inner.h / 2, wall: 'h', width: 1, t: 0, type: 'vent' });
      else if (!f.doors.some(d => d.entry && d.room === r.id)) issue(`light-${r.name}`, 'warn', `${r.name} has no external wall for a window; add a light well or skylight.`);
    }
  }

  // ---- Parking: a covered car porch at the front of the bedroom column ----
  let parking: Plan['parking'] = null;
  if (i.parking) {
    const porch = floors[0].rooms.find(r => r.kind === 'parking');
    if (porch) {
      const across = Math.min(porch.w, porch.h), along = Math.max(porch.w, porch.h), fits = across >= cfg.bayW + 0.5 && along >= cfg.bayLen - 1e-6;
      parking = { x: porch.x, y: porch.y, w: porch.w, h: porch.h, fits };
      if (!fits) issue('parking', 'warn', `Car parking needs a ${cfg.bayW} ft × ${cfg.bayLen} ft porch; this plot leaves ${r1(across)} × ${r1(along)} ft. Alternative: use a deeper plot or smaller setbacks, or park on the street.`);
    } else issue('parking', 'warn', program ? 'There is no room left for car parking on this plot.' : 'There is no room for a car porch on this plot.');
  }

  // ---- Vastu review from the actual room rectangles ----
  const checks: Check[] = [], center = { x: shell.x + shell.w / 3, y: shell.y + shell.h / 3, w: shell.w / 3, h: shell.h / 3 };
  const rateRooms = (list: { f: Floor; r: Room }[], ok: Zone[], soft: Zone[]) => {
    const bad = list.filter(({ r }) => !ok.includes(r.vz) && !soft.includes(r.vz)), warn = list.filter(({ r }) => soft.includes(r.vz));
    return { status: (bad.length ? 'fail' : warn.length ? 'warn' : 'pass') as CheckStatus, where: [...new Set(list.map(({ f, r }) => `${f.label}: ${r.name} in ${r.vz}`))].join('; ') };
  };
  const all = floors.flatMap(f => f.rooms.filter(r => !r.outside).map(r => ({ f, r })));
  const kitchens = all.filter(x => x.r.kind === 'kitchen');
  { const k = rateRooms(kitchens, ['SE'], ['NW']); checks.push({ id: 'kitchen', title: 'Kitchen in southeast', tag: 'SE', status: kitchens.length ? k.status : program ? 'na' : 'fail', detail: kitchens.length ? `${k.where}.${k.status === 'warn' ? ' North-west is a traditional alternative.' : ''}` : program ? 'This building has no kitchen.' : 'No kitchen placed.' }); }
  const masters = all.filter(x => x.r.name === 'Main bedroom');
  { const m = rateRooms(masters, ['SW'], ['S', 'W']); checks.push({ id: 'master', title: 'Main bedroom in southwest', tag: 'SW', status: masters.length ? m.status : program ? 'na' : 'fail', detail: masters.length ? m.where + '.' : program ? 'This building has no main bedroom.' : 'No main bedroom placed.' }); }
  const poojas = all.filter(x => x.r.kind === 'pooja');
  checks.push((program ? poojas.length : i.pooja) ? (() => { const p = rateRooms(poojas, ['NE'], ['N', 'E']); return { id: 'pooja', title: 'Pooja corner in northeast', tag: 'NE', status: poojas.length ? p.status : 'fail', detail: poojas.length ? p.where + '.' : 'The pooja room could not be placed.' } as Check; })() : { id: 'pooja', title: 'Pooja corner in northeast', tag: 'Not applicable', status: 'na', detail: 'No pooja corner was requested.' });
  const bathrooms = all.filter(x => x.r.kind === 'bath'), bz = rateRooms(bathrooms, ['W', 'NW'], ['N', 'S', 'E']);
  const badBath = bathrooms.filter(x => ['NE', 'C', 'SW'].includes(x.r.vz));
  checks.push({ id: 'bath', title: 'Bathrooms in west / northwest', tag: 'W / NW', status: !bathrooms.length ? 'na' : badBath.length ? 'fail' : bz.status, detail: `${bathrooms.length} bathroom${bathrooms.length === 1 ? '' : 's'}: ${[...new Set(bathrooms.map(x => x.r.vz))].join(', ')}.${badBath.length ? ' Bathrooms must stay out of north-east, centre and south-west.' : ''}` });
  const stairRooms = all.filter(x => x.r.kind === 'stairs');
  checks.push(stairRooms.length ? (() => { const s = rateRooms(stairRooms, ['S', 'W', 'SW'], ['E', 'N', 'NW', 'SE']), bad = stairRooms.some(x => ['NE', 'C'].includes(x.r.vz)); return { id: 'stairs', title: 'Stairs in south / west', tag: 'S / W', status: bad ? 'fail' : s.status, detail: `Staircase is in ${[...new Set(stairRooms.map(x => x.r.vz))].join(', ')} on every floor.` } as Check; })() : { id: 'stairs', title: 'Stairs in south / west', tag: 'Not applicable', status: 'na', detail: 'One floor: no internal staircase is requested.' });
  // Entrance: where the actual door sits along the road wall, and what room it opens into.
  const E_SET: Record<Side, { good: Zone[]; bad: Zone[] }> = { N: { good: ['N', 'NE'], bad: ['NW'] }, E: { good: ['E', 'NE'], bad: ['SE'] }, S: { good: ['S', 'SE'], bad: ['SW'] }, W: { good: ['W', 'NW'], bad: ['SW'] } };
  if (entryDoor) {
    const door = entryDoor as Door, horizontal = road === 'N' || road === 'S', t = horizontal ? (door.x - shell.x) / shell.w : (door.y - shell.y) / shell.h;
    const third = t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2;
    const zoneAlong: Zone = horizontal ? (road === 'N' ? (['NW', 'N', 'NE'] as Zone[]) : (['SW', 'S', 'SE'] as Zone[]))[third] : (road === 'E' ? (['NE', 'E', 'SE'] as Zone[]) : (['NW', 'W', 'SW'] as Zone[]))[third];
    entrance = zoneAlong;
    const into = floors[0].rooms.find(r => r.id === door.room)!, sets = E_SET[road], ok = sets.good.includes(zoneAlong), bad = sets.bad.includes(zoneAlong);
    const wrongRoom = into.kind === 'kitchen' || into.kind === 'bath' || into.kind === 'bed';
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: `${zoneAlong} of ${i.facing.toLowerCase()} wall`, status: wrongRoom || bad ? 'fail' : ok ? 'pass' : 'warn', detail: `The ${i.facing.toLowerCase()} entry door sits in the ${dirWord(zoneAlong)} third of the wall and opens into the ${into.name.toLowerCase()}. Exact pada needs expert review.` });
    const onRoad = (road === 'N' && near(door.y, build.y)) || (road === 'S' && near(door.y, build.y + build.h)) || (road === 'W' && near(door.x, build.x)) || (road === 'E' && near(door.x, build.x + build.w));
    checks.push({ id: 'road', title: 'Entry on the selected road side', tag: road === 'N' ? 'North' : road === 'E' ? 'East' : road === 'S' ? 'South' : 'West', status: onRoad ? 'pass' : 'fail', detail: onRoad ? `The entry door and the road are both on the ${i.facing.toLowerCase()} boundary.` : `The entry door is not on the ${i.facing.toLowerCase()} boundary.` });
  } else {
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: i.facing, status: 'fail', detail: 'No entry door could be placed on the road side.' });
  }
  { const heavy = (r: Room) => r.kind === 'kitchen' || r.kind === 'bath' || r.kind === 'stairs' || r.kind === 'lift', intr = floors.map(f => ({ f, a: f.rooms.filter(heavy).reduce((n, r) => n + overlapArea(r, center), 0) / (center.w * center.h) })), worst = intr.reduce((a, b) => b.a > a.a ? b : a);
    checks.push({ id: 'centre', title: 'Centre kept free of kitchen, bath and stairs', tag: 'Centre', status: worst.a <= 0.1 ? 'pass' : worst.a <= 0.25 ? 'warn' : 'fail', detail: `The central ninth (${r1(center.w)} × ${r1(center.h)} ft) is ${Math.round((1 - worst.a) * 100)}% free of kitchen, bathrooms and stairs${i.levels > 1 ? ' on every floor' : ''}.` }); }

  // ---- Room fit: explain what does not fit and offer a valid alternative ----
  const plotArea = i.width * i.depth, grossBuiltUp = footprint * i.levels;
  return {
    plotE, plotN, build, shell, type, program, setbacks: sb, roadSide: road, entrance, door: entryDoor ? { x: (entryDoor as Door).x, y: (entryDoor as Door).y } : { x: build.x + build.w / 2, y: build.y + build.h / 2 },
    floors, checks, issues, alternative: null, warnings: issues.map(x => x.message), cols, rows, parking,
    footprint, grossBuiltUp, plotArea, openArea: plotArea - footprint,
    wallsTotal: floors.reduce((n, f) => n + f.area.walls, 0), usableTotal: floors.reduce((n, f) => n + f.area.usable, 0), circulationTotal: floors.reduce((n, f) => n + f.area.circulation, 0),
  };
}
function setbacksOf(i: PlanInput) { return setbackSides(i.facing, i); }

// Rooms with walls of their own: not a car porch, lawn, pool or open courtyard.
export const isWalledRoom = (r: Pick<Room, 'kind' | 'outdoor' | 'outside'>) => !r.outdoor && !r.outside && r.kind !== 'parking';
// Which sides of a room are outer walls: sides that no other walled room touches along any of their length.
export function outerSides(r: Rect, rooms: (Rect & Pick<Room, 'kind' | 'outdoor' | 'outside'>)[]): Record<Side, boolean> {
  const c = sideContact(r, rooms);
  return { N: c.N === 'outer', E: c.E === 'outer', S: c.S === 'outer', W: c.W === 'outer' };
}
// How much of each side other walled rooms touch: none (an outer wall, outside face on the side), most of it (an inner wall),
// or less than half (mostly against the outside, for example beside a car porch: an outer wall centred on the side).
// model.ts sideThickness reads the drawn walls the same way, so clear sizes agree.
export type Contact = 'outer' | 'partial' | 'shared';
export function sideContact(r: Rect, rooms: (Rect & Pick<Room, 'kind' | 'outdoor' | 'outside'>)[]): Record<Side, Contact> {
  const others = rooms.filter(o => o !== r && isWalledRoom(o));
  const cover = (lo: number, hi: number, spans: [number, number][]): Contact => {
    const parts = spans.map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)] as [number, number]).filter(([a, b]) => b - a > EPS).sort((p, q) => p[0] - q[0]);
    if (!parts.length) return 'outer';
    let reach = lo, covered = 0;
    for (const [a, b] of parts) { covered += Math.max(0, b - Math.max(a, reach)); reach = Math.max(reach, b); }
    return covered * 2 < hi - lo - 1e-4 ? 'partial' : 'shared';
  };
  return {
    N: cover(r.x, r.x + r.w, others.filter(o => near(o.y + o.h, r.y)).map(o => [o.x, o.x + o.w])),
    S: cover(r.x, r.x + r.w, others.filter(o => near(o.y, r.y + r.h)).map(o => [o.x, o.x + o.w])),
    W: cover(r.y, r.y + r.h, others.filter(o => near(o.x + o.w, r.x)).map(o => [o.y, o.y + o.h])),
    E: cover(r.y, r.y + r.h, others.filter(o => near(o.x, r.x + r.w)).map(o => [o.y, o.y + o.h])),
  };
}

// Builds every variant and keeps the one with the fewest problems and the best Vastu result (the first wins a tie).
const planScore = (p: Plan) => p.issues.filter(x => x.level === 'error').length * 100 + p.issues.filter(x => x.level === 'warn').length * 2 + p.checks.reduce((n, c) => n + (c.status === 'fail' ? 6 : c.status === 'warn' ? 2 : 0), 0);
export function buildPlan(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Plan {
  const program = isProgram(i);
  i = { ...i, utility: false, levels: Math.max(1, Math.min(program ? BUILDING_TYPES[i.type || 'house'].maxLevels : 3, Math.round(i.levels) || 1)) }; // no utility room (or upstairs linen store) in the 2D design
  let best: Plan | null = null, bestScore = Infinity;
  // With a pooja room the kitchen stays at the back, so the pooja room beside it never lands at the entrance.
  // Room-programme layouts only use the mirror and order choices.
  // A variant the person picked is used as it is; otherwise every allowed one is tried.
  const allowed = allowedVariants(i), picked = i.variant !== undefined && allowed.includes(i.variant) ? [i.variant] : allowed;
  for (const k of picked) { const p = buildOnce(i, cfg, VARIANTS[k]), sc = planScore(p); if (sc < bestScore - 1e-9) { best = p; bestScore = sc; } }
  const plan = best!;
  // Before trusting the layout: can these rooms fit this buildable area at all? (rooms.ts minimums, capacity.ts)
  if (!program) {
    const { bw, bd } = frontageAndDepth(i), cap = checkCapacity(requiredRooms(i), bw, bd, cfg);
    if (!cap.ok) { plan.issues.unshift(...cap.problems.map((message, k) => ({ id: `capacity-${k}`, level: 'error' as const, message }))); plan.warnings = plan.issues.map(x => x.message); }
  }
  if (program && plan.issues.some(x => x.level === 'error')) {
    plan.issues.push({ id: 'alt', level: 'warn', message: 'Make some rooms smaller or fewer, add a floor, or use a larger plot so every room keeps a usable size.' });
    plan.warnings = plan.issues.map(x => x.message);
  } else if (plan.issues.some(x => x.level === 'error') && !(cfg as PlanConfig & { _probe?: boolean })._probe) {
    const alternative = findAlternative(i, cfg);
    plan.alternative = alternative;
    plan.issues.push({ id: 'alt', level: 'warn', message: alternative ? alternative.note : 'No smaller room mix fits these margins. Reduce the margins or use a larger plot.' });
    plan.warnings = plan.issues.map(x => x.message);
  }
  return plan;
}

// Arrangements tried for a plan (indexes into VARIANTS). With a pooja room the kitchen stays at the back, so the pooja room
// beside it never lands at the entrance. Room-list layouts only use the mirror and order choices.
function allowedVariants(i: PlanInput) {
  const program = isProgram(i);
  return VARIANTS.map((v, k) => ({ v, k })).filter(({ v }) => program ? v.serviceRear && !v.bathsMid : !i.pooja || v.serviceRear).map(({ k }) => k);
}

// ---- Layout variants: the different arrangements of the same rooms that fit, best first, for the person to choose ----
export type PlanVariant = { variant: number; title: string; detail: string; input: PlanInput; plan: Plan; score: number };
const signature = (p: Plan) => JSON.stringify(p.floors.map(f => f.rooms.map(r => [r.name, Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]).sort()));
export function describeVariant(i: PlanInput, k: number) {
  const v = VARIANTS[k], program = isProgram(i);
  const parts = program
    ? [v.privRight ? 'Mirror image (left and right swapped)' : 'Standard arrangement', v.masterRear ? 'bedrooms nearer the road' : 'bedrooms towards the back']
    : [v.privRight ? 'Bedrooms on the right (seen from the road)' : 'Bedrooms on the left (seen from the road)', v.serviceRear ? 'kitchen at the back' : 'kitchen at the front', v.masterRear ? 'main bedroom at the back' : 'main bedroom at the front', ...(v.bathsMid ? ['toilets paired between bedrooms'] : [])];
  return parts.join(', ');
}
export function planVariants(i: PlanInput, max = 4, cfg: PlanConfig = PLAN_CONFIG): PlanVariant[] {
  const base: PlanInput = { ...i }; delete base.variant;
  const seen = new Set<string>(), out: PlanVariant[] = [];
  const built = allowedVariants(base).map(k => { const input = { ...base, variant: k }, plan = buildPlan(input, cfg); return { k, input, plan, score: planScore(plan) }; })
    .filter(x => fits(x.plan)).sort((a, b) => a.score - b.score || a.k - b.k);
  for (const x of built) {
    const sig = signature(x.plan); if (seen.has(sig)) continue; seen.add(sig);
    const passed = x.plan.checks.filter(c => c.status === 'pass').length, applicable = x.plan.checks.filter(c => c.status !== 'na').length;
    out.push({ variant: x.k, title: out.length === 0 ? 'Recommended' : `Option ${String.fromCharCode(65 + out.length)}`, detail: `${describeVariant(base, x.k)} · Vastu ${passed}/${applicable}`, input: x.input, plan: x.plan, score: x.score });
    if (out.length >= max) break;
  }
  return out;
}

// ---- Presets: quick starts that fill the planner for a common home; the plot is the smallest that fits, found by search ----
export type PresetKey = '1bhk' | '2bhk' | '3bhk' | '4bhk' | 'villa' | 'duplex' | 'custom';
export const PRESETS: { key: PresetKey; label: string; sub: string; input: Partial<PlanInput> }[] = [
  { key: '1bhk', label: '1 BHK', sub: 'Compact home', input: { type: 'house', customSizes: false, bedrooms: 1, bathrooms: 1, levels: 1, parking: false, pooja: false, style: 'balanced' } },
  { key: '2bhk', label: '2 BHK', sub: 'Small family', input: { type: 'house', customSizes: false, bedrooms: 2, bathrooms: 2, levels: 1, parking: false, pooja: true, style: 'balanced' } },
  { key: '3bhk', label: '3 BHK', sub: 'With car porch', input: { type: 'house', customSizes: false, bedrooms: 3, bathrooms: 3, levels: 1, parking: true, pooja: true, style: 'balanced' } },
  { key: '4bhk', label: '4 BHK', sub: 'Large family', input: { type: 'house', customSizes: false, bedrooms: 4, bathrooms: 4, levels: 1, parking: true, pooja: true, style: 'balanced' } },
  { key: 'villa', label: 'Villa', sub: 'G+1, lawn and pool', input: { type: 'villa', customSizes: true, bedrooms: 4, bathrooms: 4, levels: 2, parking: true, pooja: true } },
  { key: 'duplex', label: 'Duplex', sub: 'Bedrooms upstairs', input: { type: 'house', customSizes: true, duplex: true, balcony: true, bedrooms: 3, bathrooms: 3, levels: 2, parking: true, pooja: true } },
  { key: 'custom', label: 'Custom', sub: 'Your own rooms and sizes', input: { type: 'house', customSizes: true } },
];
// The smallest plot (in 5 ft steps, frontage : depth near 3 : 4, never deeper than twice the frontage) on which this plan fits.
export function recommendedPlot(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): { width: number; depth: number } | null {
  const tries: { width: number; depth: number; area: number }[] = [];
  for (let w = 15; w <= 300; w += 5) for (let d = w; d <= Math.min(400, w * 2); d += 5) tries.push({ width: w, depth: d, area: w * d });
  tries.sort((a, b) => a.area - b.area || Math.abs(a.depth / a.width - 4 / 3) - Math.abs(b.depth / b.width - 4 / 3));
  const base: PlanInput = { ...i }; delete base.program; delete base.variant; delete base.plotId;
  for (const t of tries) {
    const input = { ...base, width: t.width, depth: t.depth };
    if (validate(input, cfg)) continue;
    // Room-list plans shrink rooms to fit any plot, so for them the rooms must also keep their full suggested size.
    if (isProgram(input) && !input.program && programFit(input) < 0.97) continue;
    if (fits(buildPlan(input, { ...cfg, _probe: true } as PlanConfig))) return { width: t.width, depth: t.depth };
  }
  return null;
}
export const presetInput = (key: PresetKey, from: PlanInput): PlanInput => {
  const p = PRESETS.find(x => x.key === key)!, next = normalizeInput({ ...from, ...p.input, program: undefined, variant: undefined });
  delete next.program; delete next.variant;
  if (key === 'custom') return next;
  return { ...next, ...(PRESET_PLOTS[key] ?? {}), rate: suggestedRate(next, next.quality) };
};
// Worked out with recommendedPlot for the default setbacks (front 4, rear 3, sides 2 ft) and kept here so choosing a preset is instant.
// Every room meets its National Building Code minimum (rooms.ts); the current strip layout needs these plots for that.
// The planner tests check that each still fits.
export const PRESET_PLOTS: Partial<Record<PresetKey, { width: number; depth: number }>> = {
  '1bhk': { width: 25, depth: 35 }, '2bhk': { width: 30, depth: 40 }, '3bhk': { width: 35, depth: 65 }, '4bhk': { width: 40, depth: 80 }, villa: { width: 35, depth: 65 }, duplex: { width: 45, depth: 65 },
};

// ---- Layouts that fit: when the person's rooms do not fit, several alternatives that do, each built and checked ----
export type LayoutOption = { key: string; title: string; detail: string; input: PlanInput; plan: Plan };
const fits = (p: Plan) => !p.issues.some(x => x.level === 'error');
const roundHalf = (n: number) => Math.round(n * 2) / 2;
const fixedKind = (s: Space) => s.kind === 'stairs' || s.kind === 'lift' || s.kind === 'parking';
// An option the person chooses ("same rooms, smaller"): each room scaled, never below its preset minimum.
const scaleRooms = (list: Space[], f: number) => list.map(s => fixedKind(s) || s.zone === 'outdoor' ? s : shrinkSpace(s, f));
const spaceCount = (p: Plan) => p.floors.reduce((n, f) => n + f.rooms.filter(r => !r.outside && r.kind !== 'open' && !r.transit).length, 0);
// Rooms that go first when there are too many: extras before essentials. Never the entry, kitchen, stairs, lift or main bedroom.
const OPTIONAL = ['Home office', 'Study', 'Library', 'Gym', 'Home theatre', 'Walk-in wardrobe', 'Pantry', 'Utility', 'Store', 'Spa', 'Conference hall', 'Staff', 'Laundry', 'Sit-out', 'Security', 'Meter', 'Green room', 'Projection', 'Admin', 'Snack', 'Café', 'Balcony', 'Family lounge', 'Formal dining', 'Dining', 'Courtyard', 'Guest room', 'Hall', 'Office', 'Shop', 'Flat', 'Bedroom', 'Bath', 'Toilet'];
const optionalRank = (name: string) => OPTIONAL.findIndex(p => name.startsWith(p));
// Largest uniform shrink (down to 55%) at which every room still keeps its usable size.
function shrinkToFit(i: PlanInput, list: Space[], cfg: PlanConfig): { list: Space[]; f: number; plan: Plan } | null {
  for (let f = 0.95; f >= 0.55; f -= 0.05) { const l = scaleRooms(list, f), plan = buildPlan({ ...i, program: l }, cfg); if (fits(plan)) return { list: l, f, plan }; }
  return null;
}

export function layoutOptions(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): LayoutOption[] {
  if (!isProgram(i)) return [];
  const base = programOf(i).map(s => ({ ...s })), out: LayoutOption[] = [], meta = BUILDING_TYPES[i.type || 'house'];
  const push = (key: string, title: string, detail: string, input: PlanInput, plan: Plan) => { if (fits(plan)) out.push({ key, title, detail, input, plan }); };
  // 1. Same rooms, every one a little smaller.
  const small = shrinkToFit(i, base, cfg);
  if (small) push('smaller', 'Same rooms, smaller', `Every room at ${Math.round(small.f * 100)}% of your sizes · ${spaceCount(small.plan)} rooms`, { ...i, program: small.list }, small.plan);
  // 2. Your sizes, fewer rooms: extras go first, then one less of the rooms you asked several of.
  {
    let list = base.map(s => ({ ...s })), removed: string[] = [], plan = buildPlan({ ...i, program: list }, cfg);
    for (let step = 0; step < 14 && !fits(plan); step++) {
      const cand = list.filter(s => !s.entry && s.zone !== 'outdoor' && optionalRank(s.name) >= 0 && !(s.name === 'Bedroom' && s.count <= 1 && !list.some(q => q.name === 'Main bedroom')) && !(/^(Bath|Toilet)/.test(s.name) && s.count <= 1));
      if (!cand.length) break;
      // Prefer extras (earlier in the list above); among them the largest room.
      const rank = (s: Space) => optionalRank(s.name) * 100000 - s.w * s.l;
      const pick = cand.sort((a, b) => rank(a) - rank(b))[0];
      removed.push(pick.name);
      list = pick.count > 1 ? list.map(s => s === pick ? { ...s, count: s.count - 1 } : s) : list.filter(s => s !== pick);
      plan = buildPlan({ ...i, program: list }, cfg);
    }
    const names = [...new Set(removed)].map(n => `${removed.filter(x => x === n).length > 1 ? removed.filter(x => x === n).length + ' × ' : ''}${n.toLowerCase()}`);
    if (removed.length) push('fewer', 'Your sizes, fewer rooms', `Leaves out ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''} · ${spaceCount(plan)} rooms`, { ...i, program: list }, plan);
  }
  // 3. One more floor: rooms that can go on any floor spread upwards; stairs are added when needed.
  if (i.levels < meta.maxLevels) {
    const levels = i.levels + 1, withStairs = base.some(s => s.kind === 'stairs') ? base : [...base, { id: 'stairs-added', name: 'Stairs', kind: 'stairs' as RoomKind, w: 7.5, l: 11, count: 1, zone: 'side' as const, level: 'all' as const }];
    const list = withStairs.map(s => s.kind === 'bed' || s.kind === 'bath' || /^(Study|Home office|Library|Gym|Guest)/.test(s.name) ? { ...s, level: s.level === 'ground' ? 'any' as const : s.level } : s);
    const up = { ...i, levels, rate: i.rate }, plan = buildPlan({ ...up, program: list }, cfg);
    if (fits(plan)) push('floor', `Add a floor (G + ${levels - 1})`, `Your sizes, bedrooms and extras spread over ${levels} floors · ${spaceCount(plan)} rooms`, { ...up, program: list }, plan);
    else { const s2 = shrinkToFit(up, list, cfg); if (s2) push('floor', `Add a floor (G + ${levels - 1})`, `Rooms spread over ${levels} floors at ${Math.round(s2.f * 100)}% of your sizes`, { ...up, program: s2.list }, s2.plan); }
  }
  // 4. Open plan: kitchen and dining become one space, which saves a wall and a corridor slot.
  const kitchen = base.find(s => s.kind === 'kitchen' && s.name === 'Kitchen'), dining = base.find(s => /^(Dining|Formal dining)$/.test(s.name));
  if (kitchen && dining) {
    const merged: Space = { ...kitchen, id: 'open-kitchen', name: 'Open kitchen & dining', w: roundHalf(Math.max(kitchen.w, dining.w)), l: roundHalf((kitchen.w * kitchen.l + dining.w * dining.l) * 0.85 / Math.max(kitchen.w, dining.w)) };
    const list = base.filter(s => s !== dining).map(s => s === kitchen ? merged : s), open = { ...i, arch: 'modern' as const, style: 'open' as const };
    const plan = buildPlan({ ...open, program: list }, cfg);
    if (fits(plan)) push('open', 'Open-plan modern', `Kitchen and dining in one space · your other sizes kept`, { ...open, program: list }, plan);
    else { const s2 = shrinkToFit(open, list, cfg); if (s2) push('open', 'Open-plan modern', `Kitchen and dining in one space · rooms at ${Math.round(s2.f * 100)}%`, { ...open, program: s2.list }, s2.plan); }
  }
  // 5. Without the car porch: on a short plot it takes a whole row of depth from the rooms.
  if (i.parking && base.some(s => s.kind === 'parking' && s.zone === 'front')) {
    const list = base.filter(s => s.kind !== 'parking'), np = { ...i, parking: false }, plan = buildPlan({ ...np, program: list }, cfg);
    if (fits(plan)) push('noparking', 'Without the car porch', `Park outside · your room sizes kept · ${spaceCount(plan)} rooms`, { ...np, program: list }, plan);
    else { const s2 = shrinkToFit(np, list, cfg); if (s2) push('noparking', 'Without the car porch', `Park outside · rooms at ${Math.round(s2.f * 100)}% of your sizes`, { ...np, program: s2.list }, s2.plan); }
  }
  return out.slice(0, 4);
}

// Tries fewer bathrooms, then fewer bedrooms, then no utility room, until nothing is too small. Never changes the plan itself.
export function findAlternative(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Alternative | null {
  const probe = { ...cfg, _probe: true } as PlanConfig;
  const tries: { b: number; ba: number; u: boolean; pk: boolean }[] = [];
  for (let b = Math.round(i.bedrooms); b >= 1; b--) for (let ba = Math.round(i.bathrooms); ba >= 1; ba--) for (const u of i.utility ? [true, false] : [false]) for (const pk of i.parking ? [true, false] : [false]) tries.push({ b, ba, u, pk });
  tries.sort((a, c) => ((Math.round(i.bedrooms) - a.b) * 2 + (Math.round(i.bathrooms) - a.ba) + (i.utility && !a.u ? 1.5 : 0) + (i.parking && !a.pk ? 1.2 : 0)) - ((Math.round(i.bedrooms) - c.b) * 2 + (Math.round(i.bathrooms) - c.ba) + (i.utility && !c.u ? 1.5 : 0) + (i.parking && !c.pk ? 1.2 : 0)));
  for (const t of tries) {
    if (t.b === Math.round(i.bedrooms) && t.ba === Math.round(i.bathrooms) && t.u === i.utility && t.pk === i.parking) continue;
    const p = buildPlan({ ...i, bedrooms: t.b, bathrooms: t.ba, utility: t.u, parking: t.pk }, probe);
    if (!p.issues.some(x => x.level === 'error')) return { bedrooms: t.b, bathrooms: t.ba, utility: t.u, parking: t.pk, note: `These rooms do not all fit this plot. A valid alternative: ${t.b} bedroom${t.b > 1 ? 's' : ''} and ${t.ba} bathroom${t.ba > 1 ? 's' : ''} per floor${i.utility && !t.u ? ', without the utility room' : ''}${i.parking && !t.pk ? ', without the car porch (park outside instead)' : ''}.` };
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
    `${BUILDING_TYPES[i.type || 'house'].label} · ${ARCH_STYLES[i.arch || 'contemporary'].label} style`,
    plan.program ? `${i.levels} level${i.levels > 1 ? 's' : ''}, ${plan.floors.reduce((n, f) => n + f.rooms.filter(r => !r.outside && r.kind !== 'open').length, 0)} spaces` : `${i.levels} level${i.levels > 1 ? 's' : ''}, ${i.bedrooms} bedroom${i.bedrooms > 1 ? 's' : ''} and ${i.bathrooms} bathroom${i.bathrooms > 1 ? 's' : ''} per floor`,
    `Gross built-up: ${Math.round(plan.grossBuiltUp)} sq ft at ${inr(i.rate)}/sq ft`, `Indicative total: ${lakh(e.total)} (planning range ${lakh(e.range[0])} – ${lakh(e.range[1])})`,
    `Estimated build time: about ${timeline(plan).months} months`,
    `Vastu placement review: ${passed} of ${total} selected checks passed${review ? `, ${review} need review` : ""}`, 'Concept only. Not a construction drawing, approval or guarantee; an architect must review the design.'].join('\n');
}