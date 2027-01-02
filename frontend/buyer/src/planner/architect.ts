// AI planning advice for the Home Planner: turns the person's plot into the request the server takes, and carries one paid request through
// to an answer without ever paying twice. No UI, and the network calls are passed in, so all of it can be tested.
// The server side is backend/src/routes/buyer.ts ("AI planning advice") and backend/src/lib/architectural-schema.ts.
import { ApiError } from '../api-error.ts';
import type { SharedRoomType } from '../../../shared/room-rules.ts';
import { isTurned, type Plan, type PlanInput, type Room } from './engine.ts';
import { presetOf } from './rooms.ts';

export type VastuChoice = 'off' | 'preferred' | 'strict';
export type Side = 'N' | 'E' | 'S' | 'W';
export type RoomType = SharedRoomType;
export type ArchitectInput = {
  plot: { width: number; depth: number }; roadSide: PlanInput['facing'];
  setbacks: { front: number; rear: number; left: number; right: number }; floors: number;
  rooms: { type: RoomType; count: number; floor: number }[];
  parking: { cars: number; twoWheelers: number }; ventilation: { level: 'standard' | 'high'; cross: boolean }; vastu: VastuChoice; notes?: string;
};
export type ArchitectChoices = { vastu: VastuChoice; cars: number; twoWheelers: number; airflow: boolean; notes: string };
// The parts of the server's plan that are shown.
export type ArchitectPlan = {
  floors: { floor: number; name: string }[];
  rooms: { id: string; type: RoomType; name: string; floor: number; zone: string; target: { width: number; length: number; area: number }; windowSides: Side[]; reason: string }[];
  stairs: { zone: string; minimum: { width: number; area: number }; reason: string } | null;
  parking: { advice: string }; ventilation: { advice: string[] }; vastu: { conflicts: string[] }; warnings: string[]; assumptions: string[];
};
export type ArchitectDone = { recommendation: ArchitectPlan; vastuUnresolved: string[]; balance: number | null };

export const NOTES_MAX = 500, MAX_CARS = 4, MAX_TWO_WHEELERS = 6;
// The server keeps the limits; these are only the ones the planner can go past.
const MAX_FLOORS = 4, MAX_ROOMS = 30;
export const ROOM_LABELS: Record<RoomType, string> = {
  living: 'Living room', dining: 'Dining room', kitchen: 'Kitchen', master_bedroom: 'Main bedroom', bedroom: 'Bedroom', guest_bedroom: 'Guest bedroom',
  attached_bathroom: 'Attached bathroom', common_bathroom: 'Common bathroom', study: 'Study', utility: 'Utility', store: 'Store', balcony: 'Balcony', foyer: 'Entrance foyer',
};
export const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];
const TYPE_OF: Partial<Record<string, RoomType>> = {
  living: 'living', dining: 'dining', kitchen: 'kitchen', utility: 'utility', master: 'master_bedroom', children: 'bedroom', guest: 'guest_bedroom',
  attachedBath: 'attached_bathroom', commonBath: 'common_bathroom', balcony: 'balcony',
};
export const defaultChoices = (i: PlanInput): ArchitectChoices => ({ vastu: i.vastu === false || isTurned(i) ? 'off' : 'preferred', cars: i.parking ? 1 : 0, twoWheelers: 0, airflow: false, notes: '' });

