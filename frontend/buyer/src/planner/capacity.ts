// Can the requested rooms fit the buildable area at all? A quick check made before any layout, so the planner can say
// "these rooms cannot fit" and why, instead of drawing rooms smaller than they may be.
// The check is a strict lower bound: every room needs at least its minimum clear area plus half an inner wall all round,
// and the building's outer ring needs the full outer wall. If even that is more than the buildable area, no arrangement
// can fit; when it passes, the layout itself still has to place the rooms (and reports any room it cannot fit).
// Pure functions, no UI. Lengths in feet.
import type { PlanConfig, PlanInput } from './engine.ts';
import { ROOM_PRESETS, houseMinimum, type PresetKey } from './rooms.ts';

export type Need = { name: string; key: PresetKey; area: number; footprint: number };
export type FloorNeed = { level: number; rooms: Need[]; need: number; available: number };
export type Capacity = { ok: boolean; floors: FloorNeed[]; problems: string[] };

// The rooms the automatic house layout must have on each floor (optional extras it may add, like a foyer, study or
// lounge, are left out so the check never refuses a plot that could work).
export function requiredRooms(i: Pick<PlanInput, 'bedrooms' | 'bathrooms' | 'levels' | 'pooja' | 'parking'>): { name: string; key: PresetKey }[][] {
  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(4, Math.max(1, Math.round(i.bathrooms))), levels = Math.max(1, Math.round(i.levels));
  const floors: { name: string; key: PresetKey }[][] = [];
  for (let level = 0; level < levels; level++) {
    const list: { name: string; key: PresetKey }[] = [];
    if (level === 0) list.push({ name: 'Living room', key: 'living' }, { name: 'Kitchen', key: 'kitchen' });
    for (let b = 0; b < beds; b++) list.push(b === 0 ? { name: 'Main bedroom', key: 'master' } : { name: `Bedroom ${b + 1}`, key: 'children' });
    for (let b = 0; b < baths; b++) list.push({ name: `Bath ${b + 1}`, key: b < beds ? 'attachedBath' : 'commonBath' });
    if (level === 0 && i.pooja) list.push({ name: 'Pooja', key: 'pooja' });
    if (levels > 1) list.push({ name: 'Stairs', key: 'stairs' });
    if (level === 0 && i.parking) list.push({ name: 'Car porch', key: 'parking' });
    floors.push(list);
  }
  return floors;
}

// W × D: the buildable rectangle in feet. te / ti: outer and inner wall thickness.
export function checkCapacity(rooms: { name: string; key: PresetKey }[][], W: number, D: number, cfg: Pick<PlanConfig, 'extWall' | 'intWall'>): Capacity {
  const te = cfg.extWall, ti = cfg.intWall, available = W * D, problems: string[] = [];
  const floors = rooms.map((list, level): FloorNeed => {
    const needs = list.map(({ name, key }): Need => {
      const min = houseMinimum(key), side = Math.max(min.w, Math.sqrt(min.area));
      // A room of width w ≥ min width and area ≥ min area takes at least (side + ti)² with half an inner wall each side.
      // The car porch has no walls: a whole car bay.
      const footprint = key === 'parking' ? min.area : (side + ti) ** 2;
      return { name, key, area: min.area, footprint };
    });
    // The outer ring: walled rooms along the edge lose a full outer wall there instead of half an inner one. A car porch on
    // the edge has no wall, so its share of the edge (at most its perimeter) is not counted.
    const porch = list.some(x => x.key === 'parking') ? 2 * (ROOM_PRESETS.parking.min.w + ROOM_PRESETS.parking.min.area / ROOM_PRESETS.parking.min.w) : 0;
    const ring = (te - ti / 2) * Math.max(0, 2 * (W + D) - porch);
    const need = needs.reduce((n, x) => n + x.footprint, 0) + ring;
    const where = level === 0 ? 'the ground floor' : `floor ${level}`;
    if (need > available + 1e-6) {
      problems.push(`These rooms need at least ${Math.ceil(need)} sq ft on ${where} (their smallest usable sizes plus walls), but the buildable area is ${Math.floor(available)} sq ft (${Math.round(W * 10) / 10} × ${Math.round(D * 10) / 10} ft inside the setbacks). Smallest sizes: ${needs.map(x => `${x.name.toLowerCase()} ${Math.ceil(x.area - 1e-9)} sq ft`).join(', ')}.`); // needs rounded up, what there is rounded down
    }
    // Every room must also fit across the building's narrow side, and a car bay along its long side.
    for (const x of needs) {
      const p = ROOM_PRESETS[x.key], across = p.min.w + (x.key === 'parking' ? 0 : ti), along = x.key === 'parking' ? p.min.area / p.min.w : across;
      if (across > Math.min(W, D) + 1e-6 || along > Math.max(W, D) + 1e-6) problems.push(`${x.name} needs at least ${Math.round(p.min.w * 10) / 10} ft clear width${x.key === 'parking' ? ` and ${Math.round(along)} ft length` : ''}, which does not fit the ${Math.round(Math.min(W, D) * 10) / 10} ft wide buildable area on ${where}.`);
    }
    return { level, rooms: needs, need, available };
  });
  return { ok: problems.length === 0, floors, problems };
}
