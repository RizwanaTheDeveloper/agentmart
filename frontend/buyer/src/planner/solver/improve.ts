// "Find a better layout": the planner's layout, or a better one the OR-Tools solver makes of it. The planner's own layout is always the fallback: it is
// kept when the home is not one for the solver, when the solver finds nothing, runs out of time or cannot be reached, and when what it found breaks a
// rule or is no better. Nothing is changed here: the answer is a PlanInput the person may choose to use.
import type { LayoutSolver } from '../../../../shared/layout-contract.ts';
import { isProgram, type Plan, type PlanInput } from '../engine.ts';
import { acceptLayout, problemsOf, ratePlan, type Rating } from './plan.ts';
import { NOT_FOR_SOLVER, askedOf, startsFor } from './request.ts';

// Why the planner's layout stays. Fixed sentences, so that they are translated.
export const KEPT_LAYOUT = {
  ...NOT_FOR_SOLVER,
  infeasible: 'These rooms cannot all be placed on this plot with every rule kept. Try fewer or smaller rooms, or smaller margins.',
  timeout: 'No better layout was found in time. You can try again.',
  busy: 'The server is working on other layouts. Please try again in a minute.',
  unavailable: 'The layout search cannot be reached right now. Please try again later.',
  error: 'The search did not finish. Please try again later.',
  unsound: 'The layout that was found did not pass every check, so it is not shown.',
  closest: 'Your layout is already as good as the best one that was found.',
} as const;
export type KeptLayout = keyof typeof KEPT_LAYOUT;
export type Improved =
  | { ok: true; input: PlanInput; plan: Plan; now: Rating | null; next: Rating } // now: null when the planner's layout breaks a rule
  | { ok: false; reason: KeptLayout; details: string[] };

const broken = (p: Plan) => p.checks.filter(c => c.status === 'fail').length;

// plan: the layout shown now, which may itself be an earlier answer of the solver. base: the planner's own.
export async function improveLayout(input: PlanInput, base: Plan, plan: Plan, solver: LayoutSolver, signal?: AbortSignal): Promise<Improved> {
  const kept = (reason: KeptLayout, details: string[] = []): Improved => ({ ok: false, reason, details });
  const asked = askedOf(input, base);
  if (!asked.ok) return kept(asked.reason);
  const { request } = asked, got = await solver.solve(request, startsFor(asked, input, base, (p, rooms) => ratePlan(request, p, rooms).score), signal);
  if (got.status === 'infeasible') return kept('infeasible', got.conflicts);
  if (got.status !== 'optimal' && got.status !== 'feasible') return kept(got.status);
  const made = acceptLayout(asked, got, input);
  if (!made) return kept('unsound');
  const next = ratePlan(request, made.plan, made.rooms);
  // Compared with what the person sees now, by the same measure. A layout that breaks a rule is never the better one.
  const mine = plan === base ? asked.rooms : roomsById(plan, request.rooms.map(r => r.id)), sound = mine && !plan.issues.some(x => x.level === 'error') && !problemsOf(request, plan, input, mine).length, now = mine && sound ? ratePlan(request, plan, mine) : null;
  // With Vastu weighed, a layout that fails more of its checks is not offered, however well it does otherwise.
  // In a home made from a list of room sizes, one that keeps fewer of those sizes is not offered either.
  const worse = now && (next.score <= now.score + 0.01 || request.vastu !== 'off' && broken(made.plan) > broken(plan) || isProgram(input) && next.sizes.met < now.sizes.met);
  if (worse) return kept('closest');
  return { ok: true, input: { ...input, solved: made.saved }, plan: made.plan, now, next };
}
function roomsById(plan: Plan, ids: string[]) {
  const all = new Map(plan.floors.flatMap(f => f.rooms).map(r => [r.id, r])), out = new Map(ids.flatMap(id => { const r = all.get(id); return r ? [[id, r] as const] : []; }));
  return out.size === ids.length ? out : null;
}
