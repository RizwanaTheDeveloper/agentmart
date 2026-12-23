// Room-programme layouts for the Home Planner: houses with the person's own room sizes, villas, mansions, apartments,
// shops, theatres and resorts. A "programme" is the list of spaces with how many of each and their width × length.
// The layout keeps each room's area, sizes the building from those areas, and leaves the rest of the plot as garden.
// Pure functions, no UI. Lengths in feet. Local frame: x runs across the frontage, y runs from the road to the back.
import type { PlanInput, RoomKind } from './engine';
import { HABITABLE_MIN, ROOM_PRESETS, minimumFor, presetOf } from './rooms.ts';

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
  villa: { label: 'Villa', icon: 'leaf-outline', sub: 'Home with lawn and pool', residential: true, rate: 1.15, corridor: 5, spine: 'center', lawns: true, maxLevels: 3, landing: 'Landing' },
  mansion: { label: 'Mansion', icon: 'diamond-outline', sub: 'Large luxury residence', residential: true, rate: 1.3, corridor: 6, spine: 'center', lawns: true, maxLevels: 4, landing: 'Upper hall' },
  apartment: { label: 'Apartment', icon: 'business-outline', sub: 'Flats on every floor', residential: true, rate: 1.05, corridor: 6, spine: 'center', lawns: false, maxLevels: 10, landing: 'Lift lobby' },
  shop: { label: 'Shops', icon: 'storefront-outline', sub: 'Shop or shopping complex', residential: false, rate: 0.95, corridor: 5, spine: 'center', lawns: false, maxLevels: 6, landing: 'Lobby' },
  theatre: { label: 'Theatre', icon: 'film-outline', sub: 'Cinema or auditorium', residential: false, rate: 1.35, corridor: 6, spine: 'edge', lawns: false, maxLevels: 3, landing: 'Upper foyer' },
  resort: { label: 'Resort', icon: 'umbrella-outline', sub: 'Guest rooms, pool and dining', residential: false, rate: 1.2, corridor: 6, spine: 'center', lawns: true, maxLevels: 4, landing: 'Lobby' },
};
export const TYPE_ORDER: BuildingType[] = ['house', 'villa', 'mansion', 'apartment', 'shop', 'theatre', 'resort'];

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
  { name: 'Pooja', kind: 'pooja', w: 5, l: 5, zone: 'side', level: 'ground' },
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
      if (i.pooja) add('Pooja', 'pooja', 5, 5);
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

export type LRoomP = { name: string; kind: RoomKind; x: number; y: number; w: number; h: number; transit?: boolean; entry?: boolean; outdoor?: boolean; outside?: boolean };
const MIN_ALONG: Partial<Record<RoomKind, number>> = { stairs: 9, lift: 6, bath: 5.5, bed: 9, kitchen: 7, living: 8, pooja: 4, unit: 8, hall: 10, room: 5, garden: 6 };
type Inst = { name: string; kind: RoomKind; w: number; l: number; zone: SpaceZone; entry?: boolean; pass?: boolean; order: number; base: string };
const area = (x: Inst) => x.w * x.l;

