import * as SQLite from 'expo-sqlite';
import { setDatabase, hasDatabase, getDatabase } from './connection';
import { migrate } from './migrations';

const DB_NAME = 'goldledger.db';

function wrapSqlite(nativeDb) {
  let queue = Promise.resolve();

  const enqueue = (task) => {
    const next = queue.then(task, task);
    queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const rawExecutor = {
    exec: (sql) => nativeDb.execAsync(sql),
    run: async (sql, params = []) => {
      const result = await nativeDb.runAsync(sql, params);
      return {
        changes: result?.changes ?? 0,
        lastInsertRowId: result?.lastInsertRowId ?? 0,
      };
    },
    get: async (sql, params = []) => {
      const row = await nativeDb.getFirstAsync(sql, params);
      return row ?? null;
    },
    all: (sql, params = []) => nativeDb.getAllAsync(sql, params),
  };

  return {
    path: nativeDb.databasePath || DB_NAME,
    exec: (sql) => enqueue(() => rawExecutor.exec(sql)),
    run: (sql, params = []) => enqueue(() => rawExecutor.run(sql, params)),
    get: (sql, params = []) => enqueue(() => rawExecutor.get(sql, params)),
    all: (sql, params = []) => enqueue(() => rawExecutor.all(sql, params)),
    withTransaction(work) {
      return enqueue(async () => {
        await nativeDb.execAsync('BEGIN IMMEDIATE;');
        try {
          const result = await work(rawExecutor);
          await nativeDb.execAsync('COMMIT;');
          return result;
        } catch (error) {
          try {
            await nativeDb.execAsync('ROLLBACK;');
          } catch {
            // ignore rollback errors
          }
          throw error;
        }
      });
    },
    close: () => nativeDb.closeAsync(),
  };
}

let initPromise = null;

export async function openAppDatabase() {
  if (hasDatabase()) {
    return getDatabase();
  }
  if (!initPromise) {
    initPromise = (async () => {
      const nativeDb = await SQLite.openDatabaseAsync(DB_NAME);
      const db = wrapSqlite(nativeDb);
      await db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      setDatabase(db);
      return db;
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}
