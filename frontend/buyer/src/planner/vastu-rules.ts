// The Vastu rule book of the Home Planner: for each kind of building, which directions tradition prefers for each room, how much
// each rule counts in the score, and how strictly it is read. Everything that can be tuned is here; vastu.ts only applies it.
// Traditions differ. These are common preferences, not requirements, and say nothing about structure, safety or local rules.
import { SHARED_ROOM_RULES, SHARED_STAIR_RULE, type CompassZone as Zone, type SharedRoomRule } from '../../../shared/room-rules.ts';
import type { RoomKind } from './engine.ts';
import type { BuildingType } from './program.ts';

export type RuleId = 'entrance' | 'kitchen' | 'master' | 'bedroom' | 'guest' | 'living' | 'dining' | 'study' | 'pooja' | 'toilet' | 'stairs' | 'lift' | 'store' | 'utility' | 'balcony' | 'parking' | 'garden' | 'court' | 'pool'
  | 'staff' | 'leisure' | 'tankUnder' | 'tankOver' | 'centre' | 'wet' | 'sleep' | 'cook' | 'unitDoor' | 'lobby' | 'electrical' | 'customer' | 'cash' | 'cashFace' | 'display' | 'owner' | 'office' | 'reception' | 'water';
// good: preferred; ok: acceptable; avoid: a traditional conflict; anything else is less preferred.
export type VastuRule = { label: string; good: Zone[]; ok: Zone[]; avoid: Zone[]; weight: number; why: string };
export type ProfileId = 'home' | 'flat' | 'apartment' | 'commercial';
export type VastuProfile = { label: string; rules: Partial<Record<RuleId, VastuRule>> };
export type Level = 'preferred' | 'acceptable' | 'less' | 'conflict';
export const LEVEL_WORDS: Record<Level, string> = { preferred: 'Preferred', acceptable: 'Acceptable', less: 'Less preferred', conflict: 'Traditional conflict' };

// How strictly the directions are read: the points, out of 1, for each level.
export type Reading = 'balanced' | 'strict' | 'flexible';
export const READINGS: Record<Reading, { label: string; points: Record<Level, number> }> = {
  balanced: { label: 'Balanced', points: { preferred: 1, acceptable: 0.75, less: 0.35, conflict: 0 } },
  strict: { label: 'Strict', points: { preferred: 1, acceptable: 0.6, less: 0.15, conflict: 0 } },
  flexible: { label: 'Flexible', points: { preferred: 1, acceptable: 0.9, less: 0.6, conflict: 0.15 } },
};
// How much the person wants a rule to count, on top of its own weight.
export type Importance = 0 | 1 | 2 | 3;
export const IMPORTANCE: { label: string; times: number }[] = [{ label: 'Off', times: 0 }, { label: 'Low', times: 0.5 }, { label: 'Normal', times: 1 }, { label: 'High', times: 2 }];
// What the person chose. Nothing set: the profile of the building, read in a balanced way, every rule at its own weight.
export type VastuPrefs = { profile?: ProfileId; reading?: Reading; importance?: Partial<Record<RuleId, Importance>> };

const rule = (label: string, good: Zone[], ok: Zone[], avoid: Zone[], weight: number, why: string): VastuRule => ({ label, good, ok, avoid, weight, why });
// The zones the layout generators and the server use too, so the drawing and its review agree.
const shared = (label: string, r: Pick<SharedRoomRule, 'good' | 'acceptable'>, ok: Zone[], avoid: Zone[], weight: number, why: string) => rule(label, r.good ?? [], [...new Set([...(r.acceptable ?? []), ...ok])].filter(z => !r.good?.includes(z)), avoid, weight, why);

