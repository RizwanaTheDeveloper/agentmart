// What the OR-Tools solver is used for, by building type. This is the one place to change when it learns to plan more: everything it is not used
// for is laid out by the planner's own generator (engine.ts), exactly as before.
import { SHARED_ROOM_RULES, type CompassZone, type SharedRoomRule, type SharedRoomType } from '../../../../shared/room-rules.ts';
import type { LayoutSide } from '../../../../shared/layout-contract.ts';
import type { BuildingType } from '../program.ts';
import { ROOM_PRESETS, type PresetKey } from '../rooms.ts';

// solver: false means the planner alone; why says what the solver would have to learn first.
export type TypeRule = { solver: true } | { solver: false; why: string };
export const SOLVER_TYPES: Record<BuildingType, TypeRule> = {
  house: { solver: true },
  villa: { solver: true },
  mansion: { solver: true },
  apartment: { solver: false, why: 'flats as units round a lift lobby, repeated on every floor' },
  shop: { solver: false, why: 'shop fronts that each open onto the road' },
  theatre: { solver: false, why: 'an auditorium with its screen, seating, aisles and exits' },
  resort: { solver: false, why: 'guest rooms along corridors, a lift and large halls' },
};

// Rooms the shared rules have no type for. The solver plans each as the type it is most like (`as`), held to its own smallest size.
export const STAND_INS: { match: RegExp; as: SharedRoomType; width: number; area: number; window: boolean }[] = [
  { match: /^Gym/, as: 'study', width: 9, area: 110, window: true },
  { match: /^Staff/, as: 'study', width: SHARED_ROOM_RULES.study.width, area: SHARED_ROOM_RULES.study.area, window: true },
  { match: /^Home theatre/, as: 'store', width: 11, area: 150, window: false },
  { match: /^Walk-in wardrobe/, as: 'store', width: 5, area: 40, window: false },
];
// Small rooms the generator adds where there is space to spare. Nobody asked for them, so the solver may leave them out.
export const isSpareRoom = (name: string) => /^(Dress|Dressing)( \d+)?$/.test(name);

// The sizes to aim for where the person gave none: the planner's own typical sizes.
const PRESET: Record<SharedRoomType, PresetKey | null> = {
  living: 'living', dining: 'dining', kitchen: 'kitchen', master_bedroom: 'master', bedroom: 'children', guest_bedroom: 'guest', attached_bathroom: 'attachedBath', common_bathroom: 'commonBath',
  study: null, utility: 'utility', store: null, balcony: 'balcony', foyer: 'foyer',
};
export const typicalSize = (type: SharedRoomType): { w: number; l: number } => { const key = PRESET[type]; return key ? ROOM_PRESETS[key].ideal : type === 'study' ? { w: 10, l: 10 } : { w: 5, l: 7 }; };

// Rooms that are better next to each other. A wish, not a rule.
export const NEIGHBOURS: [SharedRoomType, SharedRoomType][] = [['kitchen', 'dining'], ['living', 'dining'], ['kitchen', 'utility']];

// Where rooms go when the person does not want Vastu weighed: the living side to the road, the bedrooms and the kitchen away from it.
const ZONE_AT: CompassZone[] = ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'];
const FRONT: Record<LayoutSide, CompassZone[]> = { N: ['N', 'NE', 'NW'], E: ['E', 'NE', 'SE'], S: ['S', 'SE', 'SW'], W: ['W', 'NW', 'SW'] };
const opposite = (z: CompassZone) => ZONE_AT[8 - ZONE_AT.indexOf(z)];
const TO_THE_ROAD: SharedRoomType[] = ['living', 'foyer', 'balcony', 'guest_bedroom'];
// The zones to wish for, best first.
export function wishedZones(type: SharedRoomType, road: LayoutSide, vastu: boolean): CompassZone[] {
  const rule: SharedRoomRule = SHARED_ROOM_RULES[type];
  if (vastu && rule.good?.length) return rule.good;
  return TO_THE_ROAD.includes(type) ? FRONT[road] : FRONT[road].map(opposite);
}
