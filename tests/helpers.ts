import { DatabaseSync } from 'node:sqlite';

import { initDatabase, type SqlDriver } from '../src/database/client.js';
import { type SecretStore, setSecretStore } from '../src/lib/secure-storage.js';

/**
 * SqlDriver backed by Node's built-in SQLite. It mirrors the native
 * PocketDatabase module: foreign keys on, one transaction per batch.
 */
export function createNodeSqliteDriver(): SqlDriver {
  let database = open();

  function open() {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    return db;
  }

  return {
    async query<T>(sql: string, params: (string | number | null)[] = []) {
      return database.prepare(sql).all(...params) as T[];
    },
    async run(sql: string, params: (string | number | null)[] = []) {
      return Number(database.prepare(sql).run(...params).changes);
    },
    async batch(statements) {
      database.exec('BEGIN');
      try {
        for (const { sql, params } of statements) {
          database.prepare(sql).run(...params);
        }
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
    async reset() {
      database.close();
      database = open();
    },
  };
}

export function createMemorySecretStore(): SecretStore & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>();
  return {
    data,
    async get(key) {
      return data.get(key) ?? null;
    },
    async set(key, value) {
      data.set(key, value);
    },
    async remove(key) {
      data.delete(key);
    },
    async clear() {
      data.clear();
    },
  };
}

/** Fresh migrated database and secret store for one test. */
export async function setupTestStorage() {
  const driver = createNodeSqliteDriver();
  const secretStore = createMemorySecretStore();
  setSecretStore(secretStore);
  await initDatabase(driver);
  return { driver, secretStore };
}
