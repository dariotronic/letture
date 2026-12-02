import type { SQLiteDatabase } from 'expo-sqlite';

/** expo-sqlite sopra il SQLite incluso in Node, quanto basta per i test. */
export function nodeDb(): SQLiteDatabase {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const d = new DatabaseSync(':memory:');
  type P = (string | number | null)[];
  const db = {
    execAsync: async (sql: string) => d.exec(sql),
    runAsync: async (sql: string, ...p: P) => {
      const r = d.prepare(sql).run(...p);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getFirstAsync: async (sql: string, ...p: P) => d.prepare(sql).get(...p) ?? null,
    getAllAsync: async (sql: string, ...p: P) => d.prepare(sql).all(...p),
    withTransactionAsync: async (fn: () => Promise<void>) => {
      d.exec('BEGIN');
      try {
        await fn();
        d.exec('COMMIT');
      } catch (e) {
        d.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}
