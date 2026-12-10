import { readFile } from 'node:fs/promises';
import { createPool } from '../lib/render-postgres.mjs';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd());

if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required for Seller Studio.');
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw Error('SESSION_SECRET must contain at least 32 characters.');
const authUrl = new URL(process.env.AUTH_API_URL || '');
if (authUrl.protocol !== 'https:' && !(authUrl.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(authUrl.hostname))) throw Error('AUTH_API_URL must use HTTPS, except for a local test service.');
const documentKey = Buffer.from(process.env.DOCUMENT_KEY || '', 'base64');
if (documentKey.length !== 32) throw Error('DOCUMENT_KEY must be a base64-encoded 32-byte key.');

const pool = createPool(process.env.DATABASE_URL);
try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(174362801)');
    await client.query(await readFile(new URL('../lib/render-schema.sql', import.meta.url), 'utf8'));
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
} finally { await pool.end(); }

process.env.AGENTMART_RUNTIME = 'render';
const { default: next } = await import('next');
const port = Number(process.env.PORT || 3000);
const app = next({ dev: false, hostname: '0.0.0.0', port });
await app.prepare();
const { createServer } = await import('node:http');
const server = createServer(app.getRequestHandler());
server.listen(port, '0.0.0.0', () => console.log(`Seller Studio listening on port ${port}`));
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => process.exit(0)));
