import type { Database } from '../types';
import { ensureListingAlerts } from './listing-alerts';
import { ensureSellerActivity } from './seller-activity';

// Saved searches, price drops on saved properties and site-visit reminders.
// They share one alert table and one push queue, kept separate from listing-alerts.ts so that file's one-alert-per-property rule is untouched.
const eventSchema = [
  "CREATE TABLE IF NOT EXISTS buyer_saved_searches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, name TEXT NOT NULL, city TEXT NOT NULL DEFAULT '', property_type TEXT NOT NULL DEFAULT '', purpose TEXT NOT NULL DEFAULT '', min_price DOUBLE PRECISION NOT NULL DEFAULT 0, max_price DOUBLE PRECISION NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS buyer_event_preferences (user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE, saved_searches INTEGER NOT NULL DEFAULT 1, price_drops INTEGER NOT NULL DEFAULT 1, visit_reminders INTEGER NOT NULL DEFAULT 1)",
  "CREATE TABLE IF NOT EXISTS buyer_event_alerts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, kind TEXT NOT NULL, property_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS buyer_event_push_jobs (id TEXT PRIMARY KEY, alert_id TEXT NOT NULL REFERENCES buyer_event_alerts(id) ON DELETE CASCADE, token TEXT NOT NULL REFERENCES buyer_push_devices(token) ON DELETE CASCADE, ticket TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0, next_at BIGINT NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, UNIQUE(alert_id,token))",
  "CREATE INDEX IF NOT EXISTS buyer_saved_searches_user ON buyer_saved_searches(user_id)",
  "CREATE INDEX IF NOT EXISTS buyer_saved_searches_match ON buyer_saved_searches(city,enabled)",
  "CREATE INDEX IF NOT EXISTS buyer_event_alerts_user ON buyer_event_alerts(user_id,created)",
  "CREATE INDEX IF NOT EXISTS buyer_event_push_jobs_pending ON buyer_event_push_jobs(done,next_at)",
];
const eventsInitialized = new WeakMap<Database, Promise<void>>();
const eventsDraining = new WeakSet<Database>();
const eventFail = (message: string, status = 400) => Object.assign(Error(message), { status });

export function ensureBuyerEvents(db: Database) {
  let ready = eventsInitialized.get(db);
  if (!ready) {
    // Push delivery needs the devices table that listing-alerts.ts creates.
    ready = ensureListingAlerts(db).then(() => db.batch(eventSchema.map(sql => db.prepare(sql)))).then(() => {
      if (process.env.AGENTMART_DISABLE_PUSH_WORKER !== '1') {
        const timer = setInterval(() => { void sweepVisitReminders(db).then(() => drainEventPush(db)).catch(() => undefined); }, 60000);
        timer.unref?.();
      }
    }).catch(error => { eventsInitialized.delete(db); throw error; });
    eventsInitialized.set(db, ready);
  }
  return ready;
}

const eventNorm = (value: unknown, max = 100) => typeof value === 'string' ? value.trim().toLowerCase().slice(0, max) : '';
const eventRupees = (value: number) => value >= 1e7 ? `₹${+(value / 1e7).toFixed(2)} Cr` : value >= 1e5 ? `₹${+(value / 1e5).toFixed(2)} L` : `₹${Math.round(value).toLocaleString('en-IN')}`;

// ---- Saved searches ----
export type SavedSearch = { id: string; name: string; city: string; type: string; purpose: string; minPrice: number; maxPrice: number; enabled: boolean; created: string };
type EventSearchRow = { id: string; name: string; city: string; property_type: string; purpose: string; min_price: number; max_price: number; enabled: number; created: string };
const eventSearchView = (r: EventSearchRow): SavedSearch => ({ id: r.id, name: r.name, city: r.city, type: r.property_type, purpose: r.purpose, minPrice: Number(r.min_price), maxPrice: Number(r.max_price), enabled: !!r.enabled, created: r.created });
const eventMaxSearches = 20;

export async function listSavedSearches(db: Database, userId: string) {
  await ensureBuyerEvents(db);
  const rows = await db.prepare('SELECT id,name,city,property_type,purpose,min_price,max_price,enabled,created FROM buyer_saved_searches WHERE user_id=? ORDER BY created DESC LIMIT 50').bind(userId).all<EventSearchRow>();
  return rows.results.map(eventSearchView);
}

