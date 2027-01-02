import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createPool } from '../src/seller-api/render-postgres.mjs';

try { process.loadEnvFile(new URL("../.env", import.meta.url)); } catch {}
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL to the PostgreSQL workspace database.');
const pool = createPool(process.env.DATABASE_URL);
try { await pool.query(await readFile(new URL('../src/seller-api/render-schema.sql', import.meta.url), 'utf8')); }
finally { await pool.end(); }
