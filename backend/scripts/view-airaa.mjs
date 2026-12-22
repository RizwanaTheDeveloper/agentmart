// Prints the saved Airaa conversations from the database.
//   node scripts/view-airaa.mjs              latest 50 exchanges
//   node scripts/view-airaa.mjs 200          latest 200
//   node scripts/view-airaa.mjs unanswered   questions Airaa could not answer, most asked first
import { readFileSync } from 'node:fs';
import pg from 'pg';

const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
const url = new URL(process.env.DATABASE_URL || env.DATABASE_URL);
// The app's tables live in the public schema: the ?schema= part of DATABASE_URL is only used by Prisma.
url.searchParams.delete('schema'); url.searchParams.delete('sslmode');
const client = new pg.Client({ connectionString: url.toString(), ssl: { rejectUnauthorized: false } });
await client.connect();
await client.query('SET search_path TO public');
const arg = process.argv[2] || '50';
try {
  const rows = arg === 'unanswered'
    ? (await client.query("SELECT message, COUNT(*)::int AS times, MAX(created_at) AS last_asked FROM airaa_messages WHERE answered=0 GROUP BY message ORDER BY times DESC, last_asked DESC LIMIT 100")).rows
    : (await client.query("SELECT created_at, role, lang, source, answered, listing_count, user_id, message, reply FROM airaa_messages ORDER BY created_at DESC LIMIT $1", [Math.min(Number(arg) || 50, 1000)])).rows;
  console.table(rows.map(r => ({ ...r, message: r.message?.slice(0, 60), reply: r.reply?.slice(0, 80) })));
  console.log(rows.length + ' row(s)');
} catch (e) {
  console.log(e.message.includes('airaa_messages') ? 'No Airaa data yet: the table is created when the first chat happens on the updated backend.' : e.message);
} finally { await client.end(); }
