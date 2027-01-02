// Room-programme layouts for the Home Planner: houses with the person's own room sizes, villas, mansions, apartments,
// shops, theatres and resorts. A "programme" is the list of spaces with how many of each and their width × length.
// The layout keeps each room's area, sizes the building from those areas, and leaves the rest of the plot as garden.
// Pure functions, no UI. Lengths in feet. Local frame: x runs across the frontage, y runs from the road to the back.
import type { PlanInput, RoomKind } from './engine';
import { seatPlan } from './seating.ts';
import { HABITABLE_MIN, ROOM_PRESETS, minimumFor, presetOf } from './rooms.ts';
import { stackFloors, type Block } from './stacking.ts';
import { SHARED_ROOM_RULES, type CompassZone, type SharedRoomRule } from '../../../shared/room-rules.ts';

export type BuildingType = 'house' | 'villa' | 'mansion' | 'apartment' | 'shop' | 'theatre' | 'resort';
export type ArchStyle = 'modern' | 'contemporary' | 'traditional';
// front: the row along the road · side: along the corridor · back: at the far end of the corridor · outdoor: garden behind the building
export type SpaceZone = 'front' | 'side' | 'back' | 'outdoor';
// ground: ground floor only · upper: on every upper floor · all: on every floor · any: spread over the floors
export type SpaceLevel = 'ground' | 'upper' | 'all' | 'any';
// w is the width across (along the road for the front row, away from the corridor elsewhere), l the length.
export type Space = { id: string; name: string; kind: RoomKind; w: number; l: number; count: number; zone: SpaceZone; level: SpaceLevel; entry?: boolean; pass?: boolean; from?: number };

export type TypeMeta = { label: string; icon: string; sub: string; residential: boolean; rate: number; corridor: number; spine: 'center' | 'edge'; lawns: boolean; maxLevels: number; landing: string };
export const BUILDING_TYPES: Record<BuildingType, TypeMeta> = {
  house: { label: 'House', icon: 'home-outline', sub: 'Independent family home', residential: true, rate: 1, corridor: 4.5, spine: 'center', lawns: false, maxLevels: 3, landing: 'Landing' },
  villa: { label: 'Villa', icon: 'home-outline', sub: 'Home with lawn and pool', residential: true, rate: 1.15, corridor: 5, spine: 'center', lawns: true, maxLevels: 3, landing: 'Landing' },
  mansion: { label: 'Mansion', icon: 'home-outline', sub: 'Large luxury residence', residential: true, rate: 1.3, corridor: 6, spine: 'center', lawns: true, maxLevels: 4, landing: 'Upper hall' },
  apartment: { label: 'Apartment', icon: 'business-outline', sub: 'Flats on every floor', residential: true, rate: 1.05, corridor: 6, spine: 'center', lawns: false, maxLevels: 10, landing: 'Lift lobby' },
  shop: { label: 'Shops', icon: 'storefront-outline', sub: 'Shop or shopping complex', residential: false, rate: 0.95, corridor: 5, spine: 'center', lawns: false, maxLevels: 6, landing: 'Lobby' },
  theatre: { label: 'Theatre', icon: 'film-outline', sub: 'Cinema or auditorium', residential: false, rate: 1.35, corridor: 6, spine: 'edge', lawns: false, maxLevels: 3, landing: 'Upper foyer' },
  resort: { label: 'Resort', icon: 'umbrella-outline', sub: 'Guest rooms, pool and dining', residential: false, rate: 1.2, corridor: 6, spine: 'center', lawns: true, maxLevels: 4, landing: 'Lobby' },
};
// The kinds the planner offers. Resorts are no longer offered, but a resort saved earlier still opens and is drawn.
export const TYPE_ORDER: BuildingType[] = ['house', 'villa', 'mansion', 'apartment', 'shop', 'theatre'];

// window: how wide the windows are compared with the standard size.
export const ARCH_STYLES: Record<ArchStyle, { label: string; sub: string; rate: number; window: number }> = {
  modern: { label: 'Modern', sub: 'Open plan, wide glass, clean lines', rate: 1.06, window: 1.4 },
  contemporary: { label: 'Present-day', sub: 'Balanced rooms for everyday living', rate: 1, window: 1 },
  traditional: { label: 'Old / traditional', sub: 'Verandah, open courtyard, separate rooms', rate: 1.04, window: 0.75 },
};
export const STYLE_ORDER: ArchStyle[] = ['modern', 'contemporary', 'traditional'];

const half = (n: number) => Math.round(n * 2) / 2;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// Rooms the person can add from the planner.
export const ROOM_CATALOG: Omit<Space, 'id' | 'count'>[] = [
  { name: 'Bedroom', kind: 'bed', w: 11, l: 12, zone: 'side', level: 'any' },
  { name: 'Bath', kind: 'bath', w: 5.5, l: 8, zone: 'side', level: 'any' },
  { name: 'Kitchen', kind: 'kitchen', w: 9, l: 10, zone: 'back', level: 'ground' },
  { name: 'Dining', kind: 'living', w: 10, l: 11, zone: 'side', level: 'ground' },
  { name: 'Living room', kind: 'living', w: 13, l: 14, zone: 'front', level: 'ground' },
  { name: 'Family lounge', kind: 'living', w: 12, l: 13, zone: 'side', level: 'upper' },
  { name: 'Study', kind: 'room', w: 10, l: 10, zone: 'side', level: 'any' },
  { name: 'Guest room', kind: 'bed', w: 11, l: 12, zone: 'side', level: 'any' },
  { name: 'Store', kind: 'room', w: 6, l: 8, zone: 'back', level: 'ground' },
  { name: 'Balcony', kind: 'room', w: 10, l: 5, zone: 'front', level: 'upper' },
  { name: 'Gym', kind: 'room', w: 14, l: 16, zone: 'side', level: 'any' },
  { name: 'Home theatre', kind: 'hall', w: 16, l: 20, zone: 'side', level: 'any' },
  { name: 'Library', kind: 'room', w: 12, l: 14, zone: 'side', level: 'any' },
  { name: 'Office', kind: 'unit', w: 14, l: 16, zone: 'side', level: 'any' },
  { name: 'Shop', kind: 'unit', w: 12, l: 16, zone: 'side', level: 'ground' },
  { name: 'Toilet', kind: 'bath', w: 6, l: 8, zone: 'back', level: 'all' },
  { name: 'Hall', kind: 'hall', w: 20, l: 26, zone: 'side', level: 'any' },
  { name: 'Car parking', kind: 'parking', w: 10, l: 16, zone: 'front', level: 'ground' },
  { name: 'Stairs', kind: 'stairs', w: 7.5, l: 11, zone: 'side', level: 'all' },
  { name: 'Lift', kind: 'lift', w: 6, l: 6, zone: 'side', level: 'all' },
  { name: 'Swimming pool', kind: 'pool', w: 12, l: 24, zone: 'outdoor', level: 'ground' },
  { name: 'Garden', kind: 'garden', w: 16, l: 16, zone: 'outdoor', level: 'ground' },
];
export const newSpace = (s: Omit<Space, 'id' | 'count'>, count = 1): Space => ({ ...s, count, id: `${slug(s.name)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` });

