// Indian residential room presets for the Home Planner: the smallest usable clear size of each kind of room, the size
// most homes use, and the largest that still reads as that room. All sizes are clear (inside the walls), in feet.
// Minimums follow the National Building Code of India 2016, Part 3 (Development Control Rules), where it gives one:
// habitable rooms 9.5 m² for one room and 7.5 m² for the others, at least 2.4 m wide; kitchen 5.0 m², 1.8 m wide;
// bathroom with WC 2.8 m², 1.2 m wide; corridors 1.0 m; residential stair flights 0.9 m. Other rooms use common practice.
// These are planning references only: local building bye-laws differ, and the planner does not certify compliance.
// Pure data and functions, no UI.
import { OTHER_HABITABLE_AREA, PASSAGE_MIN_WIDTH, SHARED_ROOM_RULES, SHARED_STAIR_RULE, type SharedRoomRule, type SharedRoomType } from '../../../shared/room-rules.ts';
import type { RoomKind } from './engine.ts';

export type PresetKey =
  | 'living' | 'dining' | 'kitchen' | 'utility' | 'pooja' | 'master' | 'children' | 'guest'
  | 'attachedBath' | 'commonBath' | 'stairs' | 'balcony' | 'passage' | 'parking' | 'foyer';
export type Size = { w: number; l: number };
export type RoomPreset = {
  key: PresetKey; label: string; kind: RoomKind;
  min: { w: number; area: number }; // the smallest clear width and area the planner accepts
  ideal: Size; max: Size; // a typical size, and the largest before the room is oversized
  zone: 'public' | 'service' | 'private' | 'circulation' | 'outdoor';
  wet: boolean; // needs water and drainage: kept together for plumbing
  window: 'full' | 'vent' | 'none'; // a window on an outer wall, a ventilator, or neither
  vastu: string[]; // preferred zones when Vastu is on, best first
  source: 'NBC 2016' | 'practice';
};

// The minimums and Vastu zones are shared with the server's check of the AI's advice (shared/room-rules.ts).
const min = (type: SharedRoomType) => ({ w: SHARED_ROOM_RULES[type].width, area: SHARED_ROOM_RULES[type].area });
const vastu = (type: SharedRoomType): string[] => { const r: SharedRoomRule = SHARED_ROOM_RULES[type]; return [...r.good ?? [], ...r.acceptable ?? []]; };

export const ROOM_PRESETS: Record<PresetKey, RoomPreset> = {
  living: { key: 'living', label: 'Living room', kind: 'living', min: min('living'), ideal: { w: 12, l: 15 }, max: { w: 18, l: 24 }, zone: 'public', wet: false, window: 'full', vastu: vastu('living'), source: 'NBC 2016' },
  dining: { key: 'dining', label: 'Dining room', kind: 'living', min: min('dining'), ideal: { w: 10, l: 11 }, max: { w: 14, l: 16 }, zone: 'public', wet: false, window: 'full', vastu: vastu('dining'), source: 'practice' },
  kitchen: { key: 'kitchen', label: 'Kitchen', kind: 'kitchen', min: min('kitchen'), ideal: { w: 8, l: 10 }, max: { w: 12, l: 15 }, zone: 'service', wet: true, window: 'full', vastu: vastu('kitchen'), source: 'NBC 2016' },
  utility: { key: 'utility', label: 'Utility / wash area', kind: 'room', min: min('utility'), ideal: { w: 5, l: 6 }, max: { w: 7, l: 10 }, zone: 'service', wet: true, window: 'vent', vastu: vastu('utility'), source: 'practice' },
  pooja: { key: 'pooja', label: 'Pooja room', kind: 'pooja', min: { w: 3, area: 9 }, ideal: { w: 4, l: 5 }, max: { w: 7, l: 8 }, zone: 'public', wet: false, window: 'vent', vastu: ['NE', 'N', 'E'], source: 'practice' },
  master: { key: 'master', label: 'Master bedroom', kind: 'bed', min: min('master_bedroom'), ideal: { w: 12, l: 14 }, max: { w: 16, l: 20 }, zone: 'private', wet: false, window: 'full', vastu: vastu('master_bedroom'), source: 'NBC 2016' },
  children: { key: 'children', label: "Children's bedroom", kind: 'bed', min: min('bedroom'), ideal: { w: 10, l: 12 }, max: { w: 14, l: 16 }, zone: 'private', wet: false, window: 'full', vastu: vastu('bedroom'), source: 'NBC 2016' },
  guest: { key: 'guest', label: 'Guest bedroom', kind: 'bed', min: min('guest_bedroom'), ideal: { w: 10, l: 11 }, max: { w: 14, l: 16 }, zone: 'private', wet: false, window: 'full', vastu: vastu('guest_bedroom'), source: 'NBC 2016' },
  attachedBath: { key: 'attachedBath', label: 'Attached bathroom', kind: 'bath', min: min('attached_bathroom'), ideal: { w: 5, l: 8 }, max: { w: 8, l: 10 }, zone: 'private', wet: true, window: 'vent', vastu: ['W', 'NW', 'S'], source: 'NBC 2016' },
  commonBath: { key: 'commonBath', label: 'Common bathroom', kind: 'bath', min: min('common_bathroom'), ideal: { w: 5, l: 7.5 }, max: { w: 8, l: 10 }, zone: 'service', wet: true, window: 'vent', vastu: ['W', 'NW'], source: 'NBC 2016' },
  stairs: { key: 'stairs', label: 'Staircase', kind: 'stairs', min: { w: SHARED_STAIR_RULE.width, area: SHARED_STAIR_RULE.area }, ideal: { w: 8, l: 11 }, max: { w: 10, l: 15 }, zone: 'circulation', wet: false, window: 'vent', vastu: ['S', 'W', 'SW'], source: 'NBC 2016' },
  balcony: { key: 'balcony', label: 'Balcony', kind: 'room', min: min('balcony'), ideal: { w: 4.5, l: 10 }, max: { w: 7, l: 18 }, zone: 'outdoor', wet: false, window: 'none', vastu: vastu('balcony'), source: 'practice' },
  passage: { key: 'passage', label: 'Passage', kind: 'open', min: { w: PASSAGE_MIN_WIDTH, area: 0 }, ideal: { w: 3.5, l: 0 }, max: { w: 5, l: 0 }, zone: 'circulation', wet: false, window: 'none', vastu: [], source: 'NBC 2016' },
  parking: { key: 'parking', label: 'Parking', kind: 'parking', min: { w: 9, area: 135 }, ideal: { w: 10, l: 16 }, max: { w: 12, l: 18 }, zone: 'outdoor', wet: false, window: 'none', vastu: ['NW', 'SE'], source: 'practice' },
  foyer: { key: 'foyer', label: 'Entrance foyer', kind: 'room', min: min('foyer'), ideal: { w: 7, l: 8 }, max: { w: 12, l: 12 }, zone: 'circulation', wet: false, window: 'none', vastu: vastu('foyer'), source: 'practice' },
};
export const PRESET_ORDER: PresetKey[] = ['living', 'dining', 'kitchen', 'utility', 'pooja', 'master', 'children', 'guest', 'attachedBath', 'commonBath', 'stairs', 'balcony', 'passage', 'parking', 'foyer'];