const ENTRANCE = rule('Main entrance', ['N', 'E', 'NE'], ['W', 'S'], ['SW'], 10, 'Morning light and the open north and east sides are kept for the main entrance.');
const KITCHEN = shared('Kitchen', SHARED_ROOM_RULES.kitchen, [], ['NE', 'C', 'SW'], 10, 'The south-east belongs to fire. The north-west is the second choice; the north-east is kept for water and prayer.');
const TOILET = shared('Bathrooms and toilets', SHARED_ROOM_RULES.common_bathroom, [], ['NE', 'C', 'SW'], 6, 'Waste water is kept to the west and north-west, away from the north-east, the centre and the south-west.');
const STAIRS = shared('Staircase', SHARED_STAIR_RULE, [], ['NE', 'C'], 5, 'Heavy parts of the building stand in the south and west; the north-east and the centre stay light.');
const LIFT = { ...STAIRS, label: 'Lift', weight: 2 };
const STORE = rule('Storage', ['S', 'W', 'SW'], ['NW', 'SE'], ['NE', 'C'], 2, 'Stored weight goes to the south and west, and keeps the north-east free.');
const PARKING = rule('Parking', ['NW', 'SE'], ['N', 'E', 'W', 'S'], ['NE', 'SW'], 2, 'Vehicles stand in the north-west or south-east corner of the plot.');
const GARDEN = rule('Garden and open space', ['N', 'E', 'NE'], ['NW', 'W', 'SE', 'S'], [], 1, 'More open ground is left on the north and east sides than on the south and west.');
const COURT = rule('Courtyard', ['C', 'N', 'E', 'NE'], ['NW', 'W'], ['SW'], 2, 'The centre of a home is traditionally open to the sky; the north and east come next.');
const UNDER = rule('Underground water tank', ['NE'], ['N', 'E'], ['SW', 'SE', 'S', 'C'], 5, 'Water in the ground is placed in the north-east.');
const OVER = rule('Overhead water tank', ['SW', 'W'], ['S', 'NW'], ['NE', 'C', 'SE'], 3, 'The weight of a tank on the roof stands over the south-west or west.');
const POOL = rule('Swimming pool', ['NE', 'N', 'E'], ['NW'], ['SW', 'SE', 'S'], 3, 'Water is placed in the north-east, north or east.');
const ELECTRICAL = rule('Electrical equipment', ['SE'], ['NW', 'S'], ['NE', 'SW'], 3, 'Electrical equipment goes with fire, in the south-east.');
const CENTRE = (weight: number) => rule('Open centre', [], [], [], weight, 'The centre (Brahmasthan) is kept free of kitchens, bathrooms, stairs and lifts.');
const WET = rule('Wet rooms above each other', [], [], [], 2, 'A bathroom upstairs stands over a bathroom or wash area, not over a kitchen or prayer room. It also keeps pipes short.');
const LOBBY = rule('Entrance lobby', ['N', 'E', 'NE'], ['NW', 'C', 'W', 'S', 'SE'], ['SW'], 2, 'The place where people arrive is kept to the north and east.');
const UNIT_DOOR = (label: string, weight: number) => rule(label, ['N', 'E', 'NE'], ['W', 'NW'], ['SW'], weight, 'Each unit is read by the direction its own door faces, not by the entrance of the building.');