// The suggested programme for a building type, sized from the buildable frontage (bw) and depth (bd) and the chosen floors, rooms and style.
export function suggestProgram(i: PlanInput, bw: number, bd: number): Space[] {
  const type: BuildingType = i.type || 'house', arch: ArchStyle = i.arch || 'contemporary', L = Math.max(1, Math.round(i.levels)), A = Math.max(1, bw * bd);
  const beds = clamp(Math.round(i.bedrooms), 1, 12), baths = clamp(Math.round(i.bathrooms), 1, 12), multi = L > 1, trad = arch === 'traditional', modern = arch === 'modern';
  const out: Space[] = [];
  const add = (name: string, kind: RoomKind, w: number, l: number, zone: SpaceZone = 'side', level: SpaceLevel = 'ground', count = 1, extra: Partial<Space> = {}) => {
    if (count > 0) out.push({ id: `${slug(name)}-${out.length}`, name, kind, w: half(w), l: half(l), count: Math.round(count), zone, level, ...extra });
  };
  const indoor = () => out.filter(s => s.zone !== 'outdoor').reduce((n, s) => n + s.w * s.l * s.count * (s.level === 'all' ? L : s.level === 'upper' ? L - 1 : 1), 0);
  switch (type) {
    case 'house': case 'villa': case 'mansion': {
      const big = type === 'mansion', villa = type === 'villa';
      const f = clamp(Math.sqrt(A / (big ? 5000 : villa ? 2400 : 1100)), 0.85, 1.4), s = (n: number) => n * f; // rooms grow with the plot
      add(big ? 'Grand foyer' : trad ? 'Foyer / verandah' : 'Foyer', 'room', big ? 12 : 6, s(big ? 14 : 10), 'front', 'ground', 1, { entry: true });
      if (i.parking) add(big ? 'Garage (2 cars)' : 'Car porch', 'parking', big ? 20 : 10, big ? 20 : 16, 'front');
      if (trad) add('Sit-out / thinnai', 'room', 8, s(10), 'front');
      add(big ? 'Grand living' : 'Living room', 'living', s(big ? 20 : 13), s(big ? 22 : 14), 'front');
      if (multi) { add('Stairs', 'stairs', big ? 10 : 7.5, big ? 14 : 11, 'side', 'all'); if (big) add('Lift', 'lift', 6, 6, 'side', 'all'); }
      if (trad) add('Courtyard', 'garden', s(10), s(10), 'side', 'ground', 1, { pass: true });
      if (modern) add('Open kitchen & dining', 'kitchen', s(big ? 16 : 12), s(big ? 20 : 15), 'back');
      else { add(big ? 'Formal dining' : 'Dining', 'living', s(big ? 14 : 10), s(big ? 16 : 11)); add('Kitchen', 'kitchen', s(big ? 14 : 9), s(big ? 14 : 10), 'back'); }
      if (big) add('Pantry', 'room', 8, 10, 'back');
      // Duplex: the family's bedrooms upstairs, a guest bedroom with its bath downstairs.
      const duplex = multi && !!i.duplex && beds > 1, bedLevel: SpaceLevel = duplex ? 'upper' : 'any';
      if (duplex) { add('Guest bedroom', 'bed', s(11), s(12), 'side', 'ground'); add('Bath', 'bath', 5.5, 8, 'side', 'ground'); }
      add('Main bedroom', 'bed', s(big ? 16 : villa ? 14 : 12), s(big ? 18 : villa ? 15 : 13), 'side', bedLevel);
      if (beds - (duplex ? 2 : 1) > 0) add('Bedroom', 'bed', s(big ? 14 : villa ? 12 : 11), s(big ? 15 : villa ? 13 : 12), 'side', bedLevel, beds - (duplex ? 2 : 1), { from: 2 });
      add('Bath', 'bath', big ? 7 : 5.5, big ? 9 : 8, 'side', bedLevel, duplex ? Math.max(1, baths - 1) : baths);
      if (big) { add('Walk-in wardrobe', 'room', 8, 10, 'side', 'any'); add('Home theatre', 'hall', 16, 20, 'side', 'any'); add('Library', 'room', 12, 14, 'side', 'any'); add('Gym', 'room', 14, 16, 'side', 'any'); add('Staff quarters', 'room', 10, 12, 'back'); }
      if (villa) add('Home office', 'room', 10, 10, 'side', 'any');
      if (villa || i.utilityRoom) add('Utility', 'room', 6, 8, 'back'); // washing area beside the kitchen
      if (multi) add('Family lounge', 'living', s(12), s(13), 'side', 'upper');
      // Balcony upstairs (on by default); on a single-storey home it becomes a sit-out at the front.
      if (multi && i.balcony !== false) add('Balcony', 'room', s(10), 5, 'front', 'upper');
      else if (!multi && i.balcony && !trad) add('Sit-out', 'room', 8, 6, 'front');
      // Stairs to the roof terrace on a single-storey home, so it can be used now and built on later.
      if (!multi && i.terraceStairs) add('Stairs to terrace', 'stairs', 7.5, 11, 'side');
      if (villa || big) add('Swimming pool', 'pool', big ? 16 : 12, big ? 36 : 24, 'outdoor');
      break;
    }
    case 'apartment': {
      const bhk = clamp(beds, 1, 4), size = [0, 550, 900, 1300, 1800][bhk], fw = bhk >= 3 ? 30 : 26;
      add('Entrance lobby', 'room', 10, 12, 'front', 'ground', 1, { entry: true });
      add('Security cabin', 'room', 7, 12, 'front');
      if (i.parking) add('Parking (2 cars)', 'parking', 20, 16, 'outdoor');
      add('Stairs', 'stairs', 8, 12, 'side', 'all'); add('Lift', 'lift', 7, 7, 'side', 'all');
      add('Flat', 'unit', fw, size / fw, 'side', 'all', clamp(Math.floor((A * 0.92 - 96 - 49 - 6 * bd) / size), 1, 12));
      add('Meter & generator room', 'room', 8, 10, 'back');
      break;
    }
    case 'shop': {
      if (bw < 24) {
        add('Shop floor', 'unit', bw, bd * 0.6, 'front', 'ground', 1, { entry: true });
        add('Store room', 'room', 8, 10, 'back'); add('Toilet', 'bath', 5, 7, 'back');
        if (multi) { add('Stairs', 'stairs', 7, 11, 'side', 'all'); add('Office', 'unit', 12, 14, 'side', 'upper'); }
        break;
      }
      add('Entrance', 'room', 8, 20, 'front', 'ground', 1, { entry: true });
      add('Shop', 'unit', 12, 20, 'front', 'ground', Math.max(1, Math.floor((bw - 8) / 12)));
      if (multi) add('Stairs', 'stairs', 8, 12, 'side', 'all');
      add('Toilet', 'bath', 6, 8, 'back', 'all', 2);
      add('Store room', 'room', 8, 10, 'back');
      add('Shop', 'unit', 12, 16, 'side', 'ground', clamp(Math.floor((A * 0.92 - bw * 20 - 96 - 96 - 80 - 5 * bd) / 192), 0, 30));
      if (multi) add('Office', 'unit', 14, 16, 'side', 'upper', clamp(Math.floor((A * 0.85 - 192 - 96) / 224), 1, 30));
      break;
    }
    case 'theatre': {
      const aw = Math.max(20, bw - 6), al = clamp(bd - 16 - 10 - 10 - (multi ? 0 : 8), 20, 220);
      add('Foyer, lobby & snacks', 'room', Math.max(16, bw * 0.6), 18, 'front', 'ground', 1, { entry: true });
      add('Ticket counter', 'room', 10, 18, 'front');
      add('Toilets (men & women)', 'bath', aw, 9);
      if (multi) add('Stairs', 'stairs', 10, 12, 'side', 'all');
      else add('Projection room', 'room', aw, 8);
      add('Auditorium', 'hall', aw, al);
      add('Screen / stage', 'hall', aw, 10, 'back');
      add('Green room & store', 'room', aw, 10, 'back');
      if (multi) { add('Projection room', 'room', aw, 8, 'side', 'upper'); add('Balcony seating', 'hall', aw, al * 0.5, 'side', 'upper'); add('Café', 'room', aw, 12, 'back', 'upper'); }
      break;
    }
    case 'resort': {
      add('Lobby lounge', 'living', 14, 18, 'front', 'ground', 1, { entry: true });
      add('Reception', 'room', 14, 18, 'front'); add('Admin office', 'room', 10, 18, 'front');
      if (i.parking) add('Drop-off porch', 'parking', 12, 18, 'front');
      if (multi) { add('Stairs', 'stairs', 9, 12, 'side', 'all'); add('Lift', 'lift', 7, 7, 'side', 'all'); }
      add('Restaurant', 'hall', 24, 28); add('Kitchen', 'kitchen', 14, 16, 'back');
      add('Spa', 'room', 14, 18, 'side', 'any'); add('Gym', 'room', 14, 16, 'side', 'any');
      if (A * L > 12000) add('Conference hall', 'hall', 20, 26, 'side', 'any');
      add('Staff room', 'room', 10, 12, 'back'); add('Laundry', 'room', 8, 10, 'back');
      add('Guest room', 'bed', 13, 20, 'side', 'any', clamp(Math.floor((A * 0.5 * L - indoor()) / 260), 4, 80));
      add('Swimming pool', 'pool', 20, 40, 'outdoor'); add('Kids play area', 'garden', 16, 20, 'outdoor');
      break;
    }
  }
  return out;
}

// Indoor area the programme asks for, summed over all floors (outdoor spaces left out).
export function programArea(spaces: Space[], levels: number) {
  return spaces.filter(s => s.zone !== 'outdoor').reduce((n, s) => n + s.w * s.l * Math.max(0, Math.round(s.count)) * (s.level === 'all' ? levels : s.level === 'upper' ? Math.max(0, levels - 1) : 1), 0);
}

export type LRoomP = { name: string; kind: RoomKind; x: number; y: number; w: number; h: number; transit?: boolean; entry?: boolean; outdoor?: boolean; outside?: boolean; attach?: string; common?: boolean };
const MIN_ALONG: Partial<Record<RoomKind, number>> = { stairs: 9, lift: 6, bath: 5.5, bed: 9, kitchen: 7, living: 8, pooja: 4, unit: 8, hall: 10, room: 5, garden: 6 };
// attach: the room this one opens from (an attached bath, a dressing area, a pantry). common: a bath opening from a hall or passage.
type Inst = { name: string; kind: RoomKind; w: number; l: number; zone: SpaceZone; entry?: boolean; pass?: boolean; order: number; base: string; attach?: string; common?: boolean };
const area = (x: Inst) => x.w * x.l;
const isMain = (x: { name: string; kind: RoomKind }) => x.kind === 'bed' && /^(Main|Master)/i.test(x.name);

