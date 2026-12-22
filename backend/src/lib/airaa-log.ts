import type { Database } from '../types';

// Every Airaa exchange is kept in the airaa_messages table, so the team can see what people ask, what Airaa answered,
// and which questions it could not answer. user_id is the signed-in buyer when there is one, otherwise empty.
const schema = [
  'CREATE TABLE IF NOT EXISTS airaa_messages (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL, lang TEXT NOT NULL, message TEXT NOT NULL, reply TEXT NOT NULL, source TEXT NOT NULL, answered INTEGER NOT NULL DEFAULT 1, listing_count INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS airaa_messages_created ON airaa_messages(created_at)',
  'CREATE INDEX IF NOT EXISTS airaa_messages_user ON airaa_messages(user_id,created_at)',
];
const ready = new WeakMap<Database, Promise<void>>();
function ensure(db: Database) {
  let p = ready.get(db);
  if (!p) { p = db.batch(schema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { ready.delete(db); throw error; }); ready.set(db, p); }
  return p;
}

export type AiraaEntry = { userId?: string; role: string; lang: string; message: string; reply: string; source: 'rules' | 'ai' | 'fallback'; answered: boolean; listings: number };

// Never throws: a logging problem must not stop Airaa from answering.
export async function recordAiraa(db: Database, e: AiraaEntry) {
  try {
    await ensure(db);
    await db.prepare('INSERT INTO airaa_messages(id,created_at,user_id,role,lang,message,reply,source,answered,listing_count) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), new Date().toISOString(), e.userId || '', e.role, e.lang, e.message.slice(0, 500), e.reply.slice(0, 4000), e.source, e.answered ? 1 : 0, e.listings).run();
  } catch { /* logging is best effort */ }
}