// Spreads the programme over the floors: one list of room instances per floor, numbered, with an entry room on every floor.
function expand(spaces: Space[], L: number, meta: TypeMeta): Inst[][] {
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
  for (const x of [...loose].sort((a, b) => area(b) - area(a))) { const f = load.indexOf(Math.min(...load)); floors[f].push(x); load[f] += area(x); }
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

// Lays out every floor around one corridor ("spine") that runs from the entry room at the road to the back:
// a front row along the road (entry in the middle), a stack of rooms on each side of the corridor, and on the ground floor
// side lawns and a back garden with the outdoor spaces. Every floor shares the same outline so the walls stack.
export function layoutProgram(i: PlanInput, spaces: Space[], W: number, D: number, mirror: boolean, reverse: boolean) {
  const meta = BUILDING_TYPES[i.type || 'house'], L = Math.max(1, Math.round(i.levels)), c = meta.corridor, notes: { level: 'warn' | 'error'; message: string }[] = [];
  const floors = expand(spaces, L, meta), edge0 = meta.spine === 'edge' || W - c < 18;
  const parts = floors.map(list => {
    const entry = list.find(x => x.entry)!, front = list.filter(x => x.zone === 'front' && !x.entry), stack = list.filter(x => x.zone === 'side' || x.zone === 'back');
    // Only the room right beside the entry can have a door from it, so each side keeps one such room; shops and car porches open to the road.
    const own = (x: Inst) => x.kind === 'unit' || x.kind === 'parking', limit = edge0 ? 1 : 2;
    while (front.filter(x => !own(x)).length > limit) { const x = [...front].reverse().find(q => !own(q))!; front.splice(front.indexOf(x), 1); stack.unshift(x); }
    return { entry, front, stack, out: list.filter(x => x.zone === 'outdoor') };
  });
  const isCore = (x: Inst) => x.kind === 'stairs' || x.kind === 'lift';
  const order = (xs: Inst[]) => { const side = xs.filter(x => !isCore(x) && x.zone === 'side').sort((a, b) => a.order - b.order); return [...xs.filter(isCore), ...(reverse ? side.reverse() : side), ...xs.filter(x => !isCore(x) && x.zone === 'back').sort((a, b) => a.order - b.order)]; };
  let edge = edge0;
  const stacks = parts.map(p => {
    if (edge) return [order(p.stack), [] as Inst[]];
    const left: Inst[] = [], right: Inst[] = []; let a = 0, b = 0;
    for (const x of p.stack.filter(isCore)) { left.push(x); a += area(x); }
    for (const x of p.stack.filter(x => !isCore(x)).sort((p1, p2) => area(p2) - area(p1))) if (a <= b) { left.push(x); a += area(x); } else { right.push(x); b += area(x); }
    return [order(left), order(right)];
  });
  if (!edge && stacks.every(s => s[1].length === 0)) edge = true;
  if (edge) stacks.forEach(s => { s[0] = order([...s[0], ...s[1]]); s[1] = []; });
  const widest = (k: 0 | 1) => Math.max(0, ...stacks.map(s => Math.max(0, ...s[k].map(x => x.w))));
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
    const tot = SL + SR; SL += grow * SL / tot; SR += grow * SR / tot; extra -= grow; lawn = extra / 2;
  }
  const x0 = lawn, Wb = W - 2 * lawn, corX = edge ? x0 : x0 + SL;
  // A narrow building cannot take every front room: the last ones move back along the corridor, into the shorter stack.
  parts.forEach((p, f) => {
    const room = Math.max(0, Wb - Math.min(Wb, Math.max(c, p.entry.w))), sum = () => p.front.reduce((n, x) => n + x.w, 0);
    while (p.front.length > 1 && (sum() > room * 1.15 || p.front.some(x => room * x.w / sum() < 7))) {
      const x = p.front.pop()!, st = stacks[f], k = edge || st[0].reduce((n, q) => n + area(q), 0) <= st[1].reduce((n, q) => n + area(q), 0) ? 0 : 1;
      st[k].splice(st[k].filter(isCore).length, 0, x);
    }
  });
  const stackX = [edge ? x0 + c : x0, corX + c], stackW = [SL, SR];
  // Depth: the front row is as deep as its deepest room; each stack keeps its rooms' areas.
  const fd = clamp(Math.max(...parts.map(p => Math.max(p.entry.l, ...p.front.map(x => x.l)))), 6, D * 0.65);
  // A room is never shorter than it needs to be usable (a bath keeps 4 ft clear, a stair a full flight), even when that adds area.
  // Nor narrower than its preset minimum width (rooms.ts): a room stretched across a wide stack still keeps a usable depth.
  const along = (x: Inst, S: number) => Math.max(MIN_ALONG[x.kind] ?? 5, minWidthOf(x), area(x) / Math.max(1, S));
  const lens = stacks.map(s => s.map((list, k) => list.reduce((n, x) => n + along(x, stackW[k]), 0)));
  const Lmax = Math.max(0, ...lens.flat());
  let Do = Math.max(0, ...parts[0].out.map(x => x.l)), k = 1, dropped = false;
  const room = D - fd;
  if (Lmax + Do > room) { Do = room - Lmax >= 8 ? room - Lmax : 0; if (!Do && parts[0].out.length) dropped = true;
    if (!Do && parts[0].out.length) notes.push({ level: 'warn', message: `There is no room left behind the building for: ${parts[0].out.map(x => x.name.toLowerCase()).join(', ')}. Make the rooms smaller or use a larger plot.` }); }
  if (Lmax > room) {
    k = room / Lmax;
    notes.push({ level: 'error', message: `Your rooms need about ${Math.round(Lmax * (SL + SR) + fd * Wb)} sq ft on the largest floor, but the plot allows about ${Math.round(room * (SL + SR) + fd * Wb)} sq ft. Rooms are drawn at ${Math.round(k * 100)}% of the sizes you asked for — reduce sizes or counts, add a floor, or use a larger plot.` });
  }
  const Db = fd + Lmax * k, out: LRoomP[][] = [];
  parts.forEach((p, f) => {
    const rooms: LRoomP[] = [], put = (r: LRoomP) => { if (r.w > 0.05 && r.h > 0.05) rooms.push(r); };
    const row = (list: Inst[], from: number, to: number) => { const sum = list.reduce((n, x) => n + x.w, 0); let x = from; for (const it of list) { const w = (to - from) * it.w / sum; put({ name: it.name, kind: it.kind, x, y: 0, w, h: fd, transit: it.pass }); x += w; } };
    // Front row: the entry sits over the corridor; front rooms share the rest of the frontage.
    const ew = clamp(p.entry.w, Math.min(c, Wb), Wb);
    let ex = edge ? x0 : clamp(corX + c / 2 - ew / 2, x0, x0 + Wb - ew);
    const fl: Inst[] = [], fr: Inst[] = []; let a = 0, b = 0;
    for (const x of [...p.front].sort((q1, q2) => Number(q1.kind === 'unit' || q1.kind === 'parking') - Number(q2.kind === 'unit' || q2.kind === 'parking'))) {
      const needs = !(x.kind === 'unit' || x.kind === 'parking'), lOk = !needs || !fl.some(q => !(q.kind === 'unit' || q.kind === 'parking'));
      if (!edge && lOk && (a <= b || (needs && fr.some(q => !(q.kind === 'unit' || q.kind === 'parking'))))) { fl.push(x); a += x.w; } else { fr.push(x); b += x.w; }
    }
    // The room that needs a door from the entry sits right beside it.
    const door1 = (q: Inst) => !(q.kind === 'unit' || q.kind === 'parking');
    fl.sort((q1, q2) => Number(door1(q1)) - Number(door1(q2))); fr.sort((q1, q2) => Number(door1(q2)) - Number(door1(q1)));
    let ex1 = ex + ew;
    if (!fl.length) ex = x0;
    if (!fr.length) ex1 = x0 + Wb;
    // The entry gives up width to the rooms beside it down to the corridor, never below its own minimum (a foyer stays 4 ft clear).
    if (fr.length && x0 + Wb - ex1 < 4) ex1 = Math.max(ex + Math.min(ew, Math.max(c, minWidthOf(p.entry))), x0 + Wb - 4 * fr.length);
    row(fl, x0, ex); row(fr, ex1, x0 + Wb);
    put({ name: p.entry.name, kind: p.entry.kind, x: ex, y: 0, w: ex1 - ex, h: fd, transit: true, entry: true });
    // Corridor and the two stacks of rooms.
    if (Lmax > 0) put({ name: edge ? 'Passage' : 'Corridor', kind: 'open', x: corX, y: fd, w: c, h: Db - fd, transit: true });
    stacks[f].forEach((list, s) => {
      const S = stackW[s], X = stackX[s], full = Db - fd;
      if (S <= 0.05 || full <= 0.05) return;
      const items = list.map(x => ({ x, len: along(x, S) * k })), used = items.reduce((n, it) => n + it.len, 0), gap = full - used;
      if (gap >= 6 || !items.length) items.push({ x: f === 0 ? { name: gap >= 12 && meta.lawns ? 'Courtyard' : 'Store', base: '', kind: (gap >= 12 && meta.lawns ? 'garden' : 'room') as RoomKind, w: S, l: gap, zone: 'side', order: 999, pass: gap >= 12 && meta.lawns } : { name: 'Open terrace', base: '', kind: 'garden', w: S, l: gap, zone: 'side', order: 999 }, len: gap });
      const stretch = full / items.reduce((n, it) => n + it.len, 0);
      let y = fd;
      for (const it of items) { const h = it.len * stretch; put({ name: it.x.name, kind: it.x.kind, x: X, y, w: S, h, transit: it.x.pass, outdoor: it.x.kind === 'garden' || it.x.kind === 'pool' }); y += h; }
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
  // Auditoriums show an indicative seat count (about 8 sq ft a seat with aisles).
  for (const f of out) for (const r of f) if (/^(Auditorium|Balcony seating)$/.test(r.name)) r.name = `${r.name} · ~${Math.floor(r.w * r.h / 8)} seats`;
  const fx = (x: number) => mirror ? W - x : x;
  const frontEdges = [...new Set([0, x0, corX, corX + c, x0 + Wb, W].map(fx).map(v => Math.round(v * 1000) / 1000))].sort((p1, p2) => p1 - p2);
  const ground = out[0].filter(r => !r.outside && r.x === Math.min(...out[0].filter(q => q.kind !== 'open' && !q.outside && q.y >= fd - 1e-6).map(q => q.x)));
  const depthEdges = [...new Set([0, fd, Db, D, ...ground.flatMap(r => [r.y, r.y + r.h])].map(v => Math.round(v * 1000) / 1000))].filter(v => v <= D).sort((p1, p2) => p1 - p2);
  return { floors: out, shell: { x: x0, y: 0, w: Wb, h: Db }, frontEdges, depthEdges, notes, scale: Math.min(k, wscale), dropped };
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
  for (let step = 0; step < 12; step++) {
    const lay = layoutProgram(i, list, W, D, false, false), k = lay.dropped ? Math.min(lay.scale, 0.85) : lay.scale;
    if (k >= 0.999 && !lay.dropped) break; // every suggested room at its full size: a suggestion is never drawn smaller
    // Outdoor spaces (pool, parking yard, play area) give way first: shorter, then left out.
    if (lay.dropped) { const outs = list.filter(s => s.zone === 'outdoor'); if (outs.some(s => s.l > 12)) list = list.map(s => s.zone === 'outdoor' ? { ...s, l: half(Math.max(10, s.l * 0.75)) } : s); else list = list.filter(s => s.zone !== 'outdoor'); continue; }
    const many = list.filter(s => s.count > 1 && (s.kind === 'unit' || s.name === 'Guest room' || s.name === 'Shop')).sort((a, b) => b.count - a.count)[0];
    if (many && k < 0.9 && step < 8) { many.count = Math.max(1, Math.floor(many.count * Math.max(0.5, k))); continue; }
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