// Spreads the programme over the floors: one list of room instances per floor, numbered, with an entry room on every floor.
function expand(spaces: Space[], L: number, meta: TypeMeta, home: boolean, share: Share): Inst[][] {
  const floors: Inst[][] = Array.from({ length: L }, () => []), loose: Inst[] = [];
  spaces.forEach((s, order) => {
    const n = Math.max(0, Math.round(s.count)), all = floors.map((_, k) => k);
    const at = s.zone === 'outdoor' || s.level === 'ground' ? [0] : s.level === 'all' ? all : s.level === 'upper' ? all.slice(1) : null;
    for (let k = 0; k < n; k++) {
      const x: Inst = { name: s.kind !== 'unit' && n > 1 ? `${s.name} ${(s.from ?? 1) + k}` : s.name, base: s.name, kind: s.kind, w: Math.max(3, s.w), l: Math.max(3, s.l), zone: s.zone, entry: s.entry && k === 0, pass: s.pass, order };
      if (at) for (const f of at) floors[f].push({ ...x }); else loose.push(x);
    }
  });
  // Rooms that can go on any floor fill the floor with the least room area first.
  const load = floors.map(f => f.filter(x => x.zone === 'side' || x.zone === 'back').reduce((n, x) => n + area(x), 0));
  // back: beside a garage for two cars the living room may stand further back, among the rooms of the ground floor; then fewer of the others go there.
  if (share.back) load[0] += floors[0].filter(x => x.kind === 'living' && x.zone === 'front').reduce((n, x) => n + area(x), 0);
  for (const x of loose.filter(x => x.base !== 'Bath' && x.base !== 'Walk-in wardrobe').sort((a, b) => area(b) - area(a))) { const f = load.indexOf(Math.min(...load)); floors[f].push(x); load[f] += area(x); }
  // Bathrooms go where the bedrooms are (one for the ground floor first), and a walk-in wardrobe beside the main bedroom.
  const n = (f: Inst[], kind: RoomKind) => f.filter(x => x.kind === kind).length;
  for (const x of loose.filter(x => x.base === 'Bath')) { const need = floors.map((f, k) => (n(f, 'bath') ? 0 : n(f, 'bed') ? 20 : k === 0 ? 10 : 0) + n(f, 'bed') - n(f, 'bath')); floors[need.indexOf(Math.max(...need))].push(x); }
  for (const x of loose.filter(x => x.base === 'Walk-in wardrobe')) (floors.find(f => f.some(q => isMain(q))) ?? floors[0]).push(x);
  // In a home the fuller of two upper floors comes first, so that no room above stands over an open terrace; swap: the other way round.
  if (L > 2 && home) { const size = (f: Inst[]) => f.filter(x => x.zone === 'side' || x.zone === 'back').reduce((m, x) => m + area(x), 0), up = floors.slice(1).sort((a, b) => (size(b) - size(a)) * (share.swap ? -1 : 1)); floors.splice(1, up.length, ...up); }
  for (const f of floors) f.sort((a, b) => a.order - b.order);
  // One entry room per floor: the programme's on the ground floor, a landing above it.
  const groundEntry = floors[0].find(x => x.entry) || { name: 'Entrance', base: 'Entrance', kind: 'room' as RoomKind, w: Math.max(6, meta.corridor + 1.5), l: 10, zone: 'front' as SpaceZone, entry: true, order: -1 };
  if (!floors[0].includes(groundEntry)) floors[0].unshift(groundEntry);
  floors.forEach((f, k) => { f.forEach(x => { if (x.entry && x !== groundEntry) x.entry = false; }); if (k > 0) f.unshift({ ...groundEntry, kind: 'room', name: meta.landing, base: meta.landing, order: -1 }); });
  // Shops, flats and offices are numbered per floor: Shop G01, Flat 101 …
  const totals = new Map<string, number>();
  floors.flat().forEach(x => { if (x.kind === 'unit') totals.set(x.base, (totals.get(x.base) || 0) + 1); });
  floors.forEach((f, k) => { const no = new Map<string, number>(); for (const x of f) if (x.kind === 'unit' && (totals.get(x.base) || 0) > 1) { const n = (no.get(x.base) || 0) + 1; no.set(x.base, n); x.name = `${x.base} ${k === 0 ? 'G' : k}${String(n).padStart(2, '0')}`; } });
  return floors;
}

// ---- Rooms that belong together ----
// The rooms beside the corridor stand in a stack. Each step of the stack (a cell) runs from the outer wall to the corridor and
// holds one room, or a band of small rooms side by side: the room nearest the corridor opens onto it, the others open from the
// room next to the band (a bath from its bedroom, a pantry from the kitchen). So small rooms keep small, practical shapes.
type Cell = { parts: Inst[]; core?: boolean; guest?: boolean }; // parts: from the outer wall to the corridor
type Group = { cells: Cell[]; order: number; back: boolean; core?: boolean };
type Share = { swap?: boolean; back?: boolean }; // how the rooms are shared out over the floors (expand)
type Grouping = { bands: boolean; dine: boolean; slim?: boolean }; // slim: a band with a bathroom keeps to the rooms asked for, so that the bathroom by the corridor does not reach the middle of the house
const GROUPINGS: Grouping[] = [{ bands: true, dine: true }, { bands: true, dine: false }, { bands: false, dine: false }];
const BY_COMPASS: Grouping[] = [{ bands: true, dine: true, slim: true }, { bands: true, dine: false, slim: true }, ...GROUPINGS];
const BAND = 9.5; // ft: the narrowest stack that takes two small rooms side by side
const GUEST = { depth: 16, bath: 6.5, entry: 5.5, wash: 7 }; // ft: a guest room with its bath and entry beside the corridor
const GARAGE = 19.5, THROUGH = 4; // ft: a garage for two cars with its walls, and the least opening from the entry into the corridor
const isGarage = (x: { name: string; kind: RoomKind }) => x.kind === 'parking' && /2 cars/.test(x.name);
const LIFT = { shaft: 7, hall: 5 }; // ft: a lift shaft, and the least depth of the lift hall between it and the corridor
const isCore = (x: Inst) => x.kind === 'stairs' || x.kind === 'lift';
const isGuest = (x: Inst) => x.kind === 'bed' && /^Guest room/.test(x.name);
const isBath = (x: Inst) => x.kind === 'bath' && !/^Toilets/.test(x.name);
const isStrip = (x: Inst) => /^(Balcony|Sit-out)$/.test(x.name);
const isSmall = (x: Inst) => isBath(x) || (x.kind === 'room' && area(x) <= 90 && /^(Store|Utility|Pantry|Laundry|Linen|Walk-in|Dress)/i.test(x.name));

