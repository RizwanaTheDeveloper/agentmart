// Home Planner engine: turns plot measurements and choices into a dimensioned, compass-aligned concept layout
// (real wall thickness, doors, windows), a geometry-based Vastu review and an indicative construction budget.
// Pure functions, no UI. All lengths are feet internally; x runs east, y runs south (north is up).
// Concept only: not a construction drawing, approval or promise of any outcome.
import { checkCapacity, requiredRooms } from './capacity.ts';
import { cleanNorth, frameOf, sideFaces, zoneAt, zoneShares } from './compass.ts';
import { cleanPrefs, type VastuPrefs } from './vastu-rules.ts';
import { reviewVastu, type VastuDoc } from './vastu.ts';
import { isWalledRoom, sideContact, zoneOfRect, type Contact } from './walls.ts';
import { emergencyExit } from './exit-door.ts';
import { ENTRANCE_RULE, SHARED_ROOM_RULES, SHARED_STAIR_RULE } from '../../../shared/room-rules.ts';
import { isSavedLayout, type SavedLayout } from './solver/saved.ts';
import { belowMinimum, houseMinimum, minimumFor } from './rooms.ts';
import { houseCandidates, type HouseCandidate, type LayoutConfig, type LayoutInput } from './layout.ts';
import { buildArea, CORNER_WORDS, plotOutline, polygonAreaFt, type LPt, type Outline, type PlotShape } from './plot.ts';
import { ARCH_STYLES, BUILDING_TYPES, fitProgram, layoutProgram, shrinkSpace, suggestProgram, type ArchStyle, type BuildingType, type Space } from './program.ts';
export { CORNER_WORDS, plotOutline, type PlotCorner, type PlotShape } from './plot.ts';
export { isWalledRoom, outerSides, sideContact, zoneOfRect, type Contact } from './walls.ts';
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
  // A four-sided plot that is not a rectangle: the rear width and the two side lengths (width is the frontage), with one
  // front corner square to the road. depth is then kept at the longer side, for older readers.
  shape?: PlotShape;
  facing: Facing;
  front: number; rear: number; left: number; right: number; // setbacks in feet
  levels: number; bedrooms: number; bathrooms: number; // levels: 1 to 3 for the Vastu house layout, up to the building type's limit otherwise
  parking: boolean; utility: boolean; style: Style;
  quality: Quality; rate: number; land: number; external: number; interiors: number; contingency: number; budget: number;
  plotId?: string; checklist?: string[]; // keys of the "before you build" steps already done
  type?: BuildingType; arch?: ArchStyle; // what is being built and its look (modern / present-day / old)
  customSizes?: boolean; // a house laid out from the person's own room sizes instead of the automatic Vastu layout
  program?: Space[]; // the rooms with counts and sizes the person edited; empty means "suggest from the plot"
  // Room-list options for houses, villas and mansions: balcony (upstairs, or a front sit-out on one floor), a utility / wash room,
  // stairs to the roof terrace on a single-storey home, and a duplex (family bedrooms upstairs, guest bedroom downstairs).
  balcony?: boolean; utilityRoom?: boolean; terraceStairs?: boolean; duplex?: boolean;
  // Stairs outside the house, from the ground to the roof terrace, drawn where a margin has room for them (outside-stairs.ts).
  // false: none. Turning them on in the planner widens a margin when that is needed (fit-stairs.ts).
  outsideStairs?: boolean;
  north?: number; // degrees true north is turned clockwise from straight up when the plot is drawn square (compass.ts); none: square to the compass
  corner?: 'left' | 'right'; // a corner plot: the side, seen facing the road, with a second road
  vastuPrefs?: VastuPrefs; // how the person wants the Vastu rules read
  variant?: number; // a layout arrangement the person picked from planVariants; none means the best one
  vastu?: boolean; // false: lay the automatic house out without weighing Vastu (the review is still shown)
  solved?: SavedLayout; // a layout of the OR-Tools solver the person chose (solver/plan.ts). Used only while the plot and rooms are those it was made for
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
  parking: false, utility: false, style: 'balanced',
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
  // The planner no longer offers a pooja room either. The arrangement picked for a home that had one is a number in a list that
  // no longer exists, so such a home goes back to the automatic layout; a room list only loses the room itself.
  const old = out as PlanInput & { pooja?: unknown };
  if (old.pooja && !isProgram(out)) delete out.variant;
  delete old.pooja;
  if (out.program) out.program = out.program.filter(s => s.kind !== 'pooja');
  for (const k of ['balcony', 'utilityRoom', 'terraceStairs', 'duplex', 'outsideStairs'] as const) if (k in out) { if (typeof out[k] === 'boolean') continue; delete out[k]; }
  if ('vastu' in out && typeof out.vastu !== 'boolean') delete out.vastu;
  const north = cleanNorth(out.north); if (north) out.north = north; else delete out.north;
  if (out.corner !== 'left' && out.corner !== 'right') delete out.corner;
  const prefs = cleanPrefs(out.vastuPrefs); if (prefs) out.vastuPrefs = prefs; else delete out.vastuPrefs;
  if ('solved' in out && !isSavedLayout(out.solved)) delete out.solved;
  if ('variant' in out && !(Number.isInteger(out.variant) && out.variant! >= 0 && out.variant! < 100000)) delete out.variant;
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
// attach: the bedroom an attached bathroom or dressing area opens from. common: a bathroom opening only from a hall or passage.
export type Room = { id: string; name: string; zone: Zone; vz: Zone; kind: RoomKind; cat: RoomCat; x: number; y: number; w: number; h: number; inner: Rect; area: number; transit?: boolean; outdoor?: boolean; outside?: boolean; entry?: boolean; attach?: string; common?: boolean };
export type Door = { id: string; room: string; from: string | null; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; swing: { x: number; y: number }; hinge: 'lo' | 'hi'; entry?: boolean; open?: boolean; exit?: boolean }; // open: an opening with no door leaf. exit: the emergency exit
export type Opening = { id: string; room: string; x: number; y: number; wall: 'h' | 'v'; width: number; t: number; type: 'window' | 'vent' };
export type FloorArea = { gross: number; usable: number; circulation: number; walls: number };
export type Floor = { label: string; rooms: Room[]; doors: Door[]; windows: Opening[]; area: FloorArea };
export type CheckStatus = 'pass' | 'fail' | 'warn' | 'na';
export type Check = { id: string; title: string; tag: string; status: CheckStatus; detail: string };
export type Issue = { id: string; level: 'error' | 'warn'; message: string };
export type Alternative = { bedrooms: number; bathrooms: number; utility: boolean; parking: boolean; note: string };
export type Plan = {
  plotE: number; plotN: number; // plot extent east-west and north-south
  outline?: { x: number; y: number }[]; // an irregular plot's boundary, in plot feet (rectangular plots: none)
  buildOutline?: { x: number; y: number }[]; // an irregular plot's area inside the setbacks, in plot feet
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
  score?: number; // how buildPlan ranked this plan among the arrangements it tried (lower is better)
};

