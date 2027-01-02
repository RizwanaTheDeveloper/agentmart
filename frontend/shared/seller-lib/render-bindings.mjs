import { createPool, PostgresDatabase, PostgresDocuments } from './render-postgres.mjs';

// Server environment for the Node.js application and PostgreSQL storage.
const pool = process.env.DATABASE_URL ? createPool(process.env.DATABASE_URL) : undefined;
export const env = {
  ...process.env,
  APP_RUNTIME: 'render',
  BUYER_ORIGINS: process.env.BUYER_ORIGINS,
  DB: pool ? new PostgresDatabase(pool) : undefined,
  BUCKET: pool ? new PostgresDocuments(pool) : undefined,
};