// The small room that opens from `host` and fills a band beside a room that needs the corridor.
function filler(host: Inst, have: Inst[]): Inst {
  const has = (re: RegExp) => have.some(x => re.test(x.name));
  const name = host.kind === 'bed' ? (has(/^(Dressing|Walk-in)/) ? 'Store' : 'Dressing') : host.kind === 'kitchen' ? (has(/^Pantry/) ? 'Store' : 'Pantry') : host.kind === 'unit' ? (/shop/i.test(host.name) ? 'Shop store' : 'Office store') : 'Store';
  return { name, base: name, kind: 'room', w: 6, l: 6, zone: host.zone, order: host.order, attach: host.name };
}
// Puts the rooms of one floor's stacks into groups. S: about how wide a stack will be.
function groupRooms(list: Inst[], S: number, how: Grouping, theatre: boolean): Group[] {
  const out: Group[] = [], rest = [...list];
  const take = (f: (x: Inst) => boolean) => { const k = rest.findIndex(f); return k < 0 ? null : rest.splice(k, 1)[0]; };
  const band = (parts: Inst[], host: Inst): Cell => { while (parts.length < 3 && S / parts.length > (how.slim && parts.length > 1 && parts.some(isBath) ? 12.5 : 8.8)) parts.splice(parts.length - 1, 0, filler(host, parts)); return { parts }; };
  if (theatre) {
    // Behind the foyer, all opening from it: the stairs, the women's and men's toilets and the projection room.
    const stairs = take(x => x.kind === 'stairs'), wc = take(x => /^Toilets/.test(x.name)), proj = take(x => /^Projection/.test(x.name)), parts: Inst[] = [];
    if (proj) parts.push(proj);
    if (wc) parts.push({ ...wc, name: "Men's toilet", w: wc.w * 0.45 }, { ...wc, name: "Women's toilet", w: wc.w * 0.45 });
    if (stairs) parts.push(stairs);
    if (parts.length) out.push({ cells: [{ parts, core: true }], order: -10, back: false, core: true });
  }
  const green = take(x => /^Green room & store/.test(x.name));
  if (green && S >= 2 * BAND) out.push({ cells: [{ parts: [{ ...green, name: 'Store', base: 'Store', w: green.w * 0.35, attach: 'Green room' }, { ...green, name: 'Green room', w: green.w * 0.65 }] }], order: green.order, back: true }); else if (green) rest.push(green);
  for (;;) { const x = take(isCore); if (!x) break; out.push({ cells: [{ parts: [x], core: true }], order: x.order, back: false, core: true }); }
  const group = (x: Inst): Group => { const g: Group = { cells: [{ parts: [x], ...(how.bands && isGuest(x) ? { guest: true } : {}) }], order: x.order, back: x.zone === 'back' }; out.push(g); return g; };
  if (!how.bands || S < BAND) { rest.forEach(group); return out; }
  const small = rest.filter(isSmall), big = rest.filter(x => !isSmall(x));
  const pick = (f: (x: Inst) => boolean) => { const k = small.findIndex(f); return k < 0 ? null : small.splice(k, 1)[0]; };
  const kitchen = big.find(x => x.kind === 'kitchen'), eat = how.dine && kitchen ? big.find(x => /^(Dining|Formal dining|Restaurant)/.test(x.name)) : undefined;
  const host = new Map<Inst, Group>();
  for (const x of big) { if (x === eat) continue; const g = group(x); host.set(x, g); if (x === kitchen && eat) { g.cells.unshift({ parts: [eat] }); host.set(eat, g); } }
  // The first band stands after its room, a second one before it, so both share a wall with the room their small rooms open from.
  const beside = (h: Inst, c: Cell, second: boolean) => { const g = host.get(h)!; g.cells.splice(g.cells.findIndex(q => q.parts[0] === h) + (second ? 0 : 1), 0, c); };
  const banded = new Map<Inst, number>(), count = (h: Inst) => banded.get(h) ?? 0, add = (h: Inst, parts: Inst[]) => { beside(h, band(parts, h), count(h) > 0); banded.set(h, count(h) + 1); };
  // Bedrooms: the main bedroom gets the first attached bath; one bath always stays open to everyone on the floor.
  const beds = big.filter(x => x.kind === 'bed' && !isGuest(x)).sort((a, b) => Number(isMain(b)) - Number(isMain(a)) || a.order - b.order);
  const baths = small.filter(x => /^Bath/.test(x.name)).length, own = baths > 1 ? Math.min(beds.length, baths - 1) : 0;
  for (const bed of beds.slice(0, own)) {
    const bath = pick(x => /^Bath/.test(x.name))!, walk = isMain(bed) ? pick(x => /^Walk-in/.test(x.name)) : null;
    const spare = small.filter(x => /^Bath/.test(x.name)).length > own - 1 - beds.indexOf(bed) ? pick(x => /^Bath/.test(x.name)) : null;
    const parts: Inst[] = [{ ...bath, attach: bed.name }];
    if (walk) parts.push({ ...walk, attach: bed.name });
    if (spare) parts.push({ ...spare, common: true }); else if (!walk) parts.push(filler(bed, parts));
    add(bed, parts);
  }
  // Kitchen: the wash area on the outer wall, a store beside it.
  if (kitchen) {
    const u = pick(x => /^Utility/.test(x.name)) ?? pick(x => /^Pantry/.test(x.name)), p = pick(x => /^Store/.test(x.name));
    if (u || p) { const parts: Inst[] = [u ? { ...u, attach: kitchen.name } : filler(kitchen, [])]; parts.push(p ?? filler(kitchen, parts)); add(kitchen, parts); }
  }
  // A walk-in wardrobe opens from the main bedroom even where the floor's only bath stays open to everyone.
  const main = beds.find(isMain), robe = main && pick(x => /^Walk-in/.test(x.name));
  if (main && robe) add(main, [{ ...robe, attach: main.name }, ...[pick(x => /^Bath/.test(x.name))].map(b => b ? { ...b, common: true } : filler(main, [robe]))]);
  // Every other small room takes the corridor end of a band beside a room that can use the space behind it.
  for (const x of small) {
    const rank = (h: Inst) => count(h) * 10 + (h.kind === 'bed' ? 0 : h.kind === 'unit' ? 0 : h.kind === 'living' ? (x.kind === 'bath' ? 4 : 0) : h.kind === 'kitchen' ? (x.kind === 'bath' ? 6 : 1) : 5) + (h.zone === x.zone ? 0 : 1);
    const h = big.filter(q => count(q) < 2 && !isGuest(q) && q.kind !== 'garden' && q.kind !== 'hall' && !q.pass).sort((a, b) => rank(a) - rank(b) || b.order - a.order)[0];
    if (h) add(h, [filler(h, []), isBath(x) ? { ...x, common: true } : x]); else group(x);
  }
  return out;
}
// Across a band the rooms share the width by their own widths; none goes below its smallest usable width.
const leastWidths = (parts: Inst[], S: number) => parts.map(p => p.kind === 'stairs' ? Math.min(p.w, S / 2) : (minimumFor(p)?.min.w ?? 3.6) + 1);
function bandWidths(parts: Inst[], S: number) {
  const lo = leastWidths(parts, S), sum = parts.reduce((n, p) => n + p.w, 0);
  const w = parts.map((p, k) => Math.max(lo[k], S * p.w / sum));
  const over = w.reduce((n, v) => n + v, 0) - S, spare = w.reduce((n, v, k) => n + v - lo[k], 0);
  return over > 1e-9 && spare > 1e-9 ? w.map((v, k) => v - Math.min(1, over / spare) * (v - lo[k])).map((v, _, all) => v * S / all.reduce((n, q) => n + q, 0)) : w.map(v => v * S / w.reduce((n, q) => n + q, 0));
}
// How long a room can be against its width before it reads as a strip.
const RATIO: Partial<Record<RoomKind, number>> = { bed: 1.45, living: 1.6, kitchen: 1.6, bath: 2, pooja: 1.6, stairs: 2.2, lift: 2.2 };
// The length of a cell along the corridor: at least its rooms' areas and smallest sizes. t (0 to 1): how far towards good proportions.
function cellLength(c: Cell, S: number, t: number, across?: number[]) {
  if (c.guest) { const x = c.parts[0], lo = Math.max(GUEST.bath + GUEST.entry, minWidthOf(x), area(x) / S); return S < GUEST.depth ? Math.max(MIN_ALONG.bed!, minWidthOf(x), area(x) / S) : lo + t * Math.max(0, (S - GUEST.wash) / 1.45 - lo); }
  if (c.parts[0].kind === 'lift' && S >= LIFT.shaft + LIFT.hall) return Math.max(LIFT.shaft, Math.min(c.parts[0].w, 8));
  if (c.parts.length === 1) { const x = c.parts[0], min = minimumFor(x)?.min;
    const lo = Math.max(MIN_ALONG[x.kind] ?? 5, minWidthOf(x), min ? (min.area + 0.5) / Math.max(1, S - 0.95) + 0.95 : 0, area(x) / Math.max(1, S), x.kind === 'kitchen' || x.kind === 'living' || x.kind === 'bed' ? S / 2.2 : 0);
    // Better proportions may add up to half as much again to the size asked for, never more: the person's own sizes decide.
    // Bathrooms and other small rooms are only kept from becoming strips.
    return lo + t * Math.max(0, Math.min(S / (RATIO[x.kind] ?? 2), x.kind === 'bath' || area(x) <= 90 ? Infinity : area(x) * 1.5 / Math.max(1, S)) - lo); }
  const w = across ?? bandWidths(c.parts, S);
  return Math.max(...c.parts.map((p, k) => {
    if (p.kind === 'stairs') return Math.max(MIN_ALONG.stairs!, p.l);
    const min = minimumFor(p)?.min ?? { w: 3.4, area: 14 }, clear = Math.max(1, w[k] - 0.95);
    return Math.max(min.w + 0.95, (min.area + 0.5) / clear + 0.95, p.attach && p.base === p.name && p.l === 6 ? 0 : Math.min(10, area(p) / w[k]) * 0.95);
  }));
}
const cellWidth = (c: Cell) => c.guest ? Math.min(20, Math.max(c.parts[0].w, c.parts[0].l)) : c.parts.length > 1 ? BAND : c.parts[0].w;