const SIDE: Record<Facing, Side> = { North: 'N', East: 'E', South: 'S', West: 'W' };
export { SIDE as SIDE_OF };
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
// A plot turned so far that its sides face between the compass points. The layout search and the AI on the server read directions square to
// the compass, so for such a plot they are asked without Vastu; the planner's own arrangements and the Vastu review follow the true north.
export const isTurned = (i: Pick<PlanInput, 'north'>) => Math.abs(cleanNorth(i.north)) >= 22.5;
// Where the rectangle r lies in the building b, by true north. Square to the compass this is zoneOfRect.
const cornersOf = (r: Rect) => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
export const zoneOn = (r: Rect, b: Rect, north = 0): Zone => north ? zoneShares(cornersOf(r), frameOf(cornersOf(b), north))[0]?.zone ?? 'C' : zoneOfRect(r, b);
// The direction the plot faces in words, by true north: an east road with north turned 45° is a north-east facing plot.
export const roadOf = (facing: Facing): Side => SETBACK_SIDES[facing].front;
export const secondRoad = (i: Pick<PlanInput, 'facing' | 'corner'>): Side | undefined => i.corner && SETBACK_SIDES[i.facing][i.corner];
// An irregular plot's outline in the local frame (plot.ts), or null for a rectangle or sides that do not close.
export function outlineOf(i: Pick<PlanInput, 'width' | 'shape'>): Outline | null {
  if (!i.shape) return null;
  const o = plotOutline(i.width, i.shape);
  return typeof o === 'string' ? null : o;
}
export function plotExtent(i: Pick<PlanInput, 'width' | 'depth' | 'facing' | 'shape'>) {
  const alongEW = SIDE[i.facing] === 'N' || SIDE[i.facing] === 'S', o = outlineOf(i), w = o ? o.w : i.width, d = o ? o.d : i.depth;
  return { plotE: alongEW ? w : d, plotN: alongEW ? d : w };
}
// Local (across the frontage, in from the road) to plot (east, south) coordinates for the whole plot.
function plotPoint(i: Pick<PlanInput, 'width' | 'depth' | 'facing' | 'shape'>, p: LPt) {
  const road = SIDE[i.facing], { plotE, plotN } = plotExtent(i);
  return road === 'N' ? { x: plotE - p.x, y: p.y } : road === 'E' ? { x: plotE - p.y, y: plotN - p.x } : road === 'S' ? { x: p.x, y: plotN - p.y } : { x: p.y, y: p.x };
}
// The building types that get stairs outside the house.
export const hasOutsideStairs = (i: Pick<PlanInput, 'type' | 'outsideStairs'>) => i.outsideStairs !== false && ['house', 'villa', 'mansion'].includes(i.type || 'house');
// An irregular plot: its outline and the area inside the setbacks in plot feet, and the largest rectangle square to the road
// in that area (the buildable rectangle the house is laid out in). Kept for the last few inputs: the layout asks often.
const shapeCache = new Map<string, { outline: { x: number; y: number }[]; inset: { x: number; y: number }[]; rect: Rect } | null>();
export function irregularPlot(i: PlanInput) {
  if (!i.shape) return null;
  const key = JSON.stringify([i.width, i.shape, i.facing, i.front, i.rear, i.left, i.right]);
  if (shapeCache.has(key)) return shapeCache.get(key)!;
  const o = outlineOf(i);
  let out: { outline: { x: number; y: number }[]; inset: { x: number; y: number }[]; rect: Rect } | null = null;
  if (o) {
    const { inset, rect: r } = buildArea(o, i);
    const world = (p: LPt) => plotPoint(i, p);
    let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
    if (r) { const a = world({ x: r.x, y: r.y }), b = world({ x: r.x + r.w, y: r.y + r.h }); rect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; }
    out = { outline: o.pts.map(world), inset: inset.map(world), rect };
  }
  if (shapeCache.size > 32) shapeCache.clear();
  shapeCache.set(key, out);
  return out;
}
export function buildableRect(i: PlanInput): Rect {
  if (i.shape) return irregularPlot(i)?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const sb = setbackSides(i.facing, i), { plotE, plotN } = plotExtent(i);
  return { x: sb.W, y: sb.N, w: plotE - sb.W - sb.E, h: plotN - sb.N - sb.S };
}
export function plotAreaOf(i: PlanInput) { const o = outlineOf(i); return o ? o.area : i.width * i.depth; }
// The plot's size in words: "30 × 40 ft", the four sides of an irregular plot, or the size and its cut or notched corner.
export function plotLabel(i: Pick<PlanInput, 'width' | 'depth' | 'shape'>) {
  const r = (n: number) => Math.round(n * 10) / 10;
  const s = i.shape;
  if (!s) return `${r(i.width)} × ${r(i.depth)} ft`;
  if (s.kind === 'cut') return `${r(i.width)} × ${r(s.depth)} ft, ${CORNER_WORDS[s.corner]} corner cut ${r(s.a)} × ${r(s.b)} ft`;
  if (s.kind === 'notch') return `${r(i.width)} × ${r(s.depth)} ft less a ${r(s.w)} × ${r(s.d)} ft notch at the ${CORNER_WORDS[s.corner]}`;
  return `${r(i.width)} ft front, ${r(s.rear)} ft rear, sides ${r(s.left)} and ${r(s.right)} ft`;
}

export function validate(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): string | null {
  if (!i.name.trim()) return 'Enter a project name.';
  const nums: [string, number][] = [['Plot width', i.width], ['Plot depth', i.depth], ['Front margin', i.front], ['Rear margin', i.rear], ['Left margin', i.left], ['Right margin', i.right]];
  for (const [label, v] of nums) if (!Number.isFinite(v)) return `${label} must be a number.`;
  if (i.shape) {
    const o = plotOutline(i.width, i.shape);
    if (typeof o === 'string') return o;
    if (o.w < cfg.minBuild || o.d < cfg.minBuild) return 'Plot width and depth must be at least 15 ft (4.6 m).';
  } else if (!(i.width >= cfg.minBuild && i.depth >= cfg.minBuild)) return 'Plot width and depth must be at least 15 ft (4.6 m).';
  for (const [label, v] of nums.slice(2)) if (v < 0) return `${label} cannot be negative.`;
  const b = buildableRect(i);
  if (b.w < cfg.minBuild || b.h < cfg.minBuild) return `The setbacks leave ${r1(Math.max(0, b.w))} × ${r1(Math.max(0, b.h))} ft to build on; at least ${cfg.minBuild} ft each way is needed. Reduce the margins or use a larger plot.`;
  return null;
}

const overlapArea = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const dirWord = (z: Zone) => ({ NW: 'north-west', N: 'north', NE: 'north-east', W: 'west', C: 'centre', E: 'east', SW: 'south-west', S: 'south', SE: 'south-east' })[z];

export function catOf(name: string, kind: RoomKind): RoomCat {
  if (kind === 'open' || kind === 'stairs' || kind === 'lift' || kind === 'garden' || kind === 'pool' || /^(Foyer|Grand foyer|Sit-out|Balcony|Landing|Lobby|Entrance|Upper|Lift lobby|Corridor|Passage)/.test(name)) return 'circulation';
  if (kind === 'bath' || kind === 'kitchen' || kind === 'pooja' || /^(Utility|Linen|Store|Pantry|Meter|Laundry)/.test(name)) return 'service';
  return 'habitable';
}
export const isDarkRoom = (name: string) => /^(Auditorium|Screen|Balcony seating|Projection|Home theatre)/.test(name); // no windows
const isTransit = (r: Room) => !!r.transit || r.kind === 'open' || r.kind === 'living' || r.kind === 'stairs' || r.name.startsWith('Foyer');

type LRoom = { name: string; kind: RoomKind; x: number; y: number; w: number; h: number; transit?: boolean; outdoor?: boolean; outside?: boolean; entry?: boolean; attach?: string; common?: boolean };
// The mirror and order choices tried for room-list layouts (program.ts).
type Variant = { privRight: boolean; masterRear: boolean; vastu?: boolean }; // vastu: rooms put in their directions from the start (homes of several floors)
const VARIANTS: Variant[] = [];
for (const masterRear of [true, false]) for (const privRight of [false, true]) VARIANTS.push({ privRight, masterRear });
for (const privRight of [false, true]) VARIANTS.push({ privRight, masterRear: true, vastu: true }); // after the others: a saved choice keeps its number

