import type { Database } from '../types';

// Every Airaa exchange is kept in the airaa_messages table, so the team can see what people ask, what Airaa answered,
// and which questions it could not answer. user_id is the signed-in buyer when there is one, otherwise empty.
const schema = [
  'CREATE TABLE IF NOT EXISTS airaa_messages (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL, lang TEXT NOT NULL, message TEXT NOT NULL, reply TEXT NOT NULL, source TEXT NOT NULL, answered INTEGER NOT NULL DEFAULT 1, listing_count INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS airaa_messages_created ON airaa_messages(created_at)',
  'CREATE INDEX IF NOT EXISTS airaa_messages_user ON airaa_messages(user_id,created_at)',
  // A whole conversation, saved when the person clears it on their device. status is 'deleted' for every row written here.
  'CREATE TABLE IF NOT EXISTS airaa_chats (id TEXT PRIMARY KEY, deleted_at TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'deleted\', message_count INTEGER NOT NULL, messages TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS airaa_chats_user ON airaa_chats(user_id,deleted_at)',
];
const ready = new WeakMap<Database, Promise<void>>();
function ensure(db: Database) {
  let p = ready.get(db);
  if (!p) { p = db.batch(schema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { ready.delete(db); throw error; }); ready.set(db, p); }
  return p;
}

// Deleting an account removes everything Airaa kept for that person.
export async function forgetAiraa(db: Database, userId: string) {
  if (!userId) return;
  await ensure(db);
  await db.batch([db.prepare('DELETE FROM airaa_messages WHERE user_id=?').bind(userId), db.prepare('DELETE FROM airaa_chats WHERE user_id=?').bind(userId)]);
}

export type AiraaEntry = { userId?: string; role: string; lang: string; message: string; reply: string; source: 'rules' | 'ai' | 'fallback'; answered: boolean; listings: number };

export type AiraaDeletedChat = { userId?: string; role: string; messages: { from: string; text: string }[] };

// Saves a conversation the person has cleared, with status 'deleted'. Returns false when there was nothing to save.
// Unlike recordAiraa this one throws on a database error, so the caller can report that the chat was not saved.
export async function recordDeletedAiraaChat(db: Database, e: AiraaDeletedChat): Promise<boolean> {
  const messages = e.messages
    .filter(m => (m.from === 'user' || m.from === 'bot') && typeof m.text === 'string' && m.text.trim())
    .slice(-200)
    .map(m => ({ from: m.from, text: m.text.slice(0, 1000) }));
  if (!messages.length) return false;
  await ensure(db);
  await db.prepare('INSERT INTO airaa_chats(id,deleted_at,user_id,role,status,message_count,messages) VALUES(?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), new Date().toISOString(), e.userId || '', e.role, 'deleted', messages.length, JSON.stringify(messages)).run();
  return true;
}

// Never throws: a logging problem must not stop Airaa from answering.
export async function recordAiraa(db: Database, e: AiraaEntry) {
  try {
    await ensure(db);
    await db.prepare('INSERT INTO airaa_messages(id,created_at,user_id,role,lang,message,reply,source,answered,listing_count) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), new Date().toISOString(), e.userId || '', e.role, e.lang, e.message.slice(0, 500), e.reply.slice(0, 4000), e.source, e.answered ? 1 : 0, e.listings).run();
  } catch { /* logging is best effort */ }
}
