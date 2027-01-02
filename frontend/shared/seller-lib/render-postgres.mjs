import pg from 'pg';

// Adapter for the small prepared-statement API used by the existing workspace handlers.
// Keep values parameterized; only the known SQLite syntax is translated.
export function postgresSql(source) {
  // The column may carry a table alias (v.payload) when a query joins two tables.
  let sql = source.replace(/json_extract\(((?:\w+\.)?payload),'\$\.published'\)=1/g, "($1::jsonb ->> 'published')='true'")
    .replace(/json_extract\(((?:\w+\.)?payload),'\$\.([a-zA-Z_]+)'\)/g, "($1::jsonb ->> '$2')");
  if (/^INSERT OR IGNORE INTO /i.test(sql)) sql = sql.replace(/^INSERT OR IGNORE INTO /i, 'INSERT INTO ') + ' ON CONFLICT DO NOTHING';
  let parameter = 0, quoted = false, result = '';
  for (let index = 0; index < sql.length; index++) {
    const char = sql[index];
    if (char === "'") {
      if (quoted && sql[index + 1] === "'") { result += "''"; index++; continue; }
      quoted = !quoted;
    }
    result += char === '?' && !quoted ? '$' + (++parameter) : char;
  }
  return result;
}

class Statement {
  constructor(database, sql, values = []) { this.database = database; this.sql = sql; this.values = values; }
  bind(...values) { return new Statement(this.database, this.sql, values); }
  async execute(client = this.database.pool) {
    const sql = postgresSql(this.sql);
    try { return await client.query(sql, this.values); }
    catch (error) {
      // A pooled connection to the remote database can go stale and be dropped. A read is safe to repeat once on a fresh connection; writes are never repeated.
      if (client === this.database.pool && /^\s*SELECT\b/i.test(sql) && /Connection terminated|ECONNRESET|connection timeout|EPIPE/i.test(String(error?.message || error))) return client.query(sql, this.values);
      throw error;
    }
  }
  async first(column) { const result = await this.execute(); const row = result.rows[0] ?? null; return column && row ? row[column] : row; }
  async all() { const result = await this.execute(); return { results: result.rows, success: true, meta: { changes: result.rowCount ?? 0 } }; }
  async run() { return this.all(); }
}

export class PostgresDatabase {
  constructor(pool) { this.pool = pool; }
  prepare(sql) { return new Statement(this, sql); }
  async batch(statements) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const results = [];
      for (const statement of statements) {
        const result = await statement.execute(client);
        results.push({ results: result.rows, success: true, meta: { changes: result.rowCount ?? 0 } });
      }
      await client.query('COMMIT'); return results;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
}

export class PostgresDocuments {
  constructor(pool) { this.pool = pool; }
  async put(key, bytes) {
    await this.pool.query('INSERT INTO seller_file_objects(key, data) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET data=excluded.data', [key, Buffer.from(bytes)]);
  }
  async get(key) {
    const result = await this.pool.query('SELECT data FROM seller_file_objects WHERE key=$1', [key]);
    if (!result.rows.length) return null;
    const bytes = result.rows[0].data;
    return { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }
  async delete(key) { await this.pool.query('DELETE FROM seller_file_objects WHERE key=$1', [key]); }
}

export function createPool(connectionString) {
  // The database is a long way off, so give a new connection longer, keep idle ones for ten minutes (reconnecting costs over a second), and keep live ones alive.
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 20000, idleTimeoutMillis: Number(process.env.SELLER_DB_IDLE_MS || 600000), keepAlive: true, keepAliveInitialDelayMillis: 5000 });
  pool.on('error', error => console.warn('Database connection dropped:', error.message));
  return pool;
}
