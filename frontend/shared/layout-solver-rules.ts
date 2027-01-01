// What the OR-Tools solver (backend/solver) is told besides the request, and how much it takes on. The app uses the limits to know beforehand
// which homes it can send, and the server holds every request to them.
import { ENTRANCE_RULE, SHARED_ROOM_RULES, SHARED_STAIR_RULE, type CompassZone, type SharedRoomRule } from './room-rules';

export const SOLVER_LIMITS = { floors: 3, cars: 2, rooms: 40, starts: 4, blocked: 6, plotFeet: 200 } as const;

type Zones = { good: CompassZone[]; acceptable: CompassZone[] };
const ALONG: Record<'N' | 'E' | 'S' | 'W', CompassZone[]> = { N: ['NW', 'N', 'NE'], S: ['SW', 'S', 'SE'], E: ['NE', 'E', 'SE'], W: ['NW', 'W', 'SW'] };
// The Vastu zones of each room, and the thirds of the road wall (0 to 2, from its north or west end) that are good or bad for the main door.
export function solverVastu(road: 'N' | 'E' | 'S' | 'W'): Record<string, Zones | { good: number[]; bad: number[] }> {
  const zones = (r: { good?: CompassZone[]; acceptable?: CompassZone[] }): Zones => ({ good: r.good ?? [], acceptable: r.acceptable ?? [] }), thirds = (k: 'good' | 'bad') => ENTRANCE_RULE[road][k].map(z => ALONG[road].indexOf(z));
  return { ...Object.fromEntries(Object.entries(SHARED_ROOM_RULES as Record<string, SharedRoomRule>).map(([type, r]) => [type, zones(r)])), stairs: zones(SHARED_STAIR_RULE), entrance: { good: thirds('good'), bad: thirds('bad') } };
}
