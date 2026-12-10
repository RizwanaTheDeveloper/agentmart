import { createPool, PostgresDatabase } from '../../frontend/seller/lib/render-postgres.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import nextEnv from '../../frontend/seller/node_modules/@next/env/dist/index.js';

nextEnv.loadEnvConfig(fileURLToPath(new URL('../../frontend/seller/', import.meta.url)), true);

// Stores the buyer sample properties as published records in the database (seller_records), so the
// buyer app reads them from the API like any seller listing. Safe to run repeatedly: existing rows are
// left alone, so edits made later are never overwritten.
// Run after setup with DATABASE_URL set; --sql only writes the SQL file.
const root = new URL('../', import.meta.url);
const repo = new URL('../../', import.meta.url);
const { listings } = await import(new URL('frontend/buyer/src/data/listings.ts', repo).href);

const workspaceId = 'buyer-samples';
const now = new Date().toISOString();
const q = value => `'${String(value).replaceAll("'", "''")}'`;

const rows = listings.map(item => {
  const payload = {
    title: item.title, type: item.type, purpose: item.purpose, price: item.price, area: item.area, unit: item.unit,
    city: item.city, village: item.locality, facing: item.facing, description: item.description, highlights: item.highlights,
    ...(item.bedrooms !== undefined ? { bedrooms: item.bedrooms } : {}),
    seller: 'AgentMart sample', status: 'Draft', published: 0, views: 0,
  };
  return `INSERT OR IGNORE INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(${q(item.id)},${q(workspaceId)},'property',${q(JSON.stringify(payload))},1,${q(now)},${q(now)});`;
});

const sql = [
  `INSERT OR IGNORE INTO seller_workspaces(id,name,created) VALUES(${q(workspaceId)},'AgentMart sample listings',${q(now)});`,
  ...rows,
].join('\n') + '\n';

const outDir = new URL('.seed/', root);
mkdirSync(outDir, { recursive: true });
const file = fileURLToPath(new URL('sample-listings.sql', outDir));
writeFileSync(file, sql);
console.log(`Prepared ${rows.length} sample properties in ${file}`);
if (process.argv.includes('--sql')) process.exit(0);

if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required.');
const pool = createPool(process.env.DATABASE_URL);
try {
  const db = new PostgresDatabase(pool);
  // Drop each statement's trailing ';' so the PostgreSQL translation can append ON CONFLICT DO NOTHING.
  await db.batch(sql.split('\n').filter(Boolean).map(statement => db.prepare(statement.replace(/;\s*$/, ''))));
} finally { await pool.end(); }
