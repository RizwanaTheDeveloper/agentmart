import type { Database } from '../types';

// Stored on the server so publication matching and push delivery work with the app closed.
const alertSchema = [
  "CREATE TABLE IF NOT EXISTS buyer_interests (user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, city TEXT NOT NULL, property_type TEXT NOT NULL, purpose TEXT NOT NULL, started TEXT NOT NULL, PRIMARY KEY(user_id,city,property_type,purpose))",
  "CREATE TABLE IF NOT EXISTS buyer_alert_preferences (user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE, enabled INTEGER NOT NULL DEFAULT 1, city TEXT NOT NULL DEFAULT '', property_type TEXT NOT NULL DEFAULT '', max_price DOUBLE PRECISION NOT NULL DEFAULT 0, started TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS buyer_listing_alerts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, property_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(user_id,property_id))",
  "CREATE TABLE IF NOT EXISTS buyer_push_devices (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, session_hash TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS buyer_push_jobs (id TEXT PRIMARY KEY, alert_id TEXT NOT NULL REFERENCES buyer_listing_alerts(id) ON DELETE CASCADE, token TEXT NOT NULL REFERENCES buyer_push_devices(token) ON DELETE CASCADE, ticket TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0, next_at BIGINT NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, UNIQUE(alert_id,token))",
  // Promotional notifications: every newly published property, for buyers who leave the switch on (on unless turned off).
  "CREATE TABLE IF NOT EXISTS buyer_promo_preferences (user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE, enabled INTEGER NOT NULL DEFAULT 1, started TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS buyer_interests_match ON buyer_interests(city,property_type,purpose)",
  "CREATE INDEX IF NOT EXISTS buyer_listing_alerts_user ON buyer_listing_alerts(user_id,created)",
  "CREATE INDEX IF NOT EXISTS buyer_push_jobs_pending ON buyer_push_jobs(done,next_at)",
];
const initialized = new WeakMap<Database, Promise<void>>();
const draining = new WeakSet<Database>();
export function ensureListingAlerts(db: Database) {
  let ready = initialized.get(db);
  if (!ready) {
    ready = db.batch(alertSchema.map(sql => db.prepare(sql))).then(() => {
      if (process.env.AGENTMART_DISABLE_PUSH_WORKER !== '1') {
        const timer = setInterval(() => { void drainListingPush(db).catch(() => undefined); }, 30000);
        timer.unref?.();
      }
    }).catch(error => { initialized.delete(db); throw error; });
    initialized.set(db, ready);
  }
  return ready;
}
const normalized = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase().slice(0, 100) : '';
export async function recordListingInterest(db: Database, userId: string, p: Record<string, unknown>) {
  await ensureListingAlerts(db);
  const city = normalized(p.city), type = normalized(p.type), purpose = normalized(p.purpose);
  if (!city || !type || !purpose) return;
  await db.prepare('INSERT OR IGNORE INTO buyer_interests(user_id,city,property_type,purpose,started) VALUES(?,?,?,?,?)')
    .bind(userId, city, type, purpose, new Date().toISOString()).run();
}
export async function saveListingAlertPreferences(db: Database, userId: string, value: Record<string, unknown>) {
  await ensureListingAlerts(db);
  const city = normalized(value.city), type = normalized(value.type);
  const max = Number(value.maxPrice || 0);
  if (!Number.isFinite(max) || max < 0 || max > 1e12 || typeof value.enabled !== 'boolean') throw Object.assign(Error('Invalid property alert preferences.'), { status: 400 });
  await db.prepare('INSERT INTO buyer_alert_preferences(user_id,enabled,city,property_type,max_price,started) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,city=excluded.city,property_type=excluded.property_type,max_price=excluded.max_price,started=CASE WHEN buyer_alert_preferences.city=excluded.city AND buyer_alert_preferences.property_type=excluded.property_type THEN buyer_alert_preferences.started ELSE excluded.started END')
    .bind(userId, value.enabled ? 1 : 0, city, type, max, new Date().toISOString()).run();
  // Older apps do not send this switch; their buyers keep the default.
  if (value.promotions !== undefined && typeof value.promotions !== 'boolean') throw Object.assign(Error('Invalid property alert preferences.'), { status: 400 });
  if (typeof value.promotions === 'boolean')
    await db.prepare('INSERT INTO buyer_promo_preferences(user_id,enabled,started) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,started=CASE WHEN buyer_promo_preferences.enabled=excluded.enabled THEN buyer_promo_preferences.started ELSE excluded.started END')
      .bind(userId, value.promotions ? 1 : 0, new Date().toISOString()).run();
}
export const isPromotion = (alertId: string) => alertId.startsWith('promo:');
export async function publishListingAlerts(db: Database, propertyId: string, p: Record<string, unknown>) {
  await ensureListingAlerts(db);
  if (!p.published || p.status !== 'Available' || typeof p.firstPublishedAt !== 'string') return;
  const city = normalized(p.city), type = normalized(p.type), purpose = normalized(p.purpose), at = p.firstPublishedAt;
  if (!city || !type || !Number.isFinite(Date.parse(at))) return;
  // History always matches the same city, type and sale/rental purpose. Explicit preferences can also match.
  const recipients = await db.prepare(
    'SELECT DISTINCT u.id FROM buyer_users u LEFT JOIN buyer_alert_preferences f ON f.user_id=u.id WHERE (f.enabled IS NULL OR f.enabled=1) AND (EXISTS (SELECT 1 FROM buyer_interests i WHERE i.user_id=u.id AND i.city=? AND i.property_type=? AND i.purpose=? AND i.started<?) OR (f.city=? AND f.city<>\'\'' +
    ' AND (f.property_type=\'\' OR f.property_type=?) AND (f.max_price=0 OR f.max_price>=?) AND f.started<?))'
  ).bind(city, type, purpose, at, city, type, Number(p.price) || 0, at).all<{ id: string }>();
  const title = 'New ' + String(p.type).toLowerCase() + ' in ' + String(p.city);
  const message = String(p.title || 'A new property') + ' matches your property interests.';
  for (const user of recipients.results) {
    const id = 'listing:' + user.id + ':' + propertyId;
    await db.prepare('INSERT OR IGNORE INTO buyer_listing_alerts(id,user_id,property_id,title,body,created) VALUES(?,?,?,?,?,?)')
      .bind(id, user.id, propertyId, title.slice(0, 200), message.slice(0, 400), at).run();
    const devices = await db.prepare('SELECT token FROM buyer_push_devices WHERE user_id=?').bind(user.id).all<{ token: string }>();
    if (devices.results.length) await db.batch(devices.results.map(device => db.prepare('INSERT OR IGNORE INTO buyer_push_jobs(id,alert_id,token) VALUES(?,?,?)').bind(id + ':' + device.token, id, device.token)));
  }
  // Promotional notice for every other buyer who has not turned promotions off (and who joined before the listing went live).
  // A buyer already told about this property because it matches their interests is not told twice (one alert per buyer and property).
  const promoTitle = 'Just listed: ' + String(p.type).toLowerCase() + ' in ' + String(p.city);
  const promoBody = String(p.title || 'A new property') + (p.purpose === 'Rent' ? ' is now available for rent.' : ' is now available for sale.');
  await db.prepare(
    "INSERT OR IGNORE INTO buyer_listing_alerts(id,user_id,property_id,title,body,created) SELECT 'promo:' || u.id || ':' || CAST(? AS TEXT), u.id, CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT) FROM buyer_users u LEFT JOIN buyer_promo_preferences g ON g.user_id=u.id WHERE (g.enabled IS NULL OR g.enabled=1) AND u.created<?",
  ).bind(propertyId, propertyId, promoTitle.slice(0, 200), promoBody.slice(0, 400), at, at).run();
  await db.prepare(
    "INSERT OR IGNORE INTO buyer_push_jobs(id,alert_id,token) SELECT a.id || ':' || d.token, a.id, d.token FROM buyer_listing_alerts a JOIN buyer_push_devices d ON d.user_id=a.user_id WHERE a.property_id=? AND a.id LIKE 'promo:%'",
  ).bind(propertyId).run();
  // Jobs are durable before handing them to the push service. The worker retries transient failures.
  if (process.env.AGENTMART_DISABLE_PUSH_WORKER !== '1') void drainListingPush(db).catch(() => undefined);
}

