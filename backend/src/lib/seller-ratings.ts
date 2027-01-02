import type { Database } from '../types';

// Buyers rate a seller after a site visit: one rating of 1 to 5 stars per buyer for each seller, which they can change.
const ratingSchema = [
  "CREATE TABLE IF NOT EXISTS buyer_seller_ratings (buyer_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, workspace_id TEXT NOT NULL, visit_id TEXT NOT NULL, stars INTEGER NOT NULL, created TEXT NOT NULL, PRIMARY KEY (buyer_id, workspace_id))",
  "CREATE INDEX IF NOT EXISTS buyer_seller_ratings_workspace ON buyer_seller_ratings(workspace_id)",
];
const ratingsReady = new WeakMap<Database, Promise<void>>();
function ensureRatings(db: Database) {
  let ready = ratingsReady.get(db);
  if (!ready) {
    ready = db.batch(ratingSchema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { ratingsReady.delete(db); throw error; });
    ratingsReady.set(db, ready);
  }
  return ready;
}

// Sellers have no screen for marking a visit done, so a visit counts as over once its time has passed, unless it was cancelled.
export function visitOver(status: string, scheduled: string, now: number) {
  return status === 'Completed' || ((status === 'Proposed' || status === 'Confirmed') && Date.parse(scheduled) <= now);
}

export async function rateSeller(db: Database, buyerId: string, workspaceId: string, visitId: string, stars: number) {
  await ensureRatings(db);
  await db.prepare("INSERT INTO buyer_seller_ratings(buyer_id,workspace_id,visit_id,stars,created) VALUES(?,?,?,CAST(? AS INTEGER),?) ON CONFLICT(buyer_id,workspace_id) DO UPDATE SET visit_id=excluded.visit_id,stars=excluded.stars,created=excluded.created")
    .bind(buyerId, workspaceId, visitId, stars, new Date().toISOString()).run();
}

export async function ratingsBy(db: Database, buyerId: string) {
  await ensureRatings(db);
  const rows = await db.prepare('SELECT workspace_id,stars FROM buyer_seller_ratings WHERE buyer_id=?').bind(buyerId).all<{ workspace_id: string; stars: number }>();
  return new Map(rows.results.map(r => [r.workspace_id, Number(r.stars)]));
}

export async function sellerRating(db: Database, workspaceId: string) {
  await ensureRatings(db);
  const row = await db.prepare('SELECT COUNT(*) AS n, AVG(stars) AS average FROM buyer_seller_ratings WHERE workspace_id=?').bind(workspaceId).first<{ n: number; average: number | null }>();
  return { count: Number(row?.n) || 0, average: Math.round((Number(row?.average) || 0) * 10) / 10 };
}
