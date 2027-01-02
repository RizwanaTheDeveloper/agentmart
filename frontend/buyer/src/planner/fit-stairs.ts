// Finds the margins that give a home outside stairs to the roof: the ones entered when they already have the room, otherwise
// with one of them widened. Every try is laid out in full, so the answer is a plan whose rooms fit and whose stairs reach the
// roof. The change that takes the least land comes first.
import { planToDoc } from './convert.ts';
import { PLAN_CONFIG, buildPlan, outlineOf, validate, type PlanInput } from './engine.ts';
import { outsideStairNeeds, outsideStairs } from './outside-stairs.ts';

type Margins = Pick<PlanInput, 'front' | 'rear' | 'left' | 'right'>;
const CM = 30.48;
// The input with outside stairs, or null when no margin makes room for them without spoiling the rooms.
export function fitOutsideStairs(from: PlanInput): PlanInput | null {
  const i: PlanInput = { ...from, outsideStairs: true }; if (validate(i)) return null;
  const errors = (p: ReturnType<typeof buildPlan>) => p.issues.filter(x => x.level === 'error').length;
  const now = buildPlan(i), had = errors(now);
  if (outsideStairs(planToDoc(now, i))) return i;
  const o = outlineOf(i), W = o ? o.w : i.width, D = o ? o.d : i.depth, need = outsideStairNeeds(now.floors.map(() => 10 * CM)), walk = Math.ceil(need.passage / CM * 2) / 2;
  const tries: { m: Margins; lost: number }[] = [], own: Margins = { front: i.front, rear: i.rear, left: i.left, right: i.right };
  const built = (m: Margins) => (W - m.left - m.right) * (D - m.front - m.rear);
  for (const kind of ['straight', 'dogleg'] as const) for (const at of ['rear', 'left', 'right'] as const) {
    const m = { ...own, [at]: Math.max(own[at], Math.round(need[kind].width / CM * 100) / 100) };
    // Stairs at the back are walked to along a side of the house.
    if (at === 'rear' && Math.max(m.left, m.right) < walk) m[own.left > own.right ? 'left' : 'right'] = walk;
    if (Math.min(W - m.left - m.right, D - m.front - m.rear) < PLAN_CONFIG.minBuild || need[kind].length / CM > (at === 'rear' ? W : D)) continue;
    if (built(m) < built(own) - 1e-6) tries.push({ m, lost: built(own) - built(m) });
  }
  tries.sort((a, b) => a.lost - b.lost);
  for (const { m } of tries) {
    const next = { ...i, ...m, variant: undefined }, plan = buildPlan(next);
    if (errors(plan) <= had && outsideStairs(planToDoc(plan, next))) return next;
  }
  return null;
}