// The buildable area in the local frame (x across the frontage as seen from the road, y from the road inwards) and the
// map from local rectangles to compass ones.
function localFrame(i: PlanInput) {
  const road = SIDE[i.facing], sb = setbacksOf(i), rawBuild = buildableRect(i), build: Rect = { x: rawBuild.x, y: rawBuild.y, w: Math.max(1, rawBuild.w), h: Math.max(1, rawBuild.h) };
  const frontAlongX = road === 'N' || road === 'S', W = frontAlongX ? build.w : build.h, D = frontAlongX ? build.h : build.w;
  const pt = (x: number, y: number) => road === 'N' ? { X: build.x + build.w - x, Y: build.y + y } : road === 'E' ? { X: build.x + build.w - y, Y: build.y + build.h - x } : road === 'S' ? { X: build.x + x, Y: build.y + build.h - y } : { X: build.x + y, Y: build.y + x };
  const toWorld = (r: Rect): Rect => { const a = pt(r.x, r.y), b = pt(r.x + r.w, r.y + r.h); return { x: Math.min(a.X, b.X), y: Math.min(a.Y, b.Y), w: Math.abs(a.X - b.X), h: Math.abs(a.Y - b.Y) }; };
  return { road, sb, build, frontAlongX, W, D, pt, toWorld };
}
// Entrance: which third of the road wall a door at fraction t (west to east, or north to south) sits in, and whether Vastu
// counts that third as good or bad for this road side.
const doorSets = (road: Side, north = 0) => { const f = sideFaces(road, north); return f in ENTRANCE_RULE ? ENTRANCE_RULE[f as Side] : { NE: { good: ['N', 'NE', 'E'], bad: [] }, SE: { good: ['E', 'S'], bad: [] }, SW: { good: ['S', 'W'], bad: ['SW'] }, NW: { good: ['N', 'W'], bad: [] } }[f as 'NE'] as { good: Zone[]; bad: Zone[] }; };
function entranceZone(road: Side, t: number, north = 0): Zone {
  const third = t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2, horizontal = road === 'N' || road === 'S';
  if (north) return zoneAt(road === 'N' ? { x: t, y: 0 } : road === 'S' ? { x: t, y: 1 } : road === 'E' ? { x: 1, y: t } : { x: 0, y: t }, frameOf(cornersOf({ x: 0, y: 0, w: 1, h: 1 }), north));
  return horizontal ? (road === 'N' ? (['NW', 'N', 'NE'] as Zone[]) : (['SW', 'S', 'SE'] as Zone[]))[third] : (road === 'E' ? (['NE', 'E', 'SE'] as Zone[]) : (['NW', 'W', 'SW'] as Zone[]))[third];
}
const layoutConfig = (cfg: PlanConfig): LayoutConfig => ({ extWall: cfg.extWall, intWall: cfg.intWall, door: cfg.door, bathDoor: cfg.bathDoor, mainDoor: cfg.mainDoor, bayW: cfg.bayW, bayLen: cfg.bayLen });
const layoutInputOf = (i: PlanInput): LayoutInput => ({ bedrooms: i.bedrooms, bathrooms: i.bathrooms, levels: i.levels, parking: i.parking, utility: !!i.utilityRoom, balcony: i.balcony, terraceStairs: i.terraceStairs, vastu: i.vastu, openPlan: i.style === 'open' });
// Every arrangement of the automatic house for this plot, best first (layout.ts), with Vastu answered in compass terms.
export function candidatesFor(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): HouseCandidate[] {
  const { road, W, D, pt, toWorld } = localFrame(i), horizontal = road === 'N' || road === 'S';
  const north = cleanNorth(i.north), sets = doorSets(road, north), zoneOf = (r: Rect, house: Rect) => zoneOn(toWorld(r), toWorld(house), north);
  const doorZone = (x: number, house: Rect) => { const hw = toWorld(house), p = pt(x, 0), z = entranceZone(road, horizontal ? (p.X - hw.x) / hw.w : (p.Y - hw.y) / hw.h, north); return { good: sets.good.includes(z), bad: sets.bad.includes(z) }; };
  return houseCandidates(layoutInputOf(i), layoutConfig(cfg), W, D, zoneOf, doorZone, `${i.facing}${north || ''}`);
}

// ---- Vastu review from the actual room rectangles ----
// The same review for every plan, whoever arranged its rooms (solver/plan.ts uses it too).
export function vastuReview(p: Pick<Plan, 'floors' | 'shell' | 'build' | 'program' | 'roadSide'> & { facing: Facing; door: Door | null; north?: number }): { checks: Check[]; entrance: Zone } {
  const { floors, shell, build, program, door: entryDoor } = p, road = p.roadSide, checks: Check[] = [], center = { x: shell.x + shell.w / 3, y: shell.y + shell.h / 3, w: shell.w / 3, h: shell.h / 3 };
  const rateRooms = (list: { f: Floor; r: Room }[], ok: Zone[], soft: Zone[]) => {
    const bad = list.filter(({ r }) => !ok.includes(r.vz) && !soft.includes(r.vz)), warn = list.filter(({ r }) => soft.includes(r.vz));
    return { status: (bad.length ? 'fail' : warn.length ? 'warn' : 'pass') as CheckStatus, where: [...new Set(list.map(({ f, r }) => `${f.label}: ${r.name} in ${r.vz}`))].join('; ') };
  };
  const all = floors.flatMap(f => f.rooms.filter(r => !r.outside).map(r => ({ f, r })));
  const kitchens = all.filter(x => x.r.kind === 'kitchen');
  { const k = rateRooms(kitchens, SHARED_ROOM_RULES.kitchen.good, SHARED_ROOM_RULES.kitchen.acceptable); checks.push({ id: 'kitchen', title: 'Kitchen in southeast', tag: 'SE', status: kitchens.length ? k.status : program ? 'na' : 'fail', detail: kitchens.length ? `${k.where}.${k.status === 'warn' ? ' North-west is a traditional alternative.' : ''}` : program ? 'This building has no kitchen.' : 'No kitchen placed.' }); }
  const masters = all.filter(x => x.r.name === 'Main bedroom');
  { const m = rateRooms(masters, SHARED_ROOM_RULES.master_bedroom.good, SHARED_ROOM_RULES.master_bedroom.acceptable); checks.push({ id: 'master', title: 'Main bedroom in southwest', tag: 'SW', status: masters.length ? m.status : program ? 'na' : 'fail', detail: masters.length ? m.where + '.' : program ? 'This building has no main bedroom.' : 'No main bedroom placed.' }); }
  const bathrooms = all.filter(x => x.r.kind === 'bath'), bz = rateRooms(bathrooms, SHARED_ROOM_RULES.common_bathroom.good, SHARED_ROOM_RULES.common_bathroom.acceptable);
  const badBath = bathrooms.filter(x => ['NE', 'C', 'SW'].includes(x.r.vz));
  checks.push({ id: 'bath', title: 'Bathrooms in west / northwest', tag: 'W / NW', status: !bathrooms.length ? 'na' : badBath.length ? 'fail' : bz.status, detail: `${bathrooms.length} bathroom${bathrooms.length === 1 ? '' : 's'}: ${[...new Set(bathrooms.map(x => x.r.vz))].join(', ')}.${badBath.length ? ' Bathrooms must stay out of north-east, centre and south-west.' : ''}` });
  const stairRooms = all.filter(x => x.r.kind === 'stairs');
  checks.push(stairRooms.length ? (() => { const s = rateRooms(stairRooms, SHARED_STAIR_RULE.good, SHARED_STAIR_RULE.acceptable), bad = stairRooms.some(x => ['NE', 'C'].includes(x.r.vz)); return { id: 'stairs', title: 'Stairs in south / west', tag: 'S / W', status: bad ? 'fail' : s.status, detail: `Staircase is in ${[...new Set(stairRooms.map(x => x.r.vz))].join(', ')} on every floor.` } as Check; })() : { id: 'stairs', title: 'Stairs in south / west', tag: 'Not applicable', status: 'na', detail: 'One floor: no internal staircase is requested.' });
  let entrance: Zone = 'C';
  // Entrance: where the actual door sits along the road wall, and what room it opens into.
  if (entryDoor) {
    const door = entryDoor, horizontal = road === 'N' || road === 'S', t = horizontal ? (door.x - shell.x) / shell.w : (door.y - shell.y) / shell.h;
    const zoneAlong = entranceZone(road, t, p.north);
    entrance = zoneAlong;
    const into = floors[0].rooms.find(r => r.id === door.room)!, sets = doorSets(road, p.north), ok = sets.good.includes(zoneAlong), bad = sets.bad.includes(zoneAlong);
    const wrongRoom = into.kind === 'kitchen' || into.kind === 'bath' || into.kind === 'bed';
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: `${zoneAlong} of ${p.facing.toLowerCase()} wall`, status: wrongRoom || bad ? 'fail' : ok ? 'pass' : 'warn', detail: `The ${p.facing.toLowerCase()} entry door sits in the ${dirWord(zoneAlong)} third of the wall and opens into the ${into.name.toLowerCase()}. Exact pada needs expert review.` });
    const onRoad = (road === 'N' && near(door.y, build.y)) || (road === 'S' && near(door.y, build.y + build.h)) || (road === 'W' && near(door.x, build.x)) || (road === 'E' && near(door.x, build.x + build.w));
    checks.push({ id: 'road', title: 'Entry on the selected road side', tag: road === 'N' ? 'North' : road === 'E' ? 'East' : road === 'S' ? 'South' : 'West', status: onRoad ? 'pass' : 'fail', detail: onRoad ? `The entry door and the road are both on the ${p.facing.toLowerCase()} boundary.` : `The entry door is not on the ${p.facing.toLowerCase()} boundary.` });
  } else {
    checks.push({ id: 'entrance', title: 'Entrance position on the road side', tag: p.facing, status: 'fail', detail: 'No entry door could be placed on the road side.' });
  }
  { const heavy = (r: Room) => r.kind === 'kitchen' || r.kind === 'bath' || r.kind === 'stairs' || r.kind === 'lift', intr = floors.map(f => ({ f, a: f.rooms.filter(heavy).reduce((n, r) => n + overlapArea(r, center), 0) / (center.w * center.h) })), worst = intr.reduce((a, b) => b.a > a.a ? b : a);
    checks.push({ id: 'centre', title: 'Centre kept free of kitchen, bath and stairs', tag: 'Centre', status: worst.a <= 0.1 ? 'pass' : worst.a <= 0.25 ? 'warn' : 'fail', detail: `The central ninth (${r1(center.w)} × ${r1(center.h)} ft) is ${Math.round((1 - worst.a) * 100)}% free of kitchen, bathrooms and stairs${floors.length > 1 ? ' on every floor' : ''}.` }); }
  return { checks, entrance };
}