export async function createSavedSearch(db: Database, userId: string, input: Record<string, unknown>) {
  await ensureBuyerEvents(db);
  const city = eventNorm(input.city), type = eventNorm(input.type), purpose = eventNorm(input.purpose);
  const min = Number(input.minPrice || 0), max = Number(input.maxPrice || 0);
  if (![min, max].every(n => Number.isFinite(n) && n >= 0 && n <= 1e12)) throw eventFail('Enter a valid price range.');
  if (max && min > max) throw eventFail('The lowest price is above the highest price.');
  if (!['', 'sale', 'rent'].includes(purpose)) throw eventFail('Choose sale or rent.');
  if (!city && !type && !purpose && !min && !max) throw eventFail('Pick at least one filter before saving a search.');
  const name = (typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'My search').slice(0, 80);
  const count = await db.prepare('SELECT COUNT(*) AS n FROM buyer_saved_searches WHERE user_id=?').bind(userId).first<{ n: number }>();
  if (Number(count?.n) >= eventMaxSearches) throw eventFail(`You can keep ${eventMaxSearches} saved searches. Delete one to add another.`, 409);
  const same = await db.prepare('SELECT id FROM buyer_saved_searches WHERE user_id=? AND city=? AND property_type=? AND purpose=? AND min_price=? AND max_price=?').bind(userId, city, type, purpose, min, max).first();
  if (same) throw eventFail('You already saved this search.', 409);
  const id = crypto.randomUUID(), created = new Date().toISOString();
  await db.prepare('INSERT INTO buyer_saved_searches(id,user_id,name,city,property_type,purpose,min_price,max_price,enabled,created) VALUES(?,?,?,?,?,?,?,?,1,?)').bind(id, userId, name, city, type, purpose, min, max, created).run();
  return eventSearchView({ id, name, city, property_type: type, purpose, min_price: min, max_price: max, enabled: 1, created });
}

export async function updateSavedSearch(db: Database, userId: string, id: string, input: Record<string, unknown>) {
  await ensureBuyerEvents(db);
  if (typeof input.enabled !== 'boolean') throw eventFail('Invalid saved search.');
  const done = await db.prepare('UPDATE buyer_saved_searches SET enabled=? WHERE id=? AND user_id=?').bind(input.enabled ? 1 : 0, id, userId).run();
  if (!done.meta.changes) throw eventFail('Saved search not found.', 404);
}

export async function deleteSavedSearch(db: Database, userId: string, id: string) {
  await ensureBuyerEvents(db);
  const done = await db.prepare('DELETE FROM buyer_saved_searches WHERE id=? AND user_id=?').bind(id, userId).run();
  if (!done.meta.changes) throw eventFail('Saved search not found.', 404);
}

// ---- Preferences (which of these alerts may be pushed) ----
export async function saveEventPreferences(db: Database, userId: string, input: Record<string, unknown>) {
  await ensureBuyerEvents(db);
  const flag = (v: unknown) => { if (typeof v !== 'boolean') throw eventFail('Invalid alert preferences.'); return v ? 1 : 0; };
  const a = flag(input.savedSearches), b = flag(input.priceDrops), c = flag(input.visitReminders);
  await db.prepare('INSERT INTO buyer_event_preferences(user_id,saved_searches,price_drops,visit_reminders) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET saved_searches=excluded.saved_searches,price_drops=excluded.price_drops,visit_reminders=excluded.visit_reminders').bind(userId, a, b, c).run();
}

// ---- EventAlert creation ----
type EventAlert = { id: string; userId: string; kind: 'savedSearches' | 'priceDrops' | 'visits'; propertyId: string; title: string; body: string; at: string };
const eventPrefColumn = { savedSearches: 'saved_searches', priceDrops: 'price_drops', visits: 'visit_reminders' } as const;

async function addEventAlerts(db: Database, alerts: EventAlert[]) {
  for (const a of alerts) {
    const made = await db.prepare('INSERT OR IGNORE INTO buyer_event_alerts(id,user_id,kind,property_id,title,body,created) VALUES(?,?,?,?,?,?,?)').bind(a.id, a.userId, a.kind, a.propertyId, a.title.slice(0, 200), a.body.slice(0, 400), a.at).run();
    if (!made.meta.changes) continue; // already announced
    const devices = await db.prepare('SELECT token FROM buyer_push_devices WHERE user_id=?').bind(a.userId).all<{ token: string }>();
    if (devices.results.length) await db.batch(devices.results.map(d => db.prepare('INSERT OR IGNORE INTO buyer_event_push_jobs(id,alert_id,token) VALUES(?,?,?)').bind(a.id + ':' + d.token, a.id, d.token)));
  }
  if (alerts.length && process.env.AGENTMART_DISABLE_PUSH_WORKER !== '1') void drainEventPush(db).catch(() => undefined);
}

