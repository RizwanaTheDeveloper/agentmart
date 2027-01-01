// The room rules shared by the Home Planner (buyer/src/planner/rooms.ts, engine.ts), the server's check of the AI's advice
// (backend/src/lib/architectural-schema.ts) and the layout contract (layout-contract.ts), so they cannot drift apart.
// Smallest clear sizes (inside the walls, feet) and Vastu zones. The minimums follow the National Building Code of India 2016, Part 3,
// where it gives one: 9.5 m² for one habitable room and 7.5 m² for the others, 2.4 m wide; kitchen 5.0 m², 1.8 m; bathroom with WC 2.8 m²,
// 1.2 m; corridors 1.0 m; stair flights 0.9 m. The rest is common practice. Planning references only: local building rules differ.
// No imports: the server's tests join this file with others and run them as one.
export type CompassZone = 'NW' | 'N' | 'NE' | 'W' | 'C' | 'E' | 'SW' | 'S' | 'SE';
export type SharedRoomRule = {
  label: string; width: number; area: number;
  light: boolean; // people live or cook in it, so it needs a window
  good?: CompassZone[]; acceptable?: CompassZone[]; // Vastu zones, best first; a room with none has no Vastu rule here
};
export const SHARED_ROOM_RULES = {
  living: { label: 'Living room', width: 7.87, area: 102.3, light: true, good: ['NE', 'N', 'E'] },
  dining: { label: 'Dining room', width: 7, area: 56, light: true, good: ['W', 'E', 'S'] },
  kitchen: { label: 'Kitchen', width: 5.91, area: 53.8, light: true, good: ['SE'], acceptable: ['NW'] },
  master_bedroom: { label: 'Main bedroom', width: 7.87, area: 102.3, light: true, good: ['SW'], acceptable: ['S', 'W'] },
  bedroom: { label: 'Bedroom', width: 7.87, area: 80.7, light: true, good: ['W', 'NW', 'S'] },
  guest_bedroom: { label: 'Guest bedroom', width: 7.87, area: 80.7, light: true, good: ['NW', 'W'] },
  attached_bathroom: { label: 'Attached bathroom', width: 3.94, area: 30.1, light: false, good: ['W', 'NW'], acceptable: ['N', 'S', 'E'] },
  common_bathroom: { label: 'Common bathroom', width: 3.94, area: 30.1, light: false, good: ['W', 'NW'], acceptable: ['N', 'S', 'E'] },
  study: { label: 'Study', width: 7.87, area: 80.7, light: true },
  utility: { label: 'Utility', width: 3.5, area: 16, light: false, good: ['NW', 'SE'] },
  store: { label: 'Store', width: 3.5, area: 16, light: false },
  balcony: { label: 'Balcony', width: 3.5, area: 21, light: false, good: ['N', 'E', 'NE'] },
  foyer: { label: 'Entrance foyer', width: 4, area: 24, light: false, good: ['NE', 'N', 'E'] },
} satisfies Record<string, SharedRoomRule>;
export type SharedRoomType = keyof typeof SHARED_ROOM_RULES;
export const SHARED_STAIR_RULE = { width: 6.4, area: 64, good: ['S', 'W', 'SW'] as CompassZone[], acceptable: ['E', 'N', 'NW', 'SE'] as CompassZone[] };
// A home lift: the smallest clear shaft. Planning reference only: the maker of the lift says what it needs.
export const SHARED_LIFT_RULE = { width: 5, area: 25 };
// Where the main door may stand along the road wall, by the side the road is on.
export const ENTRANCE_RULE: Record<'N' | 'E' | 'S' | 'W', { good: CompassZone[]; bad: CompassZone[] }> = { N: { good: ['N', 'NE'], bad: ['NW'] }, E: { good: ['E', 'NE'], bad: ['SE'] }, S: { good: ['S', 'SE'], bad: ['SW'] }, W: { good: ['W', 'NW'], bad: ['SW'] } };
export const PASSAGE_MIN_WIDTH = 3.28;
// One room of a home is held to 9.5 m² and the others to 7.5 m². With a main bedroom, that one is the larger, so the living room is not.
export const OTHER_HABITABLE_AREA = 80.7;
export const sharedRoomMinimum = (type: SharedRoomType, hasMaster: boolean) => ({ width: SHARED_ROOM_RULES[type].width, area: type === 'living' && hasMaster ? OTHER_HABITABLE_AREA : SHARED_ROOM_RULES[type].area });