// The Vastu score of a plan by the usual rules (vastu.ts), before it has furniture: for comparing arrangements. The person's own
// reading of the rules is left out, so changing the review never moves a room.
type Bare = { label?: string; rooms: (Rect & { id?: string; name: string; kind: RoomKind; outdoor?: boolean; outside?: boolean })[]; doors: Door[] };
export function vastuScore(p: { floors: Bare[] } & Pick<Plan, 'plotE' | 'plotN' | 'roadSide'>, i: PlanInput): number {
  const rect = (r: Rect) => cornersOf(r).map(q => ({ x: q.x * FT_CM, y: q.y * FT_CM }));
  const doc: VastuDoc = {
    plot: { w: p.plotE * FT_CM, h: p.plotN * FT_CM, road: p.roadSide }, north: cleanNorth(i.north), source: i,
    floors: p.floors.map(f => ({ name: f.label ?? '', walls: [], ext: 23, int: 11.5, items: [], rooms: f.rooms.map((r, k) => ({ id: r.id ?? `r${k}`, name: r.name, kind: r.kind, pts: rect(r), ...(r.outdoor || r.outside ? { outdoor: true } : {}), ...(r.outside || r.kind === 'parking' ? { walls: false } : {}) })),
      openings: f.doors.map((d, k) => ({ id: `d${k}`, kind: 'door' as const, style: d.entry ? 'main' as const : 'single' as const, x: d.x * FT_CM, y: d.y * FT_CM, angle: d.wall === 'h' ? 0 : 90, width: d.width * FT_CM, height: 210 })) })),
  };
  return reviewVastu(doc, true).score;
}
const FT_CM = 30.48;