// A newly published property is sent to every buyer whose saved search it matches (one alert per buyer, however many searches match).
export async function notifySavedSearches(db: Database, propertyId: string, p: Record<string, unknown>) {
  await ensureBuyerEvents(db);
  if (!p.published || p.status !== 'Available') return;
  const city = eventNorm(p.city), type = eventNorm(p.type), purpose = eventNorm(p.purpose), price = Number(p.price) || 0;
  const at = typeof p.firstPublishedAt === 'string' && Number.isFinite(Date.parse(p.firstPublishedAt)) ? p.firstPublishedAt : new Date().toISOString();
  if (!city) return;
  const rows = await db.prepare(
    "SELECT s.user_id,MIN(s.name) AS name FROM buyer_saved_searches s LEFT JOIN buyer_event_preferences f ON f.user_id=s.user_id WHERE s.enabled=1 AND (f.saved_searches IS NULL OR f.saved_searches=1) AND (s.city='' OR s.city=?) AND (s.property_type='' OR s.property_type=?) AND (s.purpose='' OR s.purpose=?) AND (s.max_price=0 OR s.max_price>=?) AND s.min_price<=? AND s.created<=? GROUP BY s.user_id",
  ).bind(city, type, purpose, price, price, at).all<{ user_id: string; name: string }>();
  const title = 'New match: ' + String(p.type || 'property').toLowerCase() + ' in ' + String(p.city);
  const alerts: EventAlert[] = [];
  for (const r of rows.results) {
    // Buyers already told through "New property recommendations" are not told twice.
    const already = await db.prepare('SELECT id FROM buyer_listing_alerts WHERE id=?').bind('listing:' + r.user_id + ':' + propertyId).first();
    if (already) continue;
    alerts.push({ id: `search:${r.user_id}:${propertyId}`, userId: r.user_id, kind: 'savedSearches', propertyId, title, at: new Date().toISOString(), body: `${String(p.title || 'A property')}${price ? ' at ' + eventRupees(price) : ''} matches your saved search “${r.name}”.` });
  }
  await addEventAlerts(db, alerts);
}

// A republished property priced below its last published price is sent to every buyer who saved it.
export async function notifyPriceDrop(db: Database, propertyId: string, oldPrice: number, newPrice: number, title: string) {
  if (!(oldPrice > 0) || !(newPrice > 0) || newPrice >= oldPrice) return;
  await ensureSellerActivity(db);
  await ensureBuyerEvents(db);
  const rows = await db.prepare('SELECT s.buyer_id FROM property_saves s LEFT JOIN buyer_event_preferences f ON f.user_id=s.buyer_id WHERE s.property_id=? AND (f.price_drops IS NULL OR f.price_drops=1)').bind(propertyId).all<{ buyer_id: string }>();
  const percent = Math.round((1 - newPrice / oldPrice) * 100);
  const at = new Date().toISOString();
  await addEventAlerts(db, rows.results.map(r => ({
    id: `drop:${r.buyer_id}:${propertyId}:${Math.round(newPrice)}`, userId: r.buyer_id, kind: 'priceDrops' as const, propertyId,
    title: 'Price drop on a saved property', at,
    body: `${title || 'A property you saved'} is now ${eventRupees(newPrice)}, down from ${eventRupees(oldPrice)}${percent >= 1 ? ` (${percent}% lower)` : ''}.`,
  })));
}