// ---- Rooms by direction (Vastu) ----
// Where a place on the plan lies in the house, by the compass: engine.ts knows which way the road is. With it, homes of several floors are laid out with
// Vastu in mind from the start. These are wishes, weighed against wall lines and room sizes in the same unit (a foot of a room's length), never rules.
export type Compass = (r: Rect4, house: Rect4) => CompassZone;
type Rect4 = { x: number; y: number; w: number; h: number };
// What the whole building loses by its directions, in points of the Vastu score (engine.ts): for buildings whose floors need not stand on the walls below.
export type Rate = (floors: LRoomP[][], shell: Rect4) => number;
// Changes to the usual arrangement. main: the main bedroom stands at the road beside the entry, its bath behind it. order: the groups of each floor's two stacks.
type Tune = { main?: boolean; order?: number[][][] };
const TRIES = 60;
const TIGHT = 40; // for a room that comes out narrower than it can be used
const tight = (floors: LRoomP[][]) => floors.reduce((n, f) => n + f.filter(r => { const m = r.outside || r.outdoor ? null : minimumFor(r)?.min; return m && (Math.min(r.w, r.h) - 1.15 < m.w || (r.w - 1.15) * (r.h - 1.15) < m.area); }).length, 0);
const LONGER = 1.25; // for a foot of the house's depth, when arrangements are compared
const CENTRE = 40; // for filling the middle ninth of a floor with kitchen or bathrooms
// against: outside the good and the acceptable zones; fair: in an acceptable one, or for a room without any, outside its good ones.
function wishOf(x: Inst): { rule: SharedRoomRule; against: number; fair: number } | null {
  if (x.kind === 'kitchen') return { rule: SHARED_ROOM_RULES.kitchen, against: 30, fair: 4 };
  if (isMain(x)) return { rule: SHARED_ROOM_RULES.master_bedroom, against: 25, fair: 3 };
  if (x.kind === 'bath') return { rule: SHARED_ROOM_RULES.common_bathroom, against: 14, fair: 1 };
  const soft = (rule: SharedRoomRule, cost: number) => ({ rule, against: cost, fair: cost });
  if (x.kind === 'living' && !/dining/i.test(x.name)) return soft(SHARED_ROOM_RULES.living, 3);
  if (x.kind === 'living') return soft(SHARED_ROOM_RULES.dining, 1);
  if (x.kind === 'bed') return soft(SHARED_ROOM_RULES.bedroom, 1);
  return /^Utility/.test(x.name) ? soft(SHARED_ROOM_RULES.utility, 0.5) : null;
}
function placeCost(x: Inst, zone: CompassZone, r: Rect4, house: Rect4) {
  const wish = wishOf(x), { rule, against = 0, fair = 0 } = wish ?? {}, cost = !rule || rule.good?.includes(zone) ? 0 : rule.acceptable?.includes(zone) ? fair : against;
  if (x.kind !== 'bath' && x.kind !== 'kitchen') return cost;
  const in_ = (a: number, n: number, from: number, size: number) => Math.max(0, Math.min(a + n, from + size * 2 / 3) - Math.max(a, from + size / 3));
  return cost + CENTRE * in_(r.x, r.w, house.x, house.w) * in_(r.y, r.h, house.y, house.h) / (house.w * house.h / 9);
}
const HOMES = new Set<BuildingType>(['house', 'villa', 'mansion']); // whose upper rooms stand on the walls below
// Lays out every floor around one corridor ("spine") that runs from the entry room at the road to the back:
// a front row along the road (entry in the middle), a stack of rooms on each side of the corridor, and on the ground floor
// side lawns and a back garden with the outdoor spaces. Every floor shares the same outline so the walls stack.
// The rooms are first tried in related groups; when only a plainer arrangement fits the plot, that one is used.
export function layoutProgram(i: PlanInput, spaces: Space[], W: number, D: number, mirror: boolean, reverse: boolean, compass?: Compass, rate?: Rate) {
  let best: ReturnType<typeof arrange> | null = null;
  let whole: ReturnType<typeof arrange> | null = null;
  // Ways to share the rooms out over the floors.
  const home = HOMES.has(i.type || 'house'), shares: Share[] = [{}, ...(home && i.levels > 2 ? [{ swap: true }] : []), ...(home && compass && i.levels > 1 && spaces.some(isGarage) ? [{ back: true }] : [])];
  // Floors that stand for themselves: the rooms change places beside the corridor while that raises the score. (A theatre's hall, stage and stores keep their order.)
  const free = rate && compass && !(home && i.levels > 1) && i.type !== 'theatre' ? rate : null, fit = (q: ReturnType<typeof arrange>) => q.scale >= 0.999 && !q.dropped;
  const settle = (how: Grouping, share: Share, main: boolean) => {
    const at = (order?: number[][][]) => { const q = arrange(i, spaces, W, D, mirror, reverse, how, share, compass, { main, order }); return Object.assign(q, { cost: fit(q) ? free!(q.floors, q.shell) + TIGHT * tight(q.floors) + LONGER * q.shell.h : Infinity }); };
    const first = at(), ids = first.order[0].flat(), starts = [first];
    // One floor: every way to share its groups over the two sides is tried, and the best three are improved.
    if (i.levels === 1 && first.order[0][1].length && ids.length <= 6) for (let m = 1; m < (1 << ids.length) - 1; m++) starts.push(at([[ids.filter((_, k) => m >> k & 1), ids.filter((_, k) => !(m >> k & 1))]]));
    const climb = (now: typeof first) => {
      for (let again = fit(now), tries = 0; again && tries < TRIES;) {
        again = false;
        for (const order of changes(now.order, now.alike)) { if (++tries > TRIES) break; const q = at(order); if (q.cost < now.cost - 0.2) { now = q; again = true; break; } }
      }
      return now;
    };
    return starts.sort((a, b) => a.cost - b.cost).slice(0, 3).map(climb).reduce((a, b) => b.cost < a.cost ? b : a);
  };
  for (const how of compass ? BY_COMPASS : GROUPINGS) for (const share of shares) {
    if (!how.bands && compass && whole?.stacked) continue; // small rooms on their own are long strips, whatever their direction
    let lay = free ? settle(how, share, false) : arrange(i, spaces, W, D, mirror, reverse, how, share, compass);
    if (free && home) { const other = settle(how, share, true);  if (fit(other) && (!fit(lay) || other.cost < lay.cost)) lay = other; }
    // The first that fits, unless another also puts the rooms upstairs on the walls below.
    if (lay.scale >= 0.999 && !lay.dropped) {
      if (compass) { if (lay.stacked && (!whole?.stacked || lay.cost < whole.cost - 1e-6)) whole = lay; else whole ??= lay; } // by direction: the best of them all
      else { if (lay.stacked) return lay; whole ??= lay; }
    }
    if (!best || lay.scale > best.scale + 1e-6 || (lay.scale > best.scale - 1e-6 && best.dropped && !lay.dropped)) best = lay;
  }
  return whole ?? best!;
}
// Every order one step away: two groups of a floor change places, or one moves to the other side of the corridor.
function* changes(order: number[][][], alike: string[][]): Generator<number[][][]> {
  const with_ = (f: number, sides: number[][]) => order.map((o, k) => k === f ? sides : o);
  for (let f = 0; f < order.length; f++) {
    const all = order[f].flatMap((ids, s) => ids.map((id, p) => ({ id, s, p })));
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (alike[f][all[a].id] !== alike[f][all[b].id]) { const s = order[f].map(q => [...q]); s[all[a].s][all[a].p] = all[b].id; s[all[b].s][all[b].p] = all[a].id; yield with_(f, s); }
    if (order[f][1].length) for (const x of all) if (order[f][x.s].length > 1) { const s = order[f].map(q => q.filter(id => id !== x.id)); s[1 - x.s].splice(Math.min(x.p, s[1 - x.s].length), 0, x.id); yield with_(f, s); }
  }
}
function arrange(i: PlanInput, spaces: Space[], W: number, D: number, mirror: boolean, reverse: boolean, how: Grouping, share: Share = {}, compass?: Compass, tune: Tune = {}) {
  const type = i.type || 'house', meta = BUILDING_TYPES[type], L = Math.max(1, Math.round(i.levels)), c = meta.corridor, notes: { level: 'warn' | 'error'; message: string }[] = [];
  const floors = expand(spaces, L, meta, HOMES.has(type), share), edge0 = meta.spine === 'edge' || W - c < 18, limit = edge0 ? 1 : 2;
  // Shops and car porches on the ground floor open to the road; every other front room needs a door from the entry beside it.
  const own = (x: Inst, f: number) => f === 0 && (x.kind === 'unit' || x.kind === 'parking');
  const parts = floors.map((list, f) => {
    const entry = list.find(x => x.entry)!, front = list.filter(x => x.zone === 'front' && !x.entry), stack = list.filter(x => x.zone === 'side' || x.zone === 'back');
    // The main bedroom at the road: the other rooms there but the living room go beside the corridor, and no room takes their place.
    const lead = !!tune.main && f === 0 && !edge0 && stack.some(isMain); if (lead) for (const x of front.filter(x => x.kind !== 'living' && !isStrip(x) && !own(x, f))) { front.splice(front.indexOf(x), 1); stack.push(x); }
    const strip = front.find(isStrip) ?? null; if (strip) front.splice(front.indexOf(strip), 1);
    while (front.filter(x => !own(x, f)).length > limit) { const x = [...front].reverse().find(q => !own(q, f))!; front.splice(front.indexOf(x), 1); stack.unshift(x); }
    // A front row with room to spare takes a room from beside the corridor, so the entry or landing is not stretched over it.
    for (; !lead;) {
      const spare = W - entry.w - front.reduce((n, x) => n + x.w, 0);
      if (front.filter(x => !own(x, f)).length >= limit || spare < 9) break;
      const can = (x: Inst) => x.zone === 'side' && !x.pass && !isSmall(x) && !isCore(x) && !isMain(x) && !isGuest(x) && x.w <= spare + 1.5 && x.l <= entry.l * 1.5 + 4;
      const rank = (x: Inst) => x.kind === 'living' ? (f > 0 ? 0 : 9) : /office|study|library/i.test(x.name) ? 1 : x.kind === 'bed' ? 2 : x.kind === 'unit' && f > 0 ? 3 : 9;
      const x = stack.filter(q => can(q) && rank(q) < 9).sort((a, b) => rank(a) - rank(b) || a.order - b.order)[0];
      if (!x || (x.kind !== 'living' && stack.some(q => isSmall(q)) && stack.filter(q => !isSmall(q) && !isCore(q)).length < 2)) break; // a small room keeps a neighbour to share a band with
      stack.splice(stack.indexOf(x), 1); front.push(x);
    }
    return { entry, front, stack, strip, out: list.filter(x => x.zone === 'outdoor') };
  });
  const guessS = (W - c) / (edge0 ? 1 : 2), wide = Math.max(8, ...parts.flatMap(p => p.stack.filter(x => !isSmall(x)).map(x => isGuest(x) ? Math.max(x.w, Math.min(20, x.l)) : x.w)));
  const S0 = type === 'theatre' ? guessS : Math.min(guessS, wide * (meta.lawns ? 1.15 : 1.4));
  let edge = edge0;
  const wideGarage = L > 1 && HOMES.has(type) && parts[0].front.some(isGarage);
  const sortGroups = (gs: Group[]) => { const side = gs.filter(g => !g.core && !g.back).sort((a, b) => a.order - b.order); return [...gs.filter(g => g.core).sort((a, b) => a.order - b.order), ...(reverse ? side.reverse() : side), ...gs.filter(g => !g.core && g.back).sort((a, b) => a.order - b.order)]; };
  const groupLen = (g: Group) => g.cells.reduce((n, x) => n + cellLength(x, S0, 0.5), 0);
  const made: Group[][] = [], leads: (Group | null)[] = [];
  const groups = parts.map((p, f) => {
    const all = groupRooms(p.stack, S0, how, type === 'theatre'); made.push(all);
    // The main bedroom at the road stands in front of its own small rooms, the first of the left stack.
    let lead: Group | null = null;
    if (tune.main && f === 0 && !edge) for (const g of all) { const k = g.cells.findIndex(q => q.parts.length === 1 && isMain(q.parts[0])); if (k >= 0) { p.front.unshift(...g.cells.splice(k, 1)[0].parts); lead = g; break; } }
    leads.push(lead);
    const order = tune.order?.[f], head = all.filter(g => g.core || g === lead);
    if (order) return [[...head, ...order[0].map(k => all[k])], order[1].map(k => all[k])];
    if (edge) return [all, [] as Group[]];
    const left: Group[] = [], right: Group[] = []; let a = 0, b = 0;
    for (const g of head) { left.push(g); a += groupLen(g); }
    for (const g of all.filter(g => !head.includes(g)).sort((p1, p2) => groupLen(p2) - groupLen(p1))) if (a <= b) { left.push(g); a += groupLen(g); } else { right.push(g); b += groupLen(g); }
    return [left, right];
  });
  if (!edge && groups.every(s => s[1].length === 0)) edge = true;
  const inOrder = groups.map((s, f) => { const sort = (gs: Group[]) => { if (tune.order) return gs; const q = sortGroups(gs), l = leads[f]; return l && q.includes(l) ? [l, ...q.filter(g => g !== l)] : q; }; return edge ? [sort([...s[0], ...s[1]]), [] as Group[]] : [sort(s[0]), sort(s[1])]; });
  const stacks = inOrder.map(s => s.map(gs => gs.flatMap(g => g.cells)));
  const widest = (k: 0 | 1) => Math.max(0, ...stacks.map(s => Math.max(0, ...s[k].map(cellWidth))));
  let SL = Math.max(stacks.some(s => s[0].length) ? 8 : 0, widest(0)), SR = edge ? 0 : Math.max(8, widest(1)), lawn = 0, wscale = 1;
  if (SL + SR === 0) SL = Math.max(8, W - c);
  // Width: squeeze the rooms when the plot is narrow; on a wide plot widen them a little and leave side lawns.
  // Rooms are never narrowed silently: the layout is drawn so it can be seen, and marked as not fitting.
  if (SL + c + SR > W) {
    const k = (W - c) / (SL + SR); SL *= k; SR *= k; wscale = k;
    notes.push({ level: 'error', message: `The rooms beside the corridor need ${Math.round((SL + SR) / k + c)} ft across, but the building can be ${Math.round(W)} ft wide. They are drawn at ${Math.round(k * 100)}% of their widths to show the problem — reduce room widths or counts, add a floor, or use a wider plot.` });
  }
  else {
    let extra = W - (SL + c + SR), grow = Math.min(extra, (meta.lawns ? 0.2 : 0.6) * (SL + SR));
    if (extra - grow < 6) grow = extra;
    const tot = SL + SR; SL += grow * SL / tot; SR += grow * SR / tot; extra -= grow;
    // A garage for two cars in front of a stack needs the stack to be nearly as wide as itself: the foyer gives way the rest.
    if (wideGarage && !edge) { const need = GARAGE - (c - THROUGH), add = (S: number) => Math.min(Math.max(0, need - S), Math.max(0, extra)); let more = add(SL); SL += more; extra -= more; more = add(SR); SR += more; extra -= more; }
    lawn = extra / 2;
  }
  const x0 = lawn, Wb = W - 2 * lawn, corX = edge ? x0 : x0 + SL;
  // A narrow building cannot take every front room: the last ones move back along the corridor, into the shorter stack.
  parts.forEach((p, f) => {
    const room = Math.max(0, Wb - Math.min(Wb, Math.max(c, p.entry.w))), sum = () => p.front.reduce((n, x) => n + x.w, 0);
    const size = (cells: Cell[]) => cells.reduce((n, q) => n + q.parts.reduce((m, x) => m + area(x), 0), 0);
    while (p.front.length > 1 && (sum() > room * 1.15 || p.front.some(x => room * x.w / sum() < 7))) {
      const x = p.front.pop()!, st = stacks[f], k = edge || size(st[0]) <= size(st[1]) ? 0 : 1;
      st[k].splice(st[k].filter(q => q.core).length, 0, { parts: [x] });
    }
  });
  const stackX = [edge ? x0 + c : x0, corX + c], stackW = [SL, SR];
  // Depth: the front row is as deep as its deepest room (and a balcony in front of a room); each stack keeps its rooms' areas.
  const STRIP = 4.5, strips = parts.some(p => p.strip && p.front.length), deepest = Math.max(...parts.map(p => Math.max(p.entry.l, ...p.front.map(x => x.l), ...(p.strip && !p.front.length ? [p.strip.l] : []))));
  // The room behind a balcony keeps its smallest usable size, so the row is made deep enough for both where that is a few feet.
  const needs = (x: Inst) => minimumFor(x)?.min ?? HABITABLE_MIN;
  const deepFor = (p: (typeof parts)[number], x: Inst) => { const ew = Math.max(c, p.entry.w), w = Math.max(6, edge ? Wb - ew : Math.min(SL, SR) - (ew - c) / 2) - 1.2; return STRIP + 1 + Math.max(needs(x).w, needs(x).area / w); };
  const faces = (p: (typeof parts)[number]) => p.front.filter(x => x.kind === 'living' || x.kind === 'bed' || x.kind === 'room').map(x => ({ x, d: deepFor(p, x) })).sort((a, b) => Number(a.d > deepest + 2.5) - Number(b.d > deepest + 2.5) || Number(b.x.kind === 'living') - Number(a.x.kind === 'living') || a.d - b.d)[0];
  const deep = parts.flatMap(p => { const q = p.strip && faces(p); return q ? [q.d] : []; });
  // A front room narrowed by the entry beside it gets the depth its smallest usable area needs, where that is a few feet.
  const short = Math.max(0, ...parts.flatMap(p => p.front.filter(x => minimumFor(x)).map(x => { const q = minimumFor(x)!.min, w = (edge ? Wb - Math.max(c, p.entry.w) : Math.min(SL, SR) - (Math.max(c, p.entry.w) - c) / 2) - 0.95; return w >= q.w ? (q.area + 0.5) / w + 0.95 : 0; })));
  const fd = clamp(Math.max(deepest, short <= deepest + 3 ? short : 0, strips ? Math.min(deepest + 5, Math.max(0, ...deep)) : 0), 6, D * 0.65);
  const total = (t: number) => Math.max(0, ...stacks.flatMap(s => s.map((list, k) => list.reduce((n, x) => n + cellLength(x, stackW[k], t), 0))));
  const room = D - fd, outs = Math.max(0, ...parts[0].out.map(x => x.l));
  // A room is never shorter than it needs to be usable, even when that adds area; where the plot allows, it also keeps good proportions.
  const t = [1, 0.75, 0.5, 0.25, 0].find(q => total(q) + outs <= room + 1e-9) ?? 0;
  const Lmax = total(t);
  let Do = outs, k = 1, dropped = false;
  if (Lmax + Do > room) { Do = room - Lmax >= 8 ? room - Lmax : 0; if (!Do && parts[0].out.length) dropped = true;
    if (!Do && parts[0].out.length) notes.push({ level: 'warn', message: `There is no room left behind the building for: ${parts[0].out.map(x => x.name.toLowerCase()).join(', ')}. Make the rooms smaller or use a larger plot.` }); }
  if (Lmax > room) {
    k = room / Lmax;
    notes.push({ level: 'error', message: `Your rooms need about ${Math.round(Lmax * (SL + SR) + fd * Wb)} sq ft on the largest floor, but the plot allows about ${Math.round(room * (SL + SR) + fd * Wb)} sq ft. Rooms are drawn at ${Math.round(k * 100)}% of the sizes you asked for — reduce sizes or counts, add a floor, or use a larger plot.` });
  }
  // What stands in each stack, from the front row to the back.
  type Item = { cell: Cell | null; h: number; widths?: number[]; open?: boolean }; // no cell: open or left over ground
  const standing = (f: number, s: number, full: number): { items: Item[]; spare: { h: number; open: boolean } | null } => {
    // Stairs and lifts keep one length on every floor, so they stand over each other; the other rooms share what is left.
    const S = stackW[s], items = stacks[f][s].map(cell => ({ cell, len: cellLength(cell, S, t) * k })), sum = (core: boolean) => items.filter(it => !!it.cell.core === core).reduce((n, it) => n + it.len, 0);
    const fixed = sum(true), flex = sum(false), free = full - fixed, gap = free - flex * 1.15, has = gap >= 6 || (!flex && free > 0.05), h = has ? (flex ? gap : free) : 0, stretch = flex ? (free - h) / flex : 1;
    return { items: items.map(it => ({ cell: it.cell, h: it.len * (it.cell.core ? 1 : stretch) })), spare: has ? { h, open: f > 0 || (h >= 10 && !(meta.lawns && h < 12)) } : null };
  };
  // Homes of several floors: the rooms upstairs stand on the wall lines of the floor below (stacking.ts). Where that cannot be done each floor shares its length out by itself.
  const level = L > 1 && HOMES.has(type) && k === 1 && wscale === 1 && Lmax > 0 ? (() => {
    const used = edge ? [0] : [0, 1], full = Lmax, cores = (f: number, s: number) => stacks[f][s].filter(q => q.core), coreLen = (f: number, s: number) => cores(f, s).reduce((n, q) => n + cellLength(q, stackW[s], t), 0);
    if (parts.some((_, f) => used.some(s => Math.abs(coreLen(f, s) - coreLen(0, s)) > 1e-6))) return null;
    const block = (cell: Cell, s: number): Block<Cell> => { const S = stackW[s], band = cell.parts.length > 1 && !cell.guest; return { cell, small: band || isSmall(cell.parts[0]), lo: cellLength(cell, S, 0), want: cellLength(cell, S, band || !isSmall(cell.parts[0]) ? 0.5 : 0.25), widths: band ? bandWidths(cell.parts, S) : [S], least: band ? leastWidths(cell.parts, S) : [0], ...(band ? { loFor: (w: number[]) => cellLength(cell, S, 0, w) } : {}) }; };
    const base = used.map(s => { const g = standing(0, s, full); return [...g.items.flatMap(it => it.cell && !it.cell.core ? [{ ...block(it.cell, s), want: it.h }] : []), ...(g.spare ? [{ cell: null, open: g.spare.open, lo: g.spare.open ? Math.min(g.spare.h, meta.lawns ? 12 : 10) : 6, want: g.spare.h, widths: [stackW[s]], least: [0] }] : [])]; });
    const together = (f: number, s: number) => { const rest = new Set(stacks[f][s].filter(q => !q.core)), gs: Cell[][] = []; for (const g of groups[f].flat()) { const own = g.cells.filter(q => rest.has(q)); if (own.length) { gs.push(own); own.forEach(q => rest.delete(q)); } } return [...gs, ...[...rest].map(q => [q])]; };
    // What the direction of a cell's rooms costs, measured on the rooms as they will stand in the house.
    const judge = compass && ((cell: Cell, s: number, p: number, q: number, widths: number[], length: number) => {
      const house = { x: x0, y: 0, w: Wb, h: fd + length }, S = stackW[s], right = s === 0 && !edge, flip = (r: Rect4) => mirror ? { ...r, x: W - r.x - r.w } : r; let u = S, cost = 0;
      cell.parts.forEach((x, j) => { const w = widths.length === cell.parts.length ? widths[j] : S; u -= w; const r = { x: right ? stackX[s] + S - u - w : stackX[s] + u, y: fd + p, w, h: q - p }; cost += placeCost(x, compass(flip(r), flip(house)), r, house); });
      return cost;
    });
    const got = stackFloors<Cell>({ ...(judge ? { judge, ground: used.map(s => together(0, s)) } : {}), start: used.map(s => coreLen(0, s)), full, most: Math.max(full, Math.min(room - Do * 0.9, full * 1.1)), base, upper: parts.slice(1).map((_, n) => used.map(s => together(n + 1, s))), across: used.map(s => stackW[s]), make: (cell, s) => Math.min(...used.map(q => Math.max(0, cellWidth(cell) - stackW[q]))) < cellWidth(cell) - stackW[s] - 1.5 ? null : block(cell, s) });
    return got && { full: got.full, cost: got.cost, at: (f: number, s: number) => { const rows = got.floors[f][s]; return { items: [...cores(f, s).map((cell): Item => ({ cell, h: cellLength(cell, stackW[s], t) })), ...rows.map((x): Item => ({ cell: x.cell, h: x.h, widths: x.widths, open: x.open }))], spare: null }; } };
  })() : null;
  let garageOn = -1; // the side of the front row the garage stands on
  const Db = fd + (level ? level.full : Lmax * k), out: LRoomP[][] = [];
  parts.forEach((p, f) => {
    const rooms: LRoomP[] = [], put = (r: LRoomP) => { if (r.w > 0.05 && r.h > 0.05) rooms.push(r); };
    const door1 = (q: Inst) => !own(q, f);
    // The balcony (or sit-out) is a strip along the road in front of the lounge or a bedroom, which opens onto it.
    let strip = p.strip;
    const face = strip ? faces(p)?.x : undefined, behind = face && fd - STRIP - 1 >= needs(face).w ? face : undefined;
    const front = strip && !behind ? [...p.front, strip] : p.front;
    const row = (list: Inst[], from: number, to: number) => {
      const sum = list.reduce((n, x) => n + x.w, 0); let x = from;
      for (const it of list) {
        const w = (to - from) * it.w / sum, y = it === behind ? STRIP : 0;
        if (it === behind && strip) put({ name: strip.name, kind: strip.kind, x, y: 0, w, h: STRIP, outdoor: true, attach: it.name });
        put({ name: it.name, kind: it.kind, x, y, w, h: fd - y, transit: it.pass, ...(it === strip ? { outdoor: true } : {}) }); x += w;
      }
      if (behind && list.includes(behind)) strip = null;
    };
    // Front row: the entry sits over the corridor; front rooms share the rest of the frontage.
    const first = stacks[f][0][0], foyerCell = type === 'theatre' && first?.core && first.parts.length > 1 ? first : null;
    // A theatre's foyer reaches every room behind it that opens from it.
    const reach = foyerCell ? c + SL - bandWidths(foyerCell.parts, SL)[0] + 4.5 : 0;
    const ew = clamp(Math.max(p.entry.w, reach), Math.min(c, Wb), Wb);
    let ex = edge ? x0 : clamp(corX + c / 2 - ew / 2, x0, x0 + Wb - ew);
    const fl: Inst[] = [], fr: Inst[] = []; let a = 0, b = 0;
    for (const x of [...front].sort((q1, q2) => Number(!door1(q1)) - Number(!door1(q2)))) {
      const needs = door1(x), lOk = !needs || !fl.some(door1);
      if (!edge && lOk && (a <= b || (needs && fr.some(door1)))) { fl.push(x); a += x.w; } else { fr.push(x); b += x.w; }
    }
    // The room that needs a door from the entry sits right beside it.
    if (f === 0) garageOn = fl.some(isGarage) && fl.length === 1 ? 0 : fr.some(isGarage) && fr.length === 1 ? 1 : -1;
    fl.sort((q1, q2) => Number(door1(q1)) - Number(door1(q2))); fr.sort((q1, q2) => Number(door1(q2)) - Number(door1(q1)));
    let ex1 = ex + ew;
    // On every floor the same, so that the walls upstairs stand on the garage's.
    if (wideGarage && !edge) { if (garageOn === 0) { ex = Math.min(Math.max(ex, x0 + GARAGE), corX + c - THROUGH); ex1 = Math.max(ex1, ex + minWidthOf(p.entry)); } else if (garageOn === 1) { ex1 = Math.max(Math.min(ex1, x0 + Wb - GARAGE), corX + THROUGH); ex = Math.min(ex, ex1 - minWidthOf(p.entry)); } }
    if (!fl.length) ex = x0;
    if (!fr.length) ex1 = x0 + Wb;
    // The entry gives up width to the rooms beside it down to the corridor, never below its own minimum (a foyer stays 4 ft clear).
    if (fr.length && x0 + Wb - ex1 < 4) ex1 = Math.max(ex + Math.min(ew, Math.max(c, minWidthOf(p.entry), reach)), x0 + Wb - 4 * fr.length);
    row(fl, x0, ex); row(fr, ex1, x0 + Wb);
    put({ name: p.entry.name, kind: p.entry.kind, x: ex, y: 0, w: ex1 - ex, h: fd, transit: true, entry: true });
    // Corridor and the two stacks of rooms.
    if (Lmax > 0) put({ name: edge ? 'Passage' : 'Corridor', kind: 'open', x: corX, y: fd, w: c, h: Db - fd, transit: true });
    stacks[f].forEach((_, s) => {
      const S = stackW[s], X = stackX[s], full = Db - fd, corridorRight = s === 0 && !edge;
      if (S <= 0.05 || full <= 0.05) return;
      const { items, spare: left } = level ? level.at(f, s) : standing(f, s, full);
      if (left) items.push({ cell: null, ...left });
      const spare = (y: number, h: number, open: boolean) => {
        const name = f > 0 ? 'Open terrace' : meta.lawns ? (open ? 'Courtyard' : 'Store') : open ? 'Open court' : 'Store';
        put({ name, kind: open ? 'garden' : 'room', x: X, y, w: S, h, outdoor: open, transit: open && f === 0 && meta.lawns ? true : undefined });
      };
      let y = fd;
      for (const it of items) {
        if (!it.cell) { spare(y, it.h, !!it.open); y += it.h; continue; }
        const h = it.h, x = it.cell.parts[0];
        // u: from the corridor (0) to the outer wall (S).
        const at = (r: Omit<LRoomP, 'x' | 'y' | 'w' | 'h'>, u: number, w: number, v: number, l: number) => put({ ...r, x: corridorRight ? X + S - u - w : X + u, y: y + v, w, h: l });
        if (it.cell.guest && S >= GUEST.depth) {
          const no = /(\d+)$/.exec(x.name)?.[1] ?? '', bath = Math.max(GUEST.bath, h - 6);
          at({ name: x.name, kind: x.kind, attach: `Room entry ${no}`.trim() }, GUEST.wash, S - GUEST.wash, 0, h);
          at({ name: `Guest bath ${no}`.trim(), kind: 'bath', attach: x.name }, 0, GUEST.wash, 0, bath);
          at({ name: `Room entry ${no}`.trim(), kind: 'open', transit: true }, 0, GUEST.wash, bath, h - bath);
        } else if (x.kind === 'lift' && S >= LIFT.shaft + LIFT.hall) {
          const hall = x.name.replace(/^Lift/, 'Lift hall');
          at({ name: x.name, kind: 'lift', attach: hall }, S - LIFT.shaft, LIFT.shaft, 0, h);
          at({ name: hall, kind: 'open', transit: true }, 0, S - LIFT.shaft, 0, h);
        } else if (it.cell.parts.length > 1) {
          const w = it.widths ?? bandWidths(it.cell.parts, S); let u = S;
          it.cell.parts.forEach((q, j) => { u -= w[j]; at({ name: q.name, kind: q.kind, ...(q.attach ? { attach: q.attach } : {}), ...(q.common ? { common: true } : {}) }, u, w[j], 0, h); });
        } else at({ name: x.name, kind: x.kind, transit: x.pass, outdoor: x.kind === 'garden' || x.kind === 'pool', ...(x.common ? { common: true } : {}) }, 0, S, 0, h);
        y += h;
      }
    });
    // Ground floor only: side lawns and the back garden with the outdoor spaces.
    if (f === 0) {
      const g = meta.lawns ? 'Lawn' : 'Open space';
      if (lawn >= 2) { put({ name: meta.lawns ? 'Side lawn' : 'Open space', kind: 'garden', x: 0, y: 0, w: lawn, h: Db, outdoor: true, outside: true }); put({ name: meta.lawns ? 'Side lawn' : 'Open space', kind: 'garden', x: W - lawn, y: 0, w: lawn, h: Db, outdoor: true, outside: true }); }
      const back = D - Db;
      if (back >= 2) {
        const outs = Do ? p.out : [], sum = outs.reduce((n, x) => n + x.w, 0), scale = sum > W * 0.9 ? W * 0.9 / sum : 1;
        let x = (W - sum * scale) / 2;
        if (x >= 2) put({ name: outs.length ? g : meta.lawns ? 'Back lawn' : 'Open space', kind: 'garden', x: 0, y: Db, w: outs.length ? x : W, h: back, outdoor: true, outside: true });
        else x = outs.length ? x : 0;
        for (const it of outs) { const w = it.w * scale; put({ name: it.name, kind: it.kind, x, y: Db, w, h: back, outdoor: true, outside: true }); x += w; }
        if (outs.length && W - x >= 2) put({ name: g, kind: 'garden', x, y: Db, w: W - x, h: back, outdoor: true, outside: true });
      }
    }
    out.push(mirror ? rooms.map(r => ({ ...r, x: W - r.x - r.w })) : rooms);
  });
  // Auditoriums show how many seats their rows hold (seating.ts), inside their walls.
  const clear = (ft: number) => (ft - 1.15) * 30.48;
  for (const f of out) for (const r of f) if (/^(Auditorium|Balcony seating)$/.test(r.name)) { const n = seatPlan(clear(r.w), clear(r.h)).seats; if (n) r.name = `${r.name} · ~${n} seats`; }
  const fx = (x: number) => mirror ? W - x : x;
  const frontEdges = [...new Set([0, x0, corX, corX + c, x0 + Wb, W].map(fx).map(v => Math.round(v * 1000) / 1000))].sort((p1, p2) => p1 - p2);
  const ground = out[0].filter(r => !r.outside && r.x === Math.min(...out[0].filter(q => q.kind !== 'open' && !q.outside && q.y >= fd - 1e-6).map(q => q.x)));
  const depthEdges = [...new Set([0, fd, Db, D, ...ground.flatMap(r => [r.y, r.y + r.h])].map(v => Math.round(v * 1000) / 1000))].filter(v => v <= D).sort((p1, p2) => p1 - p2);
  return { floors: out, shell: { x: x0, y: 0, w: Wb, h: Db }, frontEdges, depthEdges, notes, scale: Math.min(k, wscale), dropped, cost: (level?.cost ?? 0) + LONGER * Db, stacked: !!level || L === 1 || !HOMES.has(type),
    order: inOrder.map((s, f) => s.map(gs => gs.filter(g => !g.core && g !== leads[f]).map(g => made[f].indexOf(g)))), alike: made.map(gs => gs.map(g => g.cells.map(q => q.parts.map(x => `${x.base} ${x.w} ${x.l}`).join('+')).join('|'))) };
}

