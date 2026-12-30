import type { Database } from '../types';

// Property records carry their photos, so one can be hundreds of kilobytes and the database is far away.
// Keep each row in memory and download it again only when it has changed. PostgreSQL gives every row a new
// xmin on any update, so this also catches writes that leave "version" and "updated" alone.
type Row = { id: string; rev: string };
const recordCaches = new WeakMap<Database, Map<string, Row>>();

// Rows of seller_records matching `tail` (WHERE / ORDER BY / LIMIT), in that order. Callers must not change them.
export async function recordRows<T>(db: Database, tail: string, values: unknown[]): Promise<T[]> {
  // Local SQLite is on this computer: read it directly.
  if (!(db as { pool?: unknown }).pool) return (await db.prepare(`SELECT * FROM seller_records ${tail}`).bind(...values).all<T>()).results;
  let cache = recordCaches.get(db);
  if (!cache || cache.size > 2000) recordCaches.set(db, cache = new Map());
  const keys = (await db.prepare(`SELECT id,xmin::text AS rev FROM seller_records ${tail}`).bind(...values).all<Row>()).results;
  const found = new Map<string, Row>(), missing: string[] = [];
  for (const { id, rev } of keys) {
    const hit = cache.get(id);
    if (hit && hit.rev === rev) found.set(id, hit);
    else missing.push(id);
  }
  for (let start = 0; start < missing.length; start += 200) {
    const ids = missing.slice(start, start + 200);
    const rows = await db.prepare(`SELECT *,xmin::text AS rev FROM seller_records WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<Row>();
    for (const row of rows.results) { found.set(row.id, row); cache.set(row.id, row); }
  }
  return keys.flatMap(({ id }) => found.has(id) ? [found.get(id) as T] : []);
}
