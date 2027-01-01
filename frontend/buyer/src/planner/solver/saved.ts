// A layout of the solver as it is kept with a project (PlanInput.solved): rectangles, not a drawing. plan.ts draws it again each time it is opened.
import type { LayoutRect, SolveRequest, SolvedLayout } from '../../../../shared/layout-contract.ts';
import type { RoomKind } from '../engine.ts';

export type RoomLook = { name: string; kind: RoomKind }; // what the planner calls a room, for its label and furniture
export type SavedLayout = {
  version: 1; key: string; // the plot and rooms it was made for (request.ts solvedKey)
  request: SolveRequest; looks: Record<string, RoomLook>; outside: (LayoutRect & RoomLook)[]; ground: string | null; // ground: the name of the open ground round the house
  layout: SolvedLayout; place: number; // place: where in a shared wall the doors stand, 0 to 1
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isRect = (v: unknown) => isObj(v) && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(v[k])) && (v.w as number) > 0 && (v.h as number) > 0;
// Only the shape is looked at: whether the layout keeps every rule is checked when it is drawn.
export function isSolvedLayout(v: unknown): v is SolvedLayout {
  return isObj(v) && isRect(v.footprint) && Number.isFinite(v.entry) && Array.isArray(v.floors) && v.floors.length > 0 && v.floors.every(f => isObj(f) && Number.isInteger(f.floor)
    && Array.isArray(f.rooms) && f.rooms.every(r => isRect(r) && typeof r.id === 'string') && Array.isArray(f.extras) && f.extras.every(r => isRect(r) && typeof r.id === 'string' && typeof r.role === 'string')
    && Array.isArray(f.doors) && f.doors.every(d => isObj(d) && typeof d.to === 'string' && (d.from === null || typeof d.from === 'string')));
}
export function isSavedLayout(v: unknown): v is SavedLayout {
  return isObj(v) && v.version === 1 && typeof v.key === 'string' && isObj(v.request) && v.request.version === 1 && Array.isArray(v.request.rooms) && Array.isArray(v.request.links) && isRect(v.request.buildable)
    && isObj(v.looks) && Object.values(v.looks).every(l => isObj(l) && typeof l.name === 'string' && typeof l.kind === 'string') && Array.isArray(v.outside) && v.outside.every(r => isRect(r) && typeof (r as { name?: unknown }).name === 'string')
    && (v.ground === null || typeof v.ground === 'string') && isSolvedLayout(v.layout) && Number.isFinite(v.place);
}