// The smallest clear width a room of this name and kind may have (rooms.ts), plus the walls on both sides.
function minWidthOf(x: { name: string; kind: RoomKind }) {
  if (x.kind === 'open' || x.kind === 'garden' || x.kind === 'pool' || x.kind === 'parking' || x.kind === 'stairs' || x.kind === 'lift' || x.kind === 'unit' || x.kind === 'hall') return 0;
  const min = minimumFor(x)?.min.w ?? 0;
  return min ? min + 1.5 : 0; // room for a full outer wall on both sides, wherever the room ends up
}

// Scales a room by f, keeping it at least as wide as its preset minimum inside its walls and as large as its minimum area.
// Sizes in the list run wall to wall, so the minimum width gets the walls added (WALLS: an outer wall on one side and half
// an inner one on the other); the area follows the stack the room is stretched across, and the planner checks it.
const WALLS = 1;
export function shrinkSpace(s: Space, f: number): Space {
  const key = presetOf({ name: s.name, kind: s.kind }), min = key ? ROOM_PRESETS[key].min : s.kind === 'bed' || s.kind === 'room' ? HABITABLE_MIN : { w: 4, area: 16 };
  // Half-foot steps, rounded to the nearest so repeated small shrinks still take effect; the minimum is rounded up.
  const up = (n: number) => Math.ceil(n * 2 - 1e-9) / 2, nearest = (n: number) => Math.round(n * 2) / 2;
  // Never below the minimum, and never grown past the size asked for.
  const lo = (n: number) => Math.min(n, up(min.w + WALLS));
  const w = Math.max(lo(s.w), nearest(s.w * f));
  let l = Math.max(lo(s.l), nearest(s.l * f));
  if (w * l < min.area) l = up(min.area / w);
  return { ...s, w, l };
}