// Confirmed visits get a reminder about a day ahead and again about two hours ahead.
export async function sweepVisitReminders(db: Database, now = Date.now()) {
  await ensureBuyerEvents(db);
  const visits = await db.prepare(
    "SELECT v.id,v.payload,b.buyer_id FROM seller_records v JOIN buyer_enquiries b ON b.id=json_extract(v.payload,'$.enquiryId') WHERE v.kind='visit' AND json_extract(v.payload,'$.status')='Confirmed' ORDER BY v.updated DESC LIMIT 500",
  ).all<{ id: string; payload: string; buyer_id: string }>();
  const alerts: EventAlert[] = [];
  for (const v of visits.results) {
    let p: { scheduled?: string; propertyId?: string };
    try { p = JSON.parse(v.payload); } catch { continue; }
    const at = Date.parse(p.scheduled || '');
    if (!Number.isFinite(at) || !p.propertyId || at <= now || at - now > 24 * 3600000) continue;
    const soon = at - now <= 2 * 3600000;
    const property = await db.prepare("SELECT payload FROM seller_records WHERE id=? AND kind='property'").bind(p.propertyId).first<{ payload: string }>();
    let name = 'your property visit';
    try { if (property) name = String(JSON.parse(property.payload).title || name); } catch { /* keep the generic name */ }
    const when = new Date(at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
    alerts.push({
      id: `visit:${v.id}:${p.scheduled}:${soon ? 'soon' : 'day'}`, userId: v.buyer_id, kind: 'visits', propertyId: p.propertyId, at: new Date(now).toISOString(),
      title: soon ? 'Your site visit is in about 2 hours' : 'Site visit tomorrow',
      body: `${name} · ${when} (IST).`,
    });
  }
  // The 24-hour reminder is skipped when the 2-hour one is already due, and a user's switch for visit reminders is honoured at send time.
  await addEventAlerts(db, alerts.filter(a => a.id.endsWith(':soon') || !alerts.some(b => b.id === a.id.replace(/:day$/, ':soon'))));
}

// ---- Alerts shown in the app ----
export async function eventAlertsFor(db: Database, userId: string) {
  await ensureBuyerEvents(db);
  const rows = await db.prepare('SELECT id,kind,property_id,title,body,created FROM buyer_event_alerts WHERE user_id=? ORDER BY created DESC LIMIT 100').bind(userId).all<{ id: string; kind: string; property_id: string; title: string; body: string; created: string }>();
  return rows.results.map(a => ({ id: a.id, kind: a.kind, propertyId: a.property_id, title: a.title, body: a.body, at: a.created }));
}

// ---- Push delivery (same Expo service and retry rules as listing alerts) ----
type EventJob = { id: string; alert_id: string; token: string; ticket: string; attempts: number; user_id: string; kind: keyof typeof eventPrefColumn; property_id: string; title: string; body: string };
export async function drainEventPush(db: Database) {
  if (eventsDraining.has(db)) return;
  eventsDraining.add(db);
  try {
    const now = Date.now();
    const jobs = await db.prepare('SELECT j.*,a.user_id,a.kind,a.property_id,a.title,a.body FROM buyer_event_push_jobs j JOIN buyer_event_alerts a ON a.id=j.alert_id WHERE j.done=0 AND j.next_at<=? ORDER BY j.next_at LIMIT 20').bind(now).all<EventJob>();
    for (const job of jobs.results) {
      const claimed = await db.prepare('UPDATE buyer_event_push_jobs SET next_at=?,attempts=attempts+1 WHERE id=? AND done=0 AND next_at<=? RETURNING id').bind(now + 120000, job.id, now).first();
      if (!claimed) continue;
      const column = eventPrefColumn[job.kind] || 'saved_searches';
      const valid = await db.prepare(`SELECT d.token FROM buyer_push_devices d JOIN buyer_sessions s ON s.token_hash=d.session_hash AND s.expires>? LEFT JOIN buyer_event_preferences f ON f.user_id=d.user_id WHERE d.token=? AND d.user_id=? AND (f.${column} IS NULL OR f.${column}=1)`).bind(Date.now(), job.token, job.user_id).first();
      if (!valid) { await db.prepare('UPDATE buyer_event_push_jobs SET done=1 WHERE id=?').bind(job.id).run(); continue; }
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
          await db.batch([db.prepare('DELETE FROM buyer_event_push_jobs WHERE token=?').bind(job.token), db.prepare('DELETE FROM buyer_push_jobs WHERE token=?').bind(job.token), db.prepare('DELETE FROM buyer_push_devices WHERE token=?').bind(job.token)]);
        } else if (ticket.status === 'ok') {
          if (job.ticket) await db.prepare('UPDATE buyer_event_push_jobs SET done=1 WHERE id=?').bind(job.id).run();
          else if (ticket.id) await db.prepare('UPDATE buyer_event_push_jobs SET ticket=?,next_at=?,attempts=0 WHERE id=?').bind(ticket.id, Date.now() + 15 * 60000, job.id).run();
          else throw Error('Missing push ticket');
        } else throw Error('Push delivery failed');
      } catch {
        await db.prepare('UPDATE buyer_event_push_jobs SET next_at=?,done=? WHERE id=?').bind(Date.now() + Math.min(3600000, 30000 * 2 ** Math.min(job.attempts, 7)), job.attempts >= 12 ? 1 : 0, job.id).run();
      }
    }
  } finally { eventsDraining.delete(db); }
}
