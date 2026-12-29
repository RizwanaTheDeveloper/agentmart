import type { Database } from '../types';

// One row per signed-in buyer per property. A repeat visit by the same buyer within VIEW_GAP_MS is not counted again,
// so the seller sees real interest instead of page refreshes.
export const VIEW_GAP_MS = 30 * 60 * 1000;
const viewSchema = [
  'CREATE TABLE IF NOT EXISTS property_views (property_id TEXT NOT NULL, viewer_id TEXT NOT NULL, first_at TEXT NOT NULL, last_at TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(property_id,viewer_id))',
  'CREATE INDEX IF NOT EXISTS property_views_property ON property_views(property_id,last_at)',
];
const viewTablesReady = new WeakMap<Database, Promise<void>>();
export function ensurePropertyViews(db: Database) {
  let ready = viewTablesReady.get(db);
  if (!ready) {
    ready = db.batch(viewSchema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { viewTablesReady.delete(db); throw error; });
    viewTablesReady.set(db, ready);
  }
  return ready;
}

export async function recordPropertyView(db: Database, propertyId: string, viewerId: string, now = new Date()) {
  await ensurePropertyViews(db);
  const at = now.toISOString(), before = new Date(now.getTime() - VIEW_GAP_MS).toISOString();
  // True when this visit counted as a new view (not a repeat within VIEW_GAP_MS).
  const result = await db.prepare('INSERT INTO property_views(property_id,viewer_id,first_at,last_at,count) VALUES(?,?,?,?,1) ON CONFLICT(property_id,viewer_id) DO UPDATE SET last_at=excluded.last_at,count=property_views.count+1 WHERE property_views.last_at<?')
    .bind(propertyId, viewerId, at, at, before).run();
  return result.meta.changes > 0;
}

// Deleting an account cuts the link to the person. The view itself stays, so the seller's counts do not change.
export async function forgetPropertyViews(db: Database, viewerId: string) {
  await ensurePropertyViews(db);
  await db.prepare('UPDATE property_views SET viewer_id=? WHERE viewer_id=?').bind(`deleted:${crypto.randomUUID()}`, viewerId).run();
}

export type ViewStats = { views: number; viewers: number; lastViewedAt: string };
export async function propertyViewStats(db: Database, propertyIds: string[]) {
  const stats = new Map<string, ViewStats>();
  if (!propertyIds.length) return stats;
  await ensurePropertyViews(db);
  for (let k = 0; k < propertyIds.length; k += 200) {
    const ids = propertyIds.slice(k, k + 200);
    const rows = await db.prepare(`SELECT property_id,SUM(count) views,COUNT(*) viewers,MAX(last_at) last FROM property_views WHERE property_id IN (${ids.map(() => '?').join(',')}) GROUP BY property_id`)
      .bind(...ids).all<{ property_id: string; views: number | string; viewers: number | string; last: string }>();
    for (const r of rows.results) stats.set(r.property_id, { views: Number(r.views) || 0, viewers: Number(r.viewers) || 0, lastViewedAt: r.last || '' });
  }
  return stats;
}