// Shrinks a suggested programme until it fits the plot: fewer repeated units first (guest rooms, shops, flats), then smaller rooms.
export function fitProgram(i: PlanInput, spaces: Space[], W: number, D: number): Space[] {
  let list = spaces.map(s => ({ ...s })), shrunk = 1;
  for (let step = 0; step < 40; step++) {
    const lay = layoutProgram(i, list, W, D, false, false), k = lay.dropped ? Math.min(lay.scale, 0.85) : lay.scale;
    if (k >= 0.999 && !lay.dropped) {
      // A theatre is for its audience: when the hall is left too short for rows of seats, the backstage rooms give way first.
      const hall = lay.floors.some(f => f.some(r => r.name === 'Auditorium')), spare = list.find(s => /^Green room/.test(s.name));
      if (hall && spare) { list = list.filter(s => s !== spare).map(s => s.name === 'Auditorium' ? { ...s, l: s.l + spare.l } : s); continue; }
      if (lay.floors.some(f => f.some(r => r.name === 'Balcony seating')) && list.some(s => s.name !== 'Balcony seating' && s.level === 'upper')) { list = list.filter(s => s.name !== 'Balcony seating'); continue; } // a seating balcony too short for seats is left out
      break; // every suggested room at its full size: a suggestion is never drawn smaller
    }
    const many = list.filter(s => s.count > 1 && (s.kind === 'unit' || s.name === 'Guest room' || s.name === 'Shop')).sort((a, b) => b.count - a.count)[0];
    if (many && (k < 0.97 || lay.dropped || shrunk < 0.97) && step < 36) { many.count = Math.max(1, Math.floor(many.count * Math.max(0.5, Math.min(k, 0.999)))); continue; }
    // Then the outdoor spaces (pool, parking yard, play area): shorter, then left out.
    if (lay.dropped) { const outs = list.filter(s => s.zone === 'outdoor'); if (outs.some(s => s.l > 12)) list = list.map(s => s.zone === 'outdoor' ? { ...s, l: half(Math.max(10, s.l * 0.75)) } : s); else list = list.filter(s => s.zone !== 'outdoor'); continue; }
    // Rooms shrink to 75% of the suggestion at most; past that the plot is simply too small and the planner says so.
    // At least 3% a step, so half-foot rounding cannot stall it just short of fitting.
    const f = Math.max(0.75 / shrunk, Math.min(0.97, Math.sqrt(k)));
    if (f >= 0.999) break;
    shrunk *= f;
    // A suggested room never goes below its preset minimum (rooms.ts); past that the planner says the plot is too small.
    list = list.map(s => s.kind === 'stairs' || s.kind === 'lift' || s.kind === 'parking' ? s : shrinkSpace(s, f));
  }
  return list;
}