const HOME: VastuProfile['rules'] = {
  entrance: ENTRANCE, kitchen: KITCHEN,
  master: shared('Main bedroom', SHARED_ROOM_RULES.master_bedroom, [], ['NE', 'SE', 'C'], 8, 'The south-west stands for stability and is kept for the heads of the family.'),
  pooja: rule('Prayer room', ['NE'], ['N', 'E'], ['S', 'SW', 'SE'], 8, 'The north-east, where the morning sun enters, is kept for prayer.'),
  living: shared('Living room', SHARED_ROOM_RULES.living, ['NW', 'C'], ['SW'], 5, 'Guests are received on the open north and east sides.'),
  bedroom: shared("Children's and other bedrooms", SHARED_ROOM_RULES.bedroom, ['N', 'E', 'SW'], [], 3, 'The west and north-west suit the bedrooms of children and other family members.'),
  guest: shared('Guest bedroom', SHARED_ROOM_RULES.guest_bedroom, ['N', 'E', 'S'], ['SW'], 3, 'The north-west, the direction of wind and movement, suits guests.'),
  dining: shared('Dining', SHARED_ROOM_RULES.dining, ['N', 'NW', 'SE', 'C'], ['SW'], 3, 'Meals are taken on the east or west side, near the kitchen.'),
  study: rule('Study', ['E', 'N'], ['NE', 'W', 'NW'], ['SW'], 2, 'Reading and study face the light of the east and north.'),
  toilet: TOILET, stairs: STAIRS, lift: LIFT, store: STORE,
  utility: shared('Utility and wash area', SHARED_ROOM_RULES.utility, ['W', 'S', 'E', 'N'], ['NE', 'C', 'SW'], 2, 'Washing goes with the wind of the north-west, or beside the kitchen in the south-east.'),
  balcony: shared('Balcony and sit-out', SHARED_ROOM_RULES.balcony, ['NW', 'W', 'SE'], ['SW'], 2, 'Open balconies face the morning light of the north and east.'),
  staff: rule('Staff room', ['SE', 'NW'], ['S', 'W'], ['NE', 'SW'], 1, 'Staff rooms go to the south-east or north-west.'),
  leisure: rule('Gym, library and home theatre', ['W', 'NW', 'S'], ['N', 'E', 'SE', 'SW'], ['NE', 'C'], 1, 'Rooms with heavy equipment stay out of the north-east and the centre.'),
  parking: PARKING, garden: GARDEN, court: COURT, pool: POOL, tankUnder: UNDER, tankOver: OVER, centre: CENTRE(4), wet: WET,
  sleep: rule('Bed direction', ['S', 'E', 'SE'], ['W', 'SW', 'NE'], ['N'], 2, 'People sleep with the head to the south or east, not to the north.'),
  cook: rule('Cooking direction', ['E', 'NE'], ['N', 'W', 'NW', 'SE'], ['S'], 2, 'The cook faces east, or north or west, not south.'),
};
const pick = (from: VastuProfile['rules'], ...ids: RuleId[]): VastuProfile['rules'] => Object.fromEntries(ids.map(id => [id, from[id]!]));
export const VASTU_PROFILES: Record<ProfileId, VastuProfile> = {
  home: { label: 'House, villa or mansion', rules: HOME },
  // The inside of one flat: its own door and rooms, without the plot, the parking and the tanks of the building.
  flat: { label: 'Inside of a flat', rules: pick(HOME, 'entrance', 'kitchen', 'master', 'pooja', 'living', 'bedroom', 'guest', 'dining', 'study', 'toilet', 'store', 'utility', 'balcony', 'centre', 'sleep', 'cook') },
  apartment: { label: 'Apartment building', rules: {
    entrance: ENTRANCE, unitDoor: UNIT_DOOR('Doors of the flats', 6), lobby: LOBBY, stairs: STAIRS, lift: { ...LIFT, weight: 4 }, electrical: ELECTRICAL, store: STORE, toilet: { ...TOILET, weight: 3 }, parking: PARKING, garden: GARDEN, court: COURT, pool: POOL,
    leisure: { ...HOME.leisure!, label: 'Common facilities' }, staff: HOME.staff!, balcony: HOME.balcony!, tankUnder: UNDER, tankOver: OVER, centre: CENTRE(2), kitchen: HOME.kitchen!, pooja: HOME.pooja!,
  } },
  commercial: { label: 'Shop or commercial building', rules: {
    entrance: { ...ENTRANCE, label: 'Shop or building entrance' }, unitDoor: UNIT_DOOR('Doors of shops and offices', 4),
    cash: rule('Owner or cash counter', ['SW', 'S'], ['W', 'SE'], ['NE'], 6, 'The owner and the cash counter stay in the south-west or south of the shop.'),
    cashFace: rule('Direction the cashier faces', ['N', 'E', 'NE'], ['W', 'NW', 'SE'], ['S'], 2, 'The person at the counter faces north or east.'),
    customer: rule('Customer area', ['N', 'E', 'NE'], ['C', 'NW', 'W', 'S', 'SE'], ['SW'], 3, 'Customers are received on the north and east sides.'),
    display: rule('Display shelves', ['S', 'W', 'SW'], ['NW', 'SE', 'C'], ['NE'], 2, 'Full shelves are heavy, so they stand along the south and west.'),
    owner: rule("Owner's cabin", ['SW'], ['S', 'W'], ['NE', 'SE'], 5, 'The owner sits in the south-west.'),
    office: rule('Offices', ['W', 'SW', 'S'], ['N', 'E', 'NW', 'SE', 'NE'], ['C'], 1, 'Office work suits the west and south; the open sides come next.'),
    reception: rule('Reception', ['N', 'E'], ['NE', 'NW', 'C'], ['SW'], 4, 'Visitors are met on the north or east side.'),
    lobby: LOBBY, electrical: ELECTRICAL, store: { ...STORE, weight: 4 }, toilet: TOILET, stairs: STAIRS, lift: LIFT, kitchen: { ...KITCHEN, label: 'Pantry, kitchen or café', weight: 4 }, pooja: { ...HOME.pooja!, weight: 4 },
    water: rule('Water feature', ['N', 'NE'], ['E'], ['SW', 'SE', 'S'], 3, 'Moving water is placed in the north or north-east.'),
    parking: PARKING, garden: GARDEN, pool: POOL, court: COURT, staff: HOME.staff!, tankUnder: UNDER, tankOver: OVER, centre: CENTRE(2),
  } },
};
export const PROFILE_OF: Record<BuildingType, ProfileId> = { house: 'home', villa: 'home', mansion: 'home', apartment: 'apartment', shop: 'commercial', theatre: 'commercial', resort: 'commercial' };