// What the AI calls each room of a floor. Rooms without a type (the AI has no rules for a gym or a pool) are named in `skipped`; stairs, parking,
// passages and open ground are neither. Attached bathrooms come last.
export function typedRooms(plan: Plan, floor: number): { typed: { room: Room; type: RoomType }[]; skipped: string[] } {
  const typed: { room: Room; type: RoomType }[] = [], baths: Room[] = [], skipped: string[] = [], { rooms } = plan.floors[floor];
  for (const r of rooms) {
    if (['stairs', 'parking', 'open', 'garden'].includes(r.kind)) continue;
    const beside = r.attach ? rooms.find(o => o.name === r.attach || o.id === r.attach) : undefined, key = presetOf(r, beside);
    if (key === 'attachedBath') { baths.push(r); continue; }
    // Upstairs the "foyer" is only the landing.
    if (key === 'foyer') { if (floor === 0) typed.push({ room: r, type: 'foyer' }); continue; }
    const type = (key && TYPE_OF[key]) || (/study|office|library/i.test(r.name) ? 'study' : /store|pantry/i.test(r.name) ? 'store' : undefined);
    if (type) typed.push({ room: r, type }); else skipped.push(r.name);
  }
  // The server takes at most one attached bathroom for each bedroom of a floor.
  const beds = typed.filter(x => /bedroom/.test(x.type)).length;
  baths.forEach((room, k) => typed.push({ room, type: k < beds ? 'attached_bathroom' : 'common_bathroom' }));
  return { typed, skipped };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export type ArchitectRequest = { ok: true; input: ArchitectInput; skipped: string[] } | { ok: false; reason: string };
// The rooms are those of the generated layout, each on its own floor. Rooms the AI has no rules for (a gym, a pool) are named in `skipped`.
export function architectRequestOf(i: PlanInput, plan: Plan, choices: ArchitectChoices): ArchitectRequest {
  if (!['house', 'villa', 'mansion'].includes(i.type || 'house')) return { ok: false, reason: 'AI planning advice works for houses, villas and mansions only.' };
  if (i.shape) return { ok: false, reason: 'AI planning advice works for rectangular plots only.' };
  if (plan.floors.length > MAX_FLOORS) return { ok: false, reason: 'AI planning advice works for homes of up to 4 floors.' };
  const rooms: ArchitectInput['rooms'] = [], skipped = new Set<string>();
  plan.floors.forEach((_, floor) => {
    const found = typedRooms(plan, floor);
    for (const { type } of found.typed) { const same = rooms.find(r => r.type === type && r.floor === floor); if (same) same.count++; else rooms.push({ type, count: 1, floor }); }
    found.skipped.forEach(name => skipped.add(name));
  });
  if (!rooms.length || rooms.reduce((n, r) => n + r.count, 0) > MAX_ROOMS) return { ok: false, reason: 'AI planning advice works for homes with up to 30 rooms.' };
  const notes = choices.notes.trim().slice(0, NOTES_MAX);
  return {
    ok: true, skipped: [...skipped],
    input: {
      plot: { width: round2(i.width), depth: round2(i.depth) }, roadSide: i.facing,
      setbacks: { front: round2(i.front), rear: round2(i.rear), left: round2(i.left), right: round2(i.right) },
      floors: plan.floors.length, rooms,
      parking: { cars: choices.cars, twoWheelers: choices.twoWheelers },
      ventilation: { level: choices.airflow ? 'high' : 'standard', cross: choices.airflow }, vastu: isTurned(i) ? 'off' : choices.vastu, ...(notes ? { notes } : {}),
    },
  };
}

// The app makes the ID, and keeps it until the request is over. Sending the same ID again is never charged twice.
export const newRequestId = () => `plan-${Date.now().toString(36)}-${Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')).join('')}`;

// Shown while waiting. They follow the clock, not the server's real progress.
export const waitingText = (seconds: number) => seconds < 6 ? 'Checking your plot and rooms…' : seconds < 18 ? 'Choosing a place for each room…' : seconds < 32 ? 'Checking sizes, windows and Vastu…' : 'Almost done. This can take up to a minute.';

export type ArchitectResult =
  | ({ kind: 'done' } & ArchitectDone)
  | { kind: 'confirm'; message: string }
  | { kind: 'problems'; problems: string[] }
  | { kind: 'poor'; message: string }
  | { kind: 'consent'; message: string } // the notice was not agreed to, or the permission was withdrawn: nothing was charged
  | { kind: 'failed'; message: string } // over: the next try needs a new ID
  | { kind: 'unknown' } // the answer has not been seen yet: ask again with the same ID
  | { kind: 'error'; message: string }; // refused before any payment
export type ArchitectCalls = {
  post: (body: { requestId: string; input: ArchitectInput; payWith?: true }) => Promise<unknown>;
  get: (requestId: string) => Promise<unknown>;
  wait: (ms: number) => Promise<void>;
  stopped?: () => boolean; // the screen was closed
};
const POLL_MS = 3000, POLLS = 75, LOST_POLLS = 8; // 75 × 3 s is past the 3 minutes after which the server refunds a request that was cut off
type Reply = Partial<ArchitectDone> & { status?: string };

function finished(reply: unknown): ArchitectResult | undefined {
  const r = reply as Reply | null;
  return r?.status === 'done' && Array.isArray(r.recommendation?.rooms) ? { kind: 'done', recommendation: r.recommendation, vastuUnresolved: r.vastuUnresolved ?? [], balance: typeof r.balance === 'number' ? r.balance : null } : undefined;
}
const failure = (e: unknown): ArchitectResult | undefined => e instanceof ApiError && e.data?.status === 'failed' ? { kind: 'failed', message: e.message } : undefined;

// Asks for the answer of a request that was already sent, until it is known.
export async function followArchitect(requestId: string, calls: ArchitectCalls): Promise<ArchitectResult> {
  let missing = 0, lost = 0;
  for (let k = 0; k < POLLS && !calls.stopped?.(); k++) {
    await calls.wait(POLL_MS);
    try {
      const done = finished(await calls.get(requestId));
      if (done) return done;
      missing = lost = 0;
    } catch (e) {
      const failed = failure(e);
      if (failed) return failed;
      if (e instanceof ApiError && e.status === 401) return { kind: 'error', message: e.message };
      // Not known to the server twice in a row, so it never got there (once could be a request that is only just arriving).
      if (e instanceof ApiError && e.status === 404 && e.data) { if (++missing >= 2) return { kind: 'error', message: 'Your plan was not started. No coins were taken.' }; continue; }
      if (++lost >= LOST_POLLS) break;
    }
  }
  return { kind: 'unknown' };
}

// Sends a request. Without `pay` the server only checks it and names the price.
export async function askArchitect(requestId: string, input: ArchitectInput, pay: boolean, calls: ArchitectCalls): Promise<ArchitectResult> {
  try {
    return finished(await calls.post({ requestId, input, ...(pay ? { payWith: true as const } : {}) })) ?? await followArchitect(requestId, calls);
  } catch (e) {
    const failed = failure(e);
    if (failed) return failed;
    if (e instanceof ApiError && e.data) {
      if (e.status === 428) return { kind: 'confirm', message: e.message };
      if (e.status === 422) return { kind: 'problems', problems: Array.isArray(e.data.problems) && e.data.problems.length ? e.data.problems.map(String) : [e.message] };
      if (e.status === 403 && e.data.consent === true) return { kind: 'consent', message: e.message };
      if (e.status === 402) return { kind: 'poor', message: e.message };
      if (e.status < 500 || !pay) return { kind: 'error', message: e.message };
    }
    // The connection or the server broke off, and coins may have been taken: find out instead of guessing.
    if (pay) return followArchitect(requestId, calls);
    return { kind: 'error', message: e instanceof Error ? e.message : 'Please try again.' };
  }
}