// One plan: a room-list layout with variant v, or the automatic house from one arrangement (cand) of layout.ts.
function buildOnce(i: PlanInput, cfg: PlanConfig, v: Variant | null, cand?: HouseCandidate): Plan {
  const { plotE, plotN } = plotExtent(i), { road, sb, build, frontAlongX, W, D, pt, toWorld } = localFrame(i);
  const te = cfg.extWall, ti = cfg.intWall, north = cleanNorth(i.north);
  const floors: Floor[] = [], issues: Issue[] = [];
  const issue = (id: string, level: Issue['level'], message: string) => { if (!issues.some(x => x.id === id)) issues.push({ id, level, message }); };
  const program = isProgram(i), type: BuildingType = i.type || 'house';
  let frontEdges: number[], depthEdges: number[], shell = build;
  const addFloor = (level: number, list: LRoom[]) => {
    const key = `f${level}`, label = level === 0 ? 'Ground' : `Floor ${level}`;
    const rooms: Room[] = list.map((l, k) => { const w = toWorld(l); return { id: `${key}-${k}`, name: l.name, zone: 'C' as Zone, vz: 'C' as Zone, kind: l.kind, cat: catOf(l.name, l.kind), x: w.x, y: w.y, w: w.w, h: w.h, inner: { ...w }, area: 0, transit: l.transit, outdoor: l.outdoor, outside: l.outside, entry: l.entry, ...(l.attach ? { attach: l.attach } : {}), ...(l.common ? { common: true } : {}) }; });
    floors.push({ label, rooms, doors: [], windows: [], area: { gross: 0, usable: 0, circulation: 0, walls: 0 } });
  };
  if (program) {
    // Rooms from the programme (counts and sizes); mirroring and reversing the order are the variants tried for Vastu.
    const lay = layoutProgram(i, programOf(i), W, D, !!v?.privRight, !!v?.masterRear, v?.vastu ? (r, house) => zoneOn(toWorld(r), toWorld(house), north) : undefined,
      v?.vastu ? floors => 100 - vastuScore({ floors: floors.map(rooms => ({ rooms: rooms.map(r => ({ ...r, ...toWorld(r) })), doors: [] })), plotE, plotN, roadSide: road }, i) : undefined);
    lay.floors.forEach((list, level) => addFloor(level, list));
    shell = toWorld(lay.shell); frontEdges = lay.frontEdges; depthEdges = lay.depthEdges;
    for (const n of lay.notes) issue(`scale-${issues.length}`, n.level, n.message);
  } else {
    // The automatic house: one arrangement from layout.ts, every floor on the same walls.
    const c = cand!;
    c.floors.forEach((list, level) => addFloor(level, list as LRoom[]));
    shell = toWorld(c.house);
    // Dimension chains: the rooms along the road side across the frontage, and the rooms along the left side in depth.
    const g = c.floors[0], uniq = (a: number[]) => [...new Set(a.map(x => Math.round(x * 1000) / 1000))].sort((p, q) => p - q);
    const left = Math.min(...g.map(r => r.x));
    frontEdges = uniq(g.filter(r => r.y < 1e-6).flatMap(r => [r.x, r.x + r.w]));
    depthEdges = uniq(g.filter(r => Math.abs(r.x - left) < 1e-6).flatMap(r => [r.y, r.y + r.h]));
  }
  const mapEdges = (edges: number[], along: 'x' | 'y', frontage: boolean) => [...new Set(edges.map(e => { const p = frontage ? pt(e, 0) : pt(0, e); return along === 'x' ? p.X : p.Y; }))].sort((a, b) => a - b);
  const cols = frontAlongX ? mapEdges(frontEdges, 'x', true) : mapEdges(depthEdges, 'x', false);
  const rows = frontAlongX ? mapEdges(depthEdges, 'y', false) : mapEdges(frontEdges, 'y', true);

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
      r.area = r.inner.w * r.inner.h; r.vz = zoneOn(r, shell, north); r.zone = zoneOfRect(r, shell);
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
  // Openings beyond each room's own door, for buildings used by the public: the stage front an audience looks through, an open
  // reception, the kitchen's service door to the restaurant, a guest room's entry, and a second way out of a large hall
  // that has no emergency exit of its own.
  const extraOpenings = (f: Floor) => {
    const add = (id: string, a: Room, b: Room, width: number, open: boolean, at = 0.5) => {
      const s = shared(a, b); if (!s) return;
      const w = Math.min(width, s.hi - s.lo - 1.5), c = Math.max(s.lo + 0.75 + w / 2, Math.min(s.hi - 0.75 - w / 2, s.lo + (s.hi - s.lo) * at));
      if (w < cfg.door - 1e-6 || f.doors.some(d => d.wall === s.wall && near(s.wall === 'v' ? d.x : d.y, s.at) && Math.abs((s.wall === 'v' ? d.y : d.x) - c) < (d.width + w) / 2 + 0.3)) return;
      const side = s.wall === 'v' ? (b.x >= s.at - EPS ? 1 : -1) : (b.y >= s.at - EPS ? 1 : -1);
      f.doors.push({ id, room: b.id, from: a.id, x: s.wall === 'v' ? s.at : c, y: s.wall === 'v' ? c : s.at, wall: s.wall, width: w, t: ti, swing: s.wall === 'v' ? { x: side, y: 0 } : { x: 0, y: side }, hinge: at > 0.5 ? 'hi' : 'lo', ...(open ? { open: true } : {}) });
    };
    const find = (re: RegExp) => f.rooms.find(r => re.test(r.name)), hall = find(/^Auditorium/), stage = find(/^Screen/), eat = find(/^Restaurant/), cook = f.rooms.find(r => r.kind === 'kitchen');
    if (hall && stage) add(`stage-${hall.id}`, hall, stage, Math.max(hall.w, hall.h), true);
    if (eat && cook) add(`service-${cook.id}`, eat, cook, cfg.door, false, 0.25);
    for (const d of f.doors) {
      const a = f.rooms.find(r => r.id === d.from), b = f.rooms.find(r => r.id === d.room)!;
      if (a?.name.startsWith('Room entry') || b.name.startsWith('Lift hall')) d.open = true;
      if (a?.entry && /^(Reception|Ticket counter)/.test(b.name)) { const s = shared(a, b)!; d.open = true; d.width = Math.min(8, s.hi - s.lo - 1.5); }
    }
    // A hall for more than about 50 people gets two doors far apart; a family's home theatre keeps one.
    for (const r of f.rooms) if (r.kind === 'hall' && r.w * r.h > 400 && !/^(Screen|Home theatre)/.test(r.name) && !f.doors.some(d => d.exit && d.room === r.id)) {
      const d = f.doors.find(q => q.room === r.id && !q.open), way = d && f.rooms.find(q => q.id === d.from), s = way && shared(way, r);
      if (!d || !s || s.hi - s.lo < 14) continue;
      const off = cfg.door / 2 + 1.5; // the first door moves to one end of the wall, the second stands at the other
      if (s.wall === 'v') d.y = s.lo + off; else d.x = s.lo + off;
      add(`exit-${r.id}`, way!, r, cfg.door, false, 0.97);
    }
  };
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
      const attached = cur.kind === 'bed' || cur.kind === 'kitchen' || cur.name.startsWith('Store') || f.rooms.some(x => x.attach === cur.name); // a bedroom can open into its own bath, but nobody walks through it to reach other rooms
      if (cur !== start && !isTransit(cur) && !attached) continue; // bedrooms, baths and the kitchen are never passed through
      for (const nb of f.rooms) {
        if (nb === cur || done.has(nb.id) || nb.kind === 'parking' || nb.outside) continue;
        if (nb.attach && cur.name !== nb.attach) continue; // an attached bathroom or dressing area opens only from its own bedroom
        if (nb.common && cur !== start && !isTransit(cur)) continue; // a common bathroom opens from a hall or passage
        // Stairs beside the corridor open from it on every floor, so each flight is met at the same place.
        if (program && nb.kind === 'stairs' && !/^(Corridor|Passage)/.test(cur.name) && f.rooms.some(q => { const t = /^(Corridor|Passage)/.test(q.name) && shared(q, nb); return !!t && t.hi - t.lo >= doorWidth(nb) + 0.5; })) continue;
        const s = shared(cur, nb);
        if (!s || s.hi - s.lo < doorWidth(nb) + 0.5) continue;
        if (cur !== start && !isTransit(cur) && !(nb.kind === 'bath' && cur.kind === 'bed') && !(nb.attach && nb.attach === cur.name) && !(/^(Utility|Linen)/.test(nb.name) && (cur.kind === 'kitchen' || cur.name.startsWith('Store')))) continue;
        const d = dist.get(cur.id)! + (cur.kind === 'open' ? 1 : cur.kind === 'bed' ? 0.5 : 1.5);
        if (d < (dist.get(nb.id) ?? Infinity)) { dist.set(nb.id, d); parent.set(nb.id, cur); open.push(nb); }
      }
    }
    for (const r of f.rooms) {
      if (r.kind === 'parking' || r.outside) continue;
      const p = parent.get(r.id);
      if (p === null && r === start && ground) {
        // Entry door on the road wall of the foyer.
        // A building open to the public has a wider main door than a home.
        const w = program && !BUILDING_TYPES[type].residential && (road === 'N' || road === 'S' ? r.w : r.h) > 10 ? 6 : cfg.mainDoor, e = onEdge(r);
        if (!e[road]) continue;
        const horizontal = road === 'N' || road === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h;
        // In the middle of the wall, or slid towards one end when only then is there room for a window beside it (the room
        // needs daylight); among those, in a good third of the road wall for Vastu, then nearest the middle.
        const centre = (lo + hi) / 2, windowFits = (c: number) => Math.max(c - w / 2 - 0.75 - (lo + te), hi - te - (c + w / 2 + 0.75)) >= 3.5;
        const zoneRank = (c: number) => { const z = entranceZone(road, horizontal ? (c - shell.x) / shell.w : (c - shell.y) / shell.h, north), sets = doorSets(road, north); return sets.good.includes(z) ? 0 : sets.bad.includes(z) ? 2 : 1; };
        // A door near the edge of a third counts as the poorer of the two it stands by.
        const near_ = (horizontal ? shell.w : shell.h) * 0.03, rankAt = (c: number) => Math.max(zoneRank(c - near_), zoneRank(c), zoneRank(c + near_));
        const spots = [centre, lo + te + 0.5 + w / 2, hi - te - 0.5 - w / 2, ...(hi - lo > 20 ? [lo + (hi - lo) * 0.3, lo + (hi - lo) * 0.7] : [])].filter(c => c - w / 2 >= lo + te - 1e-9 && c + w / 2 <= hi - te + 1e-9);
        spots.sort((p1, p2) => Number(windowFits(p2)) - Number(windowFits(p1)) || rankAt(p1) - rankAt(p2) || Math.abs(p1 - centre) - Math.abs(p2 - centre));
        const mid = spots[0] ?? centre;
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
      // A door to a balcony stands at one end of the wall, which leaves the rest of it for the window.
      const s = shared(p, r)!, w = doorWidth(r), mid = r.outdoor && r.attach && s.hi - s.lo > w + 5 ? s.lo + te + 0.5 + w / 2 : (s.lo + s.hi) / 2;
      const roomLo = s.wall === 'v' ? r.y : r.x, roomHi = s.wall === 'v' ? r.y + r.h : r.x + r.w;
      const hinge: 'lo' | 'hi' = (mid - w / 2 - roomLo) <= (roomHi - mid - w / 2) ? 'lo' : 'hi';
      const side = s.wall === 'v' ? (r.x >= s.at - EPS ? 1 : -1) : (r.y >= s.at - EPS ? 1 : -1);
      f.doors.push({ id: `d-${r.id}`, room: r.id, from: p.id, x: s.wall === 'v' ? s.at : mid, y: s.wall === 'v' ? mid : s.at, wall: s.wall, width: w, t: ti, swing: s.wall === 'v' ? { x: side, y: 0 } : { x: 0, y: side }, hinge });
    }
    const exit = ground ? emergencyExit({ type, rooms: f.rooms, doors: f.doors, shell, plotE, plotN, road, width: cfg.door, extWall: te }) : null;
    if (exit) f.doors.push(exit);
    if (program) extraOpenings(f);
  }
  // ---- Every room against its Indian room preset (rooms.ts): smallest clear width and area. A bathroom whose door opens
  // from a bedroom is an attached bathroom; other rooms with no preset (study, store, shops) use the habitable-room rule.
  for (const f of floors) for (const r of f.rooms) {
    // Rooms people walk through are checked by layout.ts for the automatic house; a room-list plan checks them here too.
    if (r.kind === 'parking' || r.outdoor || r.outside || r.kind === 'garden' || r.kind === 'pool' || r.kind === 'lift' || (r.transit && r.kind !== 'open' && !program)) continue;
    if (program && !BUILDING_TYPES[type].residential && !/^(Bath|Toilet|Kitchen|Stairs)/.test(r.name)) continue; // shops, halls: their own sizes
    const door = f.doors.find(d => d.room === r.id), from = door?.from ? f.rooms.find(x => x.id === door.from) : null;
    const found = minimumFor(r, from);
    if (!found) continue;
    const rule = !program && found.key ? { ...found, min: houseMinimum(found.key) } : found; // the main bedroom is the one 9.5 m² room
    const small = rule.key === 'passage' ? (Math.min(r.inner.w, r.inner.h) < rule.min.w - 1e-6 ? `${r.name} is only ${r1(Math.min(r.inner.w, r.inner.h))} ft wide; a passage needs at least ${Math.ceil(rule.min.w * 10) / 10} ft.` : null) : belowMinimum(rule.key, r.inner.w, r.inner.h, r.name, rule.min);
    if (small) issue(`min-${f.label}-${r.name}`, 'error', small);
  }
  if (type === 'theatre') for (const r of floors[0].rooms) if (r.name === 'Auditorium') issue('seats', 'error', `The auditorium is only ${r1(Math.min(r.inner.w, r.inner.h))} ft across at its narrowest: there is no room for rows of seats with aisles and space in front of the screen. Use a larger plot, or make the other rooms smaller.`);
  if (!entryDoor) issue('entry', 'error', `The ${program ? 'entry room' : 'entry foyer'} is not wide enough on the road side for a door.`);
  const glass = ARCH_STYLES[i.arch || 'contemporary'].window; // modern homes get wider windows, traditional ones smaller

  // ---- Windows and ventilation on external walls ----
  for (const f of floors) for (const r of f.rooms) {
    // A lobby gets a small window when it reaches an outer wall, and needs none when it does not.
    const lobbyOutside = r.name === 'Lobby' && Object.values(sideContact(r, f.rooms)).includes('outer');
    if ((r.kind === 'open' && !/^Passage/.test(r.name) && !lobbyOutside) || r.kind === 'parking' || r.outside || r.kind === 'garden' || r.kind === 'pool' || r.kind === 'lift' || r.outdoor || r.name.startsWith('Balcony')) continue;
    if (isDarkRoom(r.name)) continue;
    const e = sideContact(r, f.rooms), small = r.kind === 'bath' || r.kind === 'pooja' || r.kind === 'stairs' || r.kind === 'open' || /^(Utility|Linen|Store|Dress|Pantry|Shop store|Office store|Walk-in)/.test(r.name);
    const want = (r.kind === 'kitchen' ? cfg.kitchenWindow : small ? cfg.smallWindow : cfg.window) * (small ? 1 : glass);
    let got = 0;
    for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
      if (e[side] !== 'outer') continue;
      const horizontal = side === 'N' || side === 'S', lo = horizontal ? r.x : r.y, hi = horizontal ? r.x + r.w : r.y + r.h, len = hi - lo - 2 * te;
      if (len < 1.5) continue;
      const at = horizontal ? (side === 'N' ? r.y : r.y + r.h) : (side === 'W' ? r.x : r.x + r.w);
      const put = (c: number, w: number, k: number) => { f.windows.push({ id: `w-${r.id}-${side}${k}`, room: r.id, x: horizontal ? c : at, y: horizontal ? at : c, wall: horizontal ? 'h' : 'v', width: w, t: te, type: 'window' }); got++; };
      const door = f.doors.find(d => (d.room === r.id || d.from === r.id) && (horizontal ? d.wall === 'h' && near(d.y, at) : d.wall === 'v' && near(d.x, at)));
      if (door) {
        // A wall with a door in it (the main door, or one to a balcony or terrace): a window in the longer stretch beside the door, when there is room for one.
        const dc = horizontal ? door.x : door.y, segs: [number, number][] = [[lo + te, dc - door.width / 2 - 0.75], [dc + door.width / 2 + 0.75, hi - te]];
        const [a, b] = segs.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p)), room = b - a;
        if (room >= Math.min(want, 3) + 0.5) put((a + b) / 2, Math.min(want, room - 0.5), 0);
        continue;
      }
      const w = Math.min(want, len - 1), n = len >= 12 && !small ? 2 : 1;
      for (let k = 0; k < n; k++) put(lo + (hi - lo) * (n === 1 ? 0.5 : k === 0 ? 0.28 : 0.72), w, k);
    }
    if (!got) {
      if (r.kind === 'bath' || small) f.windows.push({ id: `v-${r.id}`, room: r.id, x: r.inner.x + r.inner.w / 2, y: r.inner.y + r.inner.h / 2, wall: 'h', width: 1, t: 0, type: 'vent' });
      else if (!f.doors.some(d => d.entry && d.room === r.id)) issue(`light-${r.name}`, 'warn', `${r.name} has no external wall for a window; add a light well or skylight.`);
      // The room the main door opens into, its only outer wall taken by the door: no daylight in the living room.
      else if ((!program || BUILDING_TYPES[type].residential) && (r.kind === 'living' || r.kind === 'bed' || r.kind === 'kitchen') && !/lobby/i.test(r.name)) issue(`light-${r.name}`, 'error', `${r.name} has no room for a window beside the main door.`);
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

  const { checks, entrance } = vastuReview({ floors, shell, build, program, roadSide: road, facing: i.facing, door: entryDoor, north });

  // ---- Room fit: explain what does not fit and offer a valid alternative ----
  const plotArea = plotAreaOf(i), grossBuiltUp = footprint * i.levels, irr = irregularPlot(i);
  if (irr) {
    // Slanting sides, a cut corner or a notch leave parts of the buildable area outside the house rectangle: say so, they stay open.
    const spare = polygonAreaFt(irr.inset.map(p => ({ x: p.x, y: p.y }))) - build.w * build.h;
    if (spare > 0.1 * build.w * build.h) issue('irregular', 'warn', `The plot's shape leaves about ${Math.round(spare)} sq ft inside the margins outside the ${r1(build.w)} × ${r1(build.h)} ft house rectangle; it stays as open space.`);
  }
  return {
    plotE, plotN, ...(irr ? { outline: irr.outline, buildOutline: irr.inset } : {}), build, shell, type, program, setbacks: sb, roadSide: road, entrance, door: entryDoor ? { x: (entryDoor as Door).x, y: (entryDoor as Door).y } : { x: build.x + build.w / 2, y: build.y + build.h / 2 },
    floors, checks, issues, alternative: null, warnings: issues.map(x => x.message), cols, rows, parking,
    footprint, grossBuiltUp, plotArea, openArea: plotArea - footprint,
    wallsTotal: floors.reduce((n, f) => n + f.area.walls, 0), usableTotal: floors.reduce((n, f) => n + f.area.usable, 0), circulationTotal: floors.reduce((n, f) => n + f.area.circulation, 0),
  };
}
function setbacksOf(i: PlanInput) { return setbackSides(i.facing, i); }