// Which rule a room falls under, from its kind and the name people give it. null: tradition says nothing we use here.
export function ruleOfRoom(r: { name: string; kind: RoomKind; outdoor?: boolean }, profile: ProfileId): RuleId | null {
  const n = r.name.toLowerCase(), business = profile === 'commercial';
  if (/under ?ground.*(tank|sump)|sump|bore ?well|\bwell\b/.test(n)) return 'tankUnder';
  if (/over ?head.*tank|water tank/.test(n)) return 'tankOver';
  if (/fountain|water feature|aquarium/.test(n)) return business ? 'water' : 'pool';
  switch (r.kind) {
    case 'kitchen': return 'kitchen';
    case 'bath': return 'toilet';
    case 'stairs': return 'stairs';
    case 'lift': return 'lift';
    case 'pooja': return 'pooja';
    case 'pool': return 'pool';
    case 'parking': return 'parking';
    case 'garden': return /court/.test(n) ? 'court' : /terrace/.test(n) ? null : 'garden';
  }
  if (/pooja|puja|prayer/.test(n)) return 'pooja';
  if (r.kind === 'bed') return /^(main|master)/.test(n) ? 'master' : /guest/.test(n) ? 'guest' : 'bedroom';
  if (/meter|generator|electric|transformer|server/.test(n)) return 'electrical';
  if (/balcony(?! seating)|sit-out|verandah/.test(n) && !/foyer/.test(n)) return 'balcony';
  if (/store|storage|godown|pantry/.test(n) && !(business && /pantry/.test(n))) return 'store';
  if (/utility|laundry|wash/.test(n)) return 'utility';
  if (/staff|servant|maid|security/.test(n)) return 'staff';
  if (business) {
    if (/owner|manager|admin/.test(n)) return 'owner';
    if (/caf|pantry|restaurant/.test(n)) return 'kitchen';
    if (/reception|ticket/.test(n)) return 'reception';
    if (/foyer|lobby|^entrance/.test(n)) return 'lobby';
    if (/^shop floor|showroom|customer|sales/.test(n)) return 'customer';
    if (/^office/.test(n)) return 'office';
    return null;
  }
  if (/gym|library|home theatre|club|play|community/.test(n)) return 'leisure';
  if (/study|office/.test(n) && r.kind !== 'living') return 'study';
  if (/living/.test(n)) return 'living'; // a living room with a dining corner is a living room first
  if (/dining/.test(n)) return 'dining';
  if (r.kind === 'living') return 'living';
  return profile === 'apartment' && /lobby|^entrance/.test(n) ? 'lobby' : null;
}
// Saved choices read safely: unknown profiles, readings and rules are dropped. undefined: nothing chosen.
export function cleanPrefs(raw: unknown): VastuPrefs | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as VastuPrefs, out: VastuPrefs = {}, known = (v: unknown, o: object) => typeof v === 'string' && Object.hasOwn(o, v);
  if (known(r.profile, VASTU_PROFILES)) out.profile = r.profile;
  if (known(r.reading, READINGS) && r.reading !== 'balanced') out.reading = r.reading;
  const ids = new Set(Object.values(VASTU_PROFILES).flatMap(p => Object.keys(p.rules))), importance = Object.entries(r.importance && typeof r.importance === 'object' ? r.importance : {}).filter(([id, v]) => ids.has(id) && (v === 0 || v === 1 || v === 3));
  if (importance.length) out.importance = Object.fromEntries(importance) as VastuPrefs['importance'];
  return Object.keys(out).length ? out : undefined;
}
