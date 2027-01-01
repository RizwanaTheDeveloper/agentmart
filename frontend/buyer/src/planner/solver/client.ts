// The solver as the app reaches it: on the server (backend/src/lib/layout-solver.ts), through the buyer API. The call is passed in, so this can be
// tested without a network. Whatever goes wrong becomes one of the answers of the contract, never an exception: the planner's layout is always there.
import type { LayoutSolver, SolveResult } from '../../../../shared/layout-contract.ts';
import { EXTRA_ROLES } from '../../../../shared/layout-contract.ts';
import { ApiError } from '../../api-error.ts';
import { isSolvedLayout } from './saved.ts';

export type SolverOffer = { enabled: boolean; seconds: number }; // GET layout
type Post = (body: unknown, signal?: AbortSignal) => Promise<unknown>;

// The answer arrives as plain data: only what the contract knows is let through.
export function readAnswer(raw: unknown): SolveResult {
  const r = raw as { status?: unknown; conflicts?: unknown; ms?: unknown; relaxed?: unknown } | null;
  if (r?.status === 'infeasible') return { status: 'infeasible', conflicts: Array.isArray(r.conflicts) ? r.conflicts.filter((x): x is string => typeof x === 'string').slice(0, 4) : [] };
  if (r?.status === 'timeout' || r?.status === 'busy' || r?.status === 'unavailable') return { status: r.status };
  if ((r?.status !== 'optimal' && r?.status !== 'feasible') || !isSolvedLayout(raw) || !raw.floors.every((f, k) => f.floor === k && f.extras.every(x => EXTRA_ROLES.includes(x.role)))) return { status: 'error' };
  // A layout that gave up a hard rule is not an answer to what was asked.
  if (Array.isArray(r.relaxed) && r.relaxed.length) return { status: 'infeasible', conflicts: [] };
  const { footprint, entry, floors } = raw;
  return { status: r.status, relaxed: [], ms: Number(r.ms) || 0, footprint, entry, floors };
}

export const serverSolver = (post: Post): LayoutSolver => ({
  async solve(request, starts, signal) {
    try { return readAnswer(await post({ request, starts }, signal)); }
    catch (e) { return e instanceof ApiError && e.data?.status ? readAnswer(e.data) : { status: 'unavailable' }; }
  },
});