// Builds every variant and keeps the one with the fewest problems and the best Vastu result (the first wins a tie).
// The main Vastu rules (kitchen, main bedroom, entrance) weigh half as much again as the others, as in layout.ts.
const MAIN_CHECKS = new Set(['kitchen', 'master', 'entrance']);
const planScore = (p: Plan) => p.issues.filter(x => x.level === 'error').length * 100 + p.issues.filter(x => x.level === 'warn').length * 2 + p.checks.reduce((n, c) => n + (c.status === 'fail' ? 6 : c.status === 'warn' ? 2 : 0) * (MAIN_CHECKS.has(c.id) ? 1.5 : 1), 0);
// How much of the walls upstairs stands on a wall of the floor below, 0 to 100. Open terraces, balconies and car porches have no walls of their own.
export function wallsOver(floors: Pick<Floor, 'rooms'>[]): number {
  const edges = (f: Pick<Floor, 'rooms'>) => f.rooms.filter(r => !r.outside && !r.outdoor && !['garden', 'parking', 'pool'].includes(r.kind)).flatMap(r => [[0, r.x, r.y, r.y + r.h], [0, r.x + r.w, r.y, r.y + r.h], [1, r.y, r.x, r.x + r.w], [1, r.y + r.h, r.x, r.x + r.w]]);
  let all = 0, held = 0;
  floors.slice(1).forEach((f, k) => {
    const below = edges(floors[k]);
    for (const [way, at, from, to] of edges(f)) {
      all += to - from; let p = from;
      for (const [, , a, b] of below.filter(b => b[0] === way && Math.abs(b[1] - at) < 0.5).sort((a, b) => a[2] - b[2])) if (b > p) { held += Math.max(0, Math.min(b, to) - Math.max(a, p)); p = Math.max(p, Math.min(b, to)); }
    }
  });
  return all ? 100 * held / all : 100;
}
// Bathrooms that stand for more than half over a living or dining room of the floor below, where their pipes would run in its ceiling.
export const bathsOverLiving = (floors: Pick<Floor, 'rooms'>[]): number => floors.slice(1).reduce((n, f, k) => n + f.rooms.filter(r => r.kind === 'bath' && floors[k].rooms.some(q => (q.kind === 'living' || /dining/i.test(q.name)) && !q.outdoor
  && Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y)) > 0.5 * r.w * r.h)).length, 0);
