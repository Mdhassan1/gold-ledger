import { DatabaseSync } from 'node:sqlite';

function createExecutor(raw) {
  return {
    async exec(sql) {
      raw.exec(sql);
    },
    async run(sql, params = []) {
      const result = raw.prepare(sql).run(...params);
      return {
        changes: result.changes ?? 0,
        lastInsertRowId: result.lastInsertRowid ?? 0,
      };
    },
    async get(sql, params = []) {
      const row = raw.prepare(sql).get(...params);
      return row ?? null;
    },
    async all(sql, params = []) {
      return raw.prepare(sql).all(...params);
    },
  };
}

export function createNodeAdapter(raw) {
  let queue = Promise.resolve();
  const base = createExecutor(raw);

  const enqueue = (task) => {
    const runTask = queue.then(task, task);
    queue = runTask.then(
      () => undefined,
      () => undefined,
    );
    return runTask;
  };

  return {
    path: ':memory:',
    exec: (sql) => enqueue(() => base.exec(sql)),
    run: (sql, params = []) => enqueue(() => base.run(sql, params)),
    get: (sql, params = []) => enqueue(() => base.get(sql, params)),
    all: (sql, params = []) => enqueue(() => base.all(sql, params)),
    withTransaction(work) {
      return enqueue(async () => {
        raw.exec('BEGIN IMMEDIATE;');
        try {
          const result = await work(base);
          raw.exec('COMMIT;');
          return result;
        } catch (error) {
          try {
            raw.exec('ROLLBACK;');
          } catch {
            // ignore rollback error
          }
          throw error;
        }
      });
    },
    async close() {
      raw.close();
    },
  };
}

export async function openMemoryDatabase() {
  const raw = new DatabaseSync(':memory:');
  const db = createNodeAdapter(raw);
  await db.exec('PRAGMA foreign_keys = ON;');
  return db;
}
