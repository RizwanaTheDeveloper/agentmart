import { buyerApi } from '../api';
import { normalizeInput } from './engine';
import { normalizeDoc } from './model';
import { deletedPlans, markPlanDeleted, type Project } from './storage';

// Home Planner designs kept in the buyer's account (backend: /api/buyer/house-plans), so they open on any device.
// Each save sends the version it started from; the server refuses a stale one (409) instead of overwriting another device's work.
export type CloudPlan = { id: string; name: string; version: number; updatedAt: string };

// The account's plans, without those the person deleted here. Any of those still in the account are removed from it now.
export async function listCloudPlans(token: string): Promise<CloudPlan[]> {
  const { plans } = await buyerApi<{ plans: CloudPlan[] }>('house-plans', { token }), deleted = await deletedPlans();
  await Promise.all(plans.filter(p => deleted.includes(p.id)).map(p => deleteCloudPlan(token, p.id).catch(() => { /* tried again next time */ })));
  return plans.filter(p => !deleted.includes(p.id));
}

export async function openCloudPlan(token: string, id: string): Promise<Project> {
  const r = await buyerApi<{ id: string; name: string; input: unknown; doc: unknown; version: number; updatedAt: string }>(`house-plans/${encodeURIComponent(id)}`, { token });
  const doc = r.doc ? normalizeDoc(r.doc) : null;
  return { id: r.id, savedAt: r.updatedAt, input: normalizeInput({ ...(r.input as object), name: r.name }), ...(doc ? { doc } : {}), cloudVersion: r.version };
}

// Returns the new version stored in the account.
export async function saveCloudPlan(token: string, p: Project): Promise<number> {
  const r = await buyerApi<{ version: number }>(`house-plans/${encodeURIComponent(p.id)}`, { method: 'PUT', token, body: { name: p.input.name.trim() || 'My house plan', input: p.input, doc: p.doc ?? null, version: p.cloudVersion ?? 0 } });
  return r.version;
}

export async function deleteCloudPlan(token: string, id: string) {
  await buyerApi<{ ok: true }>(`house-plans/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  await markPlanDeleted(id, false);
}
