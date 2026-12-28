import { readFile } from 'node:fs/promises';
import nextEnv from '../../frontend/seller/node_modules/@next/env/dist/index.js';
import { fileURLToPath } from 'node:url';
import { createPool } from '../../frontend/seller/lib/render-postgres.mjs';

nextEnv.loadEnvConfig(fileURLToPath(new URL('../../frontend/seller/', import.meta.url)), true);
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL to the PostgreSQL workspace database.');
const pool = createPool(process.env.DATABASE_URL);
try {
  await pool.query(await readFile(new URL('../../frontend/seller/lib/render-schema.sql', import.meta.url), 'utf8'));
  await pool.query(await readFile(new URL('./sql/billing.sql', import.meta.url), 'utf8'));
}
finally { await pool.end(); }
