import { DatabaseSync } from 'node:sqlite';

// File-backed storage for handler tests. Production uses PostgreSQL.
export function createHarness(filename, handler, outbound) {
  const connection = new DatabaseSync(filename);
  function prepare(sql, values = []) {
    return {
      bind: (...args) => prepare(sql, args),
      async first(column) {
        const row = connection.prepare(sql).get(...values);
        if (!row) return null;
        return column ? row[column] : { ...row };
      },
      async all() {
        const statement = connection.prepare(sql);
        const results = statement.columns().length ? statement.all(...values).map(row => ({ ...row })) : [];
        const changes = statement.columns().length ? 0 : Number(statement.run(...values).changes);
        return { success: true, results, meta: { changes } };
      },
      async run() { return this.all(); },
    };
  }
  // One SQLite connection allows one transaction at a time, so parallel batches take turns.
  let queue = Promise.resolve();
  const db = {
    prepare,
    batch(statements) {
      const result = queue.then(() => transaction(statements));
      queue = result.catch(() => undefined);
      return result;
    },
  };
  async function transaction(statements) {
      connection.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.all());
        connection.exec('COMMIT');
        return results;
      } catch (error) { connection.exec('ROLLBACK'); throw error; }
  }
  const exports = {};
  // In-memory stand-in for private file storage, plus a fixed test encryption key (32 bytes, base64).
  const files = new Map();
  const bucket = { put: async (key, bytes) => { files.set(key, new Uint8Array(bytes).slice().buffer); }, get: async key => files.has(key) ? { arrayBuffer: async () => files.get(key) } : null, delete: async key => { files.delete(key); } };
  const documentKey = Buffer.alloc(32, 7).toString('base64');
  // The handler source is repository-owned. Inject upstream stubs without changing global fetch.
  new Function('exports', 'fetch', handler)(exports, (request, options) => outbound(new Request(request, options)));
  return {
    db,
    bucket, documentKey,
    dispatchFetch: (url, options) => exports.default.fetch(new Request(url, options), { DB: db, BUCKET: bucket, DOCUMENT_KEY: documentKey }),
    dispose: async () => connection.close(),
  };
}