// Which preset a placed room answers to, from its kind and name. attachedTo: the room a bathroom's door opens from, if any.
// Rooms with no preset (study, store, gym, shops) return null and are checked with the general habitable minimum.
export function presetOf(r: { name: string; kind: RoomKind }, attachedTo?: { kind: RoomKind } | null): PresetKey | null {
  const n = r.name;
  if (r.kind === 'parking') return 'parking';
  if (r.kind === 'stairs') return 'stairs';
  if (r.kind === 'pooja') return 'pooja';
  if (r.kind === 'kitchen') return 'kitchen';
  if (r.kind === 'bath') return attachedTo?.kind === 'bed' ? 'attachedBath' : 'commonBath';
  if (r.kind === 'bed') return /^(Main|Master)/i.test(n) ? 'master' : /guest/i.test(n) ? 'guest' : 'children';
  if (/^Balcony|sit-?out/i.test(n)) return 'balcony';
  if (/^(Utility|Wash|Laundry)/i.test(n)) return 'utility';
  if (/^(Foyer|Entrance|Grand foyer|Landing|Upper hall|Upper foyer|Lift lobby|Lift hall)/i.test(n)) return 'foyer'; // rooms people arrive in and pass through
  if (r.kind === 'open' || /^(Passage|Corridor)/i.test(n)) return 'passage';
  if (r.kind === 'living') return /dining/i.test(n) && !/living/i.test(n) ? 'dining' : 'living';
  return null;
}

// The general rule for any other habitable room (study, office): NBC 7.5 m², 2.4 m wide.
export const HABITABLE_MIN = { w: SHARED_ROOM_RULES.bedroom.width, area: OTHER_HABITABLE_AREA };
// NBC 2016: in a home with more than one habitable room, one is held to 9.5 m² and the others to 7.5 m². In the automatic
// house that one room is always the main bedroom, so there the living room is held to 7.5 m².
export const houseMinimum = (key: PresetKey) => (key === 'living' ? { ...ROOM_PRESETS.living.min, area: HABITABLE_MIN.area } : ROOM_PRESETS[key].min);
// Small service rooms people do not live in: no habitable-room minimum (a store, meter room, guard cabin, walk-in wardrobe).
const NON_HABITABLE = /^(Store|Linen|Meter|Pantry|Laundry|Security|Generator|Pump|Walk-in wardrobe|Dress|Shoe|Electrical|Garbage|Projection)/i;
// The minimum a room is held to: its preset, the habitable rule for a bedroom-like or general room, or none.
export function minimumFor(r: { name: string; kind: RoomKind }, attachedTo?: { kind: RoomKind } | null): { key: PresetKey | null; min: { w: number; area: number } } | null {
  const key = presetOf(r, attachedTo);
  if (key) return { key, min: ROOM_PRESETS[key].min };
  if (NON_HABITABLE.test(r.name)) return null;
  return r.kind === 'bed' || r.kind === 'room' ? { key: null, min: HABITABLE_MIN } : null;
}

// Whether a clear w × h meets a preset's minimum, and if not, the reason in words.
// min: the minimum to hold it to, when not the preset's own (houseMinimum).
export function belowMinimum(key: PresetKey | null, clearW: number, clearH: number, name: string, min0?: { w: number; area: number }): string | null {
  const p = key ? ROOM_PRESETS[key] : null, min = min0 ?? (p ? p.min : HABITABLE_MIN);
  // What the room has is rounded down and what it needs rounded up, so the message never reads "7.9 ft; needs 7.9 ft".
  const short = Math.min(clearW, clearH), area = clearW * clearH, down = (n: number) => Math.floor(n * 10 + 1e-6) / 10, up = (n: number) => Math.ceil(n * 10 - 1e-6) / 10;
  const what = p ? `${/^[aeiou]/i.test(p.label) ? 'an' : 'a'} ${p.label.toLowerCase()}` : 'a habitable room';
  if (short < min.w - 1e-6) return `${name} is only ${down(short)} ft wide inside the walls; ${what} needs at least ${up(min.w)} ft.`;
  if (min.area && area < min.area - 1e-6) return `${name} is only ${Math.floor(area)} sq ft inside the walls; ${what} needs at least ${Math.ceil(min.area)} sq ft.`;
  return null;
}