const LEAK = 12, STRIP = 3; // for each of them, and for each bathroom more than 2.5 times as long as wide, when arrangements are compared
const stripBaths = (floors: Pick<Floor, 'rooms'>[]) => floors.reduce((n, f) => n + f.rooms.filter(r => r.kind === 'bath' && Math.max(r.w, r.h) > 2.5 * Math.min(r.w, r.h)).length, 0);
const STACKED = 90, stackScore = (i: PlanInput, p: Plan) => i.levels > 1 && ['house', 'villa', 'mansion'].includes(i.type || 'house') ? 0.5 * Math.max(0, STACKED - wallsOver(p.floors)) + LEAK * bathsOverLiving(p.floors) + STRIP * stripBaths(p.floors) : 0;
// What each point missing from the Vastu score costs an arrangement when they are compared. Set when Vastu is not wanted: nothing.
// A staircase in the north-east or the centre costs more on its own: it is the one heavy part that cannot be moved later.
const VASTU_POINT = 0.5, HEAVY = 8, vastuCost = (i: PlanInput, p: Plan) => i.vastu === false ? 0 : VASTU_POINT * (100 - vastuScore(p, i)) + (p.checks.some(c => c.id === 'stairs' && c.status === 'fail') ? HEAVY : 0);
export function buildPlan(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Plan {
  const program = isProgram(i);
  i = { ...i, utility: false, levels: Math.max(1, Math.min(program ? BUILDING_TYPES[i.type || 'house'].maxLevels : 3, Math.round(i.levels) || 1)) }; // no utility room (or upstairs linen store) in the 2D design
  let best: Plan | null = null, bestScore = Infinity;
  // Room-programme layouts only use the mirror and order choices.
  // A variant the person picked is used as it is; otherwise every allowed one is tried.
  let chosen: HouseCandidate | null = null;
  if (program) {
    const allowed = allowedVariants(i), picked = i.variant !== undefined && allowed.includes(i.variant) ? [i.variant] : allowed;
    for (const k of picked) { const p = buildOnce(i, cfg, VARIANTS[k]), sc = planScore(p) + stackScore(i, p) + vastuCost(i, p); if (sc < bestScore - 1e-9) { best = p; bestScore = sc; } }
  } else {
    // The automatic house: the arrangement the person picked, or the best few from layout.ts built and compared in full.
    const cands = candidatesFor(i, cfg), mine = i.variant !== undefined ? cands.filter(c => c.id === i.variant) : [], ok = cands.filter(c => c.fits);
    for (const c of mine.length ? mine : ok.length ? ok.slice(0, 2 * HOUSE_OPTIONS) : cands.slice(0, 3)) { const p = buildOnce(i, cfg, null, c), sc = planScore(p) + c.score + vastuCost(i, p); if (sc < bestScore - 1e-9) { best = p; bestScore = sc; chosen = c; } }
  }
  const plan = best!;
  plan.score = bestScore;
  // No arrangement keeps every room at its minimum size with a door, light and air: say why (rooms are never squeezed).
  if (chosen && !chosen.fits) { plan.issues.unshift(...chosen.problems.slice(0, 4).map((message, k) => ({ id: `layout-${k}`, level: 'error' as const, message }))); plan.warnings = plan.issues.map(x => x.message); }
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

// Arrangements tried for a plan (indexes into VARIANTS). Room-list layouts only use the mirror and order choices.
// For the automatic house: the best arrangements from layout.ts that fit, by their ids (built in full and compared).
const HOUSE_OPTIONS = 8;
function allowedVariants(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG) { return arrangementIds(i, 2 * HOUSE_OPTIONS, cfg); }
// The arrangements that can be asked for as PlanInput.variant, the planner's favourites first (ai-layout.ts looks further down the list).
export function arrangementIds(i: PlanInput, max: number, cfg: PlanConfig = PLAN_CONFIG): number[] {
  if (!isProgram(i)) return candidatesFor({ ...i, levels: Math.max(1, Math.min(3, Math.round(i.levels) || 1)) }, cfg).filter(c => c.fits).slice(0, max).map(c => c.id);
  const byVastu = i.vastu !== false && i.type !== 'resort';
  return VARIANTS.flatMap((v, k) => v.vastu && !byVastu ? [] : [k]);
}
// buildPlan without the search for a smaller home when the rooms do not fit: for comparing many arrangements quickly.
export const probePlan = (i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): Plan => buildPlan(i, { ...cfg, _probe: true } as PlanConfig);

// ---- Layout variants: the different arrangements of the same rooms that fit, best first, for the person to choose ----
export type PlanVariant = { variant: number; title: string; detail: string; input: PlanInput; plan: Plan; score: number };
const signature = (p: Plan) => JSON.stringify(p.floors.map(f => f.rooms.map(r => [r.name, Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]).sort()));
export function describeVariant(i: PlanInput, k: number) {
  if (!isProgram(i)) return candidatesFor({ ...i, levels: Math.max(1, Math.min(3, Math.round(i.levels) || 1)) }, PLAN_CONFIG).find(c => c.id === k)?.title ?? 'Layout';
  const v = VARIANTS[k];
  if (v.vastu) return [v.privRight ? 'Mirror image (left and right swapped)' : 'Standard arrangement', 'rooms placed by Vastu directions'].join(', ');
  return [v.privRight ? 'Mirror image (left and right swapped)' : 'Standard arrangement', v.masterRear ? 'bedrooms nearer the road' : 'bedrooms towards the back'].join(', ');
}
export function planVariants(i: PlanInput, max = 4, cfg: PlanConfig = PLAN_CONFIG): PlanVariant[] {
  const base: PlanInput = { ...i }; delete base.variant;
  const seen = new Set<string>(), out: PlanVariant[] = [];
  // Ranked as buildPlan ranks them, so the first is the plan it picks on its own (ties keep the generator's order).
  const built = allowedVariants(base, cfg).map(k => { const input = { ...base, variant: k }, plan = buildPlan(input, cfg); return { k, input, plan, score: plan.score ?? planScore(plan) }; })
    .filter(x => fits(x.plan)).sort((a, b) => a.score - b.score);
  for (const x of built) {
    const sig = signature(x.plan); if (seen.has(sig)) continue; seen.add(sig);
    out.push({ variant: x.k, title: out.length === 0 ? 'Recommended' : `Option ${String.fromCharCode(65 + out.length)}`, detail: describeVariant(base, x.k), input: x.input, plan: x.plan, score: x.score });
    if (out.length >= max) break;
  }
  return out;
}

// ---- Presets: quick starts that fill the planner for a common home; the plot is the smallest that fits, found by search ----
export type PresetKey = '1bhk' | '2bhk' | '3bhk' | '4bhk' | 'villa' | 'duplex' | 'custom';
export const PRESETS: { key: PresetKey; label: string; sub: string; input: Partial<PlanInput> }[] = [
  { key: '1bhk', label: '1 BHK', sub: 'Compact home', input: { type: 'house', customSizes: false, bedrooms: 1, bathrooms: 1, levels: 1, parking: false, style: 'balanced' } },
  { key: '2bhk', label: '2 BHK', sub: 'Small family', input: { type: 'house', customSizes: false, bedrooms: 2, bathrooms: 2, levels: 1, parking: false, style: 'balanced' } },
  { key: '3bhk', label: '3 BHK', sub: 'With car porch', input: { type: 'house', customSizes: false, bedrooms: 3, bathrooms: 3, levels: 1, parking: true, style: 'balanced' } },
  { key: '4bhk', label: '4 BHK', sub: 'Large family', input: { type: 'house', customSizes: false, bedrooms: 4, bathrooms: 4, levels: 1, parking: true, style: 'balanced' } },
  { key: 'villa', label: 'Villa', sub: 'G+1, lawn and pool', input: { type: 'villa', customSizes: true, bedrooms: 4, bathrooms: 4, levels: 2, parking: true } },
  { key: 'duplex', label: 'Duplex', sub: 'Bedrooms upstairs', input: { type: 'house', customSizes: true, duplex: true, balcony: true, bedrooms: 3, bathrooms: 3, levels: 2, parking: true } },
  { key: 'custom', label: 'Custom', sub: 'Your own rooms and sizes', input: { type: 'house', customSizes: true } },
];
// The smallest plot (in 5 ft steps, frontage : depth near 3 : 4, never deeper than twice the frontage) on which this plan fits.
export function recommendedPlot(i: PlanInput, cfg: PlanConfig = PLAN_CONFIG): { width: number; depth: number } | null {
  const tries: { width: number; depth: number; area: number }[] = [];
  for (let w = 15; w <= 300; w += 5) for (let d = w; d <= Math.min(400, w * 2); d += 5) tries.push({ width: w, depth: d, area: w * d });
  tries.sort((a, b) => a.area - b.area || Math.abs(a.depth / a.width - 4 / 3) - Math.abs(b.depth / b.width - 4 / 3));
  const base: PlanInput = { ...i }; delete base.program; delete base.variant; delete base.plotId; delete base.shape; // a rectangle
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
// Every room meets its National Building Code minimum (rooms.ts), with a door, light and air (layout.ts).
// The planner tests check that each still fits and is still the smallest.
export const PRESET_PLOTS: Partial<Record<PresetKey, { width: number; depth: number }>> = {
  '1bhk': { width: 20, depth: 30 }, '2bhk': { width: 25, depth: 35 }, '3bhk': { width: 30, depth: 50 }, '4bhk': { width: 35, depth: 50 }, villa: { width: 35, depth: 65 }, duplex: { width: 35, depth: 50 },
};

// ---- Common plot sizes for each building type (frontage × depth, ft). Choosing a type sets its `standard` size ----
type Margins = Pick<PlanInput, 'front' | 'rear' | 'left' | 'right'>;
export type PlotSize = { label: string; width: number; depth: number; standard?: boolean; margins?: Partial<Margins> };
export const PLOT_SIZES: Partial<Record<BuildingType, PlotSize[]>> = {
  villa: [{ label: 'Small', width: 30, depth: 40 }, { label: 'Medium', width: 40, depth: 60, standard: true }, { label: 'Large', width: 50, depth: 80 }, { label: 'Luxury', width: 60, depth: 100 }],
  mansion: [{ label: 'Small', width: 60, depth: 80 }, { label: 'Medium', width: 80, depth: 100, standard: true }, { label: 'Large', width: 100, depth: 120 }, { label: 'Ultra-luxury', width: 120, depth: 150 }],
  apartment: [{ label: 'Small', width: 60, depth: 100 }, { label: 'Medium', width: 100, depth: 150, standard: true }, { label: 'Large', width: 150, depth: 200 }, { label: 'Premium', width: 200, depth: 300 }],
  // A 15 ft shop stands wall to wall in a row: with side margins there would be too little width left to build on.
  shop: [{ label: 'Small shop', width: 15, depth: 30, margins: { rear: 0, left: 0, right: 0 } }, { label: 'Medium', width: 30, depth: 50, standard: true }, { label: 'Large', width: 50, depth: 80 }, { label: 'Shopping complex', width: 100, depth: 150 }, { label: 'Shopping mall', width: 200, depth: 300 }],
  theatre: [{ label: 'Small', width: 100, depth: 150 }, { label: 'Medium', width: 150, depth: 200, standard: true }, { label: 'Large multiplex', width: 200, depth: 300 }, { label: 'Premium multiplex', width: 300, depth: 400 }],
  resort: [{ label: 'Small', width: 200, depth: 300 }, { label: 'Medium', width: 300, depth: 500, standard: true }, { label: 'Large', width: 500, depth: 800 }, { label: 'Luxury resort', width: 800, depth: 1000 }],
};
export const plotSizeOf = (i: PlanInput) => i.shape ? undefined : PLOT_SIZES[i.type || 'house']?.find(s => s.width === i.width && s.depth === i.depth);
// The input on a plot of this size: a rectangle, with rooms suggested afresh. Margins a size brought with it go when it goes.
export function withPlotSize(i: PlanInput, size: PlotSize): PlanInput {
  const { front, rear, left, right } = defaultInput(), old = plotSizeOf(i)?.margins, own = old && (Object.keys(old) as (keyof Margins)[]).every(k => i[k] === old[k]);
  return { ...i, ...(own ? { front, rear, left, right } : {}), width: size.width, depth: size.depth, ...size.margins, shape: undefined, program: undefined, variant: undefined };
}
// The plot for a newly chosen type. A listed plot keeps its size; a house gets the usual plot back only when the size came from another type.
export function withTypeSize(i: PlanInput, type: BuildingType): PlanInput {
  const was = i.type || 'house', size = PLOT_SIZES[type]?.find(s => s.standard) ?? (plotSizeOf(i) ? { label: '', width: defaultInput().width, depth: defaultInput().depth } : undefined);
  return { ...(size && type !== was && !i.plotId ? withPlotSize(i, size) : i), type };
}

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

export function summaryText(i: PlanInput, plan: Plan, e: Estimate, vastu?: number) { // vastu: the score of the Vastu tab
  const passed = plan.checks.filter(c => c.status === 'pass').length, total = plan.checks.filter(c => c.status !== 'na').length, review = plan.checks.filter(c => c.status === 'warn' || c.status === 'fail').length;
  return [`${i.name} — iSmart Realty Home Planner`, `${i.city ? i.city + ' · ' : ''}${plotLabel(i)}, ${i.facing}-facing plot (${Math.round(plan.plotArea)} sq ft)`,
    `${BUILDING_TYPES[i.type || 'house'].label} · ${ARCH_STYLES[i.arch || 'contemporary'].label} style`,
    plan.program ? `${i.levels} level${i.levels > 1 ? 's' : ''}, ${plan.floors.reduce((n, f) => n + f.rooms.filter(r => !r.outside && r.kind !== 'open').length, 0)} spaces` : `${i.levels} level${i.levels > 1 ? 's' : ''}, ${i.bedrooms} bedroom${i.bedrooms > 1 ? 's' : ''} and ${i.bathrooms} bathroom${i.bathrooms > 1 ? 's' : ''} per floor`,
    `Gross built-up: ${Math.round(plan.grossBuiltUp)} sq ft at ${inr(i.rate)}/sq ft`, `Indicative total: ${lakh(e.total)} (planning range ${lakh(e.range[0])} – ${lakh(e.range[1])})`,
    `Estimated build time: about ${timeline(plan).months} months`,
    vastu !== undefined ? `Vastu score: ${vastu} of 100 (traditional preferences)` : `Vastu placement review: ${passed} of ${total} selected checks passed${review ? `, ${review} need review` : ""}`, 'Concept only. Not a construction drawing, approval or guarantee; an architect must review the design.'].join('\n');
}