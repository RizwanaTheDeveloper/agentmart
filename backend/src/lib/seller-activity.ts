import type { Database } from '../types';

// What buyers do with a seller's published properties, shown to the seller as notifications in Seller Studio:
//   view: a signed-in buyer opened the property (at most once per buyer per property every 30 minutes, like the view count).
//   save: a buyer saved the property to their shortlist (only the first time each buyer saves it, so unsaving and saving again is not repeated).
// The buyer's id is kept only to avoid repeats and to count saves; sellers never receive it.
export type ActivityKind = 'view' | 'save';
export type SellerActivity = { id: string; kind: ActivityKind; propertyId: string; at: string };

const ACTIVITY_KEEP_DAYS = 90;
const activitySchema = [
  'CREATE TABLE IF NOT EXISTS seller_activity (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, property_id TEXT NOT NULL, buyer_id TEXT NOT NULL, kind TEXT NOT NULL, created TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS seller_activity_workspace ON seller_activity(workspace_id,created)',
  'CREATE INDEX IF NOT EXISTS seller_activity_created ON seller_activity(created)',
  'CREATE INDEX IF NOT EXISTS seller_activity_buyer ON seller_activity(buyer_id)',
  // Each buyer's save of a property is announced only once, even if they unsave and save it again.
  "CREATE UNIQUE INDEX IF NOT EXISTS seller_activity_save_once ON seller_activity(property_id,buyer_id) WHERE kind='save'",
  // Who has a property saved right now, for the saves count on the seller's property card.
  'CREATE TABLE IF NOT EXISTS property_saves (property_id TEXT NOT NULL, buyer_id TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(property_id,buyer_id))',
  'CREATE INDEX IF NOT EXISTS property_saves_buyer ON property_saves(buyer_id)',
];
const activityTablesReady = new WeakMap<Database, Promise<void>>();
export function ensureSellerActivity(db: Database) {
  let done = activityTablesReady.get(db);
  if (!done) {
    done = db.batch(activitySchema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { activityTablesReady.delete(db); throw error; });
    activityTablesReady.set(db, done);
  }
  return done;
}

const publicProperty = "kind='property' AND json_extract(payload,'$.published')=1";

// Records one notice for the seller who owns a published property. Properties that are not published (or sample listings) are skipped.
export async function recordSellerActivity(db: Database, input: { propertyId: string; buyerId: string; kind: ActivityKind }, now = new Date()) {
  await ensureSellerActivity(db);
  const owner = await db.prepare(`SELECT workspace_id FROM seller_records WHERE id=? AND ${publicProperty}`).bind(input.propertyId).first<{ workspace_id: string }>();
  if (!owner) return false;
  const at = now.toISOString();
  // A random id: the seller receives it, so it must not contain the buyer's id.
  const id = `${input.kind}:${crypto.randomUUID()}`;
  const result = await db.prepare('INSERT OR IGNORE INTO seller_activity(id,workspace_id,property_id,buyer_id,kind,created) VALUES(?,?,?,?,?,?)')
    .bind(id, owner.workspace_id, input.propertyId, input.buyerId, input.kind, at).run();
  // Old view notices are not needed; saves stay so a buyer is never announced twice for the same property.
  if (Math.random() < 0.02) await db.prepare("DELETE FROM seller_activity WHERE kind='view' AND created<?").bind(new Date(now.getTime() - ACTIVITY_KEEP_DAYS * 86400000).toISOString()).run().catch(() => undefined);
  return result.meta.changes > 0;
}

// Called when a buyer's shortlist is saved: keeps property_saves in step and announces each newly saved property to its seller.
export async function recordShortlistChange(db: Database, buyerId: string, before: string[], after: string[], now = new Date()) {
  const previous = new Set(before), next = new Set(after);
  const added = after.filter(id => !previous.has(id)), removed = before.filter(id => !next.has(id));
  if (!added.length && !removed.length) return;
  await ensureSellerActivity(db);
  const at = now.toISOString();
  const statements = [
    ...added.map(id => db.prepare('INSERT OR IGNORE INTO property_saves(property_id,buyer_id,created) VALUES(?,?,?)').bind(id, buyerId, at)),
    ...removed.map(id => db.prepare('DELETE FROM property_saves WHERE property_id=? AND buyer_id=?').bind(id, buyerId)),
  ];
  await db.batch(statements);
  for (const propertyId of added) await recordSellerActivity(db, { propertyId, buyerId, kind: 'save' }, now);
}

// A deleted buyer account leaves no trace in sellers' notices or save counts.
export async function forgetBuyerActivity(db: Database, buyerId: string) {
  await ensureSellerActivity(db);
  await db.batch([
    db.prepare('DELETE FROM seller_activity WHERE buyer_id=?').bind(buyerId),
    db.prepare('DELETE FROM property_saves WHERE buyer_id=?').bind(buyerId),
  ]);
}

// The newest notices for the given properties of one workspace (an agent only sees the properties assigned to them).
export async function sellerActivityFor(db: Database, workspaceId: string, propertyIds: string[], limit = 100): Promise<SellerActivity[]> {
  if (!propertyIds.length) return [];
  await ensureSellerActivity(db);
  const visible = new Set(propertyIds);
  const rows = await db.prepare('SELECT id,kind,property_id,created FROM seller_activity WHERE workspace_id=? ORDER BY created DESC LIMIT ?')
    .bind(workspaceId, Math.max(limit * 3, 300)).all<{ id: string; kind: string; property_id: string; created: string }>();
  return rows.results
    .filter(r => visible.has(r.property_id) && (r.kind === 'view' || r.kind === 'save'))
    .slice(0, limit)
    .map(r => ({ id: r.id, kind: r.kind as ActivityKind, propertyId: r.property_id, at: r.created }));
}

// How many buyers have each property saved right now.
export async function propertySaveCounts(db: Database, propertyIds: string[]) {
  const counts = new Map<string, number>();
  if (!propertyIds.length) return counts;
  await ensureSellerActivity(db);
  for (let k = 0; k < propertyIds.length; k += 200) {
    const ids = propertyIds.slice(k, k + 200);
    const rows = await db.prepare(`SELECT property_id,COUNT(*) saves FROM property_saves WHERE property_id IN (${ids.map(() => '?').join(',')}) GROUP BY property_id`)
      .bind(...ids).all<{ property_id: string; saves: number | string }>();
    for (const r of rows.results) counts.set(r.property_id, Number(r.saves) || 0);
  }
  return counts;
}
