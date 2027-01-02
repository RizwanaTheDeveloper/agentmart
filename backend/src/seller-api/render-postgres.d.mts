import type { Pool } from 'pg';
import type { Database, DocumentStore } from '../types';

export function postgresSql(source: string): string;
export class PostgresDatabase implements Database {
  constructor(pool: Pool);
  prepare(sql: string): ReturnType<Database['prepare']>;
  batch(statements: ReturnType<Database['prepare']>[]): ReturnType<Database['batch']>;
}
export class PostgresDocuments implements DocumentStore {
  constructor(pool: Pool);
  put(key: string, bytes: ArrayBuffer | Uint8Array): Promise<void>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}
export function createPool(connectionString: string): Pool;