type PushJob = { id: string; alert_id: string; token: string; ticket: string; attempts: number; user_id: string; property_id: string; title: string; body: string };
export async function drainListingPush(db: Database) {
  if (draining.has(db)) return;
  draining.add(db);
  try {
    const now = Date.now();
    const jobs = await db.prepare('SELECT j.*,a.user_id,a.property_id,a.title,a.body FROM buyer_push_jobs j JOIN buyer_listing_alerts a ON a.id=j.alert_id WHERE j.done=0 AND j.next_at<=? ORDER BY j.next_at LIMIT 20').bind(now).all<PushJob>();
    for (const job of jobs.results) {
      // A lease prevents two server processes from sending the same job concurrently.
      const claimed = await db.prepare('UPDATE buyer_push_jobs SET next_at=?,attempts=attempts+1 WHERE id=? AND done=0 AND next_at<=? RETURNING id').bind(now + 120000, job.id, now).first();
      if (!claimed) continue;
      // The buyer's switch for this kind of alert decides: Promotional notifications, or New property recommendations.
      const valid = await db.prepare(isPromotion(job.alert_id)
        ? "SELECT d.token FROM buyer_push_devices d JOIN buyer_sessions s ON s.token_hash=d.session_hash AND s.expires>? LEFT JOIN buyer_promo_preferences f ON f.user_id=d.user_id WHERE d.token=? AND d.user_id=? AND (f.enabled IS NULL OR f.enabled=1)"
        : "SELECT d.token FROM buyer_push_devices d JOIN buyer_sessions s ON s.token_hash=d.session_hash AND s.expires>? LEFT JOIN buyer_alert_preferences f ON f.user_id=d.user_id WHERE d.token=? AND d.user_id=? AND (f.enabled IS NULL OR f.enabled=1)").bind(Date.now(), job.token, job.user_id).first();
      const property = await db.prepare("SELECT id FROM seller_records WHERE id=? AND kind='property' AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.status')='Available'").bind(job.property_id).first();
      if (!valid || !property) { await db.prepare('UPDATE buyer_push_jobs SET done=1 WHERE id=?').bind(job.id).run(); continue; }
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
        if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = 'Bearer ' + process.env.EXPO_ACCESS_TOKEN;
        const response = await fetch('https://exp.host/--/api/v2/push/' + (job.ticket ? 'getReceipts' : 'send'), {
          method: 'POST', headers, signal: AbortSignal.timeout(10000),
          body: JSON.stringify(job.ticket ? { ids: [job.ticket] } : { to: job.token, title: job.title, body: job.body, sound: 'default', channelId: 'property-alerts', data: { propertyId: job.property_id } }),
        });
        if (!response.ok) throw Error('Push service unavailable');
        const result = await response.json();
        const ticket = job.ticket ? result.data?.[job.ticket] : result.data;
        if (!ticket) throw Error('Push receipt not ready');
        if (ticket.details?.error === 'DeviceNotRegistered') {
          await db.batch([db.prepare('DELETE FROM buyer_push_jobs WHERE token=?').bind(job.token), db.prepare('DELETE FROM buyer_push_devices WHERE token=?').bind(job.token)]);
        } else if (ticket.status === 'ok') {
          if (job.ticket) await db.prepare('UPDATE buyer_push_jobs SET done=1 WHERE id=?').bind(job.id).run();
          else if (ticket.id) await db.prepare('UPDATE buyer_push_jobs SET ticket=?,next_at=?,attempts=0 WHERE id=?').bind(ticket.id, Date.now() + 15 * 60000, job.id).run();
          else throw Error('Missing push ticket');
        } else throw Error('Push delivery failed');
      } catch {
        await db.prepare('UPDATE buyer_push_jobs SET next_at=?,done=? WHERE id=?').bind(Date.now() + Math.min(3600000, 30000 * 2 ** Math.min(job.attempts, 7)), job.attempts >= 12 ? 1 : 0, job.id).run();
      }
    }
  } finally { draining.delete(db); }
}
