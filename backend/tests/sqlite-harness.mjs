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
  const db = {
    prepare,
    async batch(statements) {
      connection.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.all());
        connection.exec('COMMIT');
        return results;
      } catch (error) { connection.exec('ROLLBACK'); throw error; }
    },
  };
  const exports = {};
  // The handler source is repository-owned. Inject upstream stubs without changing global fetch.
  new Function('exports', 'fetch', handler)(exports, (request, options) => outbound(new Request(request, options)));
  return {
    db,
    dispatchFetch: (url, options) => exports.default.fetch(new Request(url, options), { DB: db }),
    dispose: async () => connection.close(),
  };
}
