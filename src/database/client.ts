import {
  callNativeJson,
  getNativeModule,
  type JsonCallback,
  type NativeSqlResult,
  type SqlStatement,
  type SqlValue,
} from '../lib/native-modules.js';
import { errorMessage } from '../utils/format.js';
import { runMigrations } from './migrations.js';

export type { SqlStatement, SqlValue };

/**
 * Minimal SQL driver. The app uses the native PocketDatabase module; tests use
 * Node's built-in SQLite through the same interface.
 */
export interface SqlDriver {
  query<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  run(sql: string, params?: SqlValue[]): Promise<number>;
  /** Executes all statements atomically in one transaction. */
  batch(statements: SqlStatement[]): Promise<void>;
  /** Removes every stored row by recreating the database. */
  reset(): Promise<void>;
}

export function createNativeDriver(): SqlDriver {
  const native = getNativeModule('PocketDatabase');
  const call = async (invoke: (cb: JsonCallback) => void) => {
    try {
      return await callNativeJson<NativeSqlResult>(invoke);
    } catch (error) {
      throw new Error(`Database error: ${errorMessage(error)}`);
    }
  };
  return {
    async query<T>(sql: string, params: SqlValue[] = []) {
      const result = await call((cb) =>
        native.execute(sql, JSON.stringify(params), cb),
      );
      return (result.rows ?? []) as T[];
    },
    async run(sql: string, params: SqlValue[] = []) {
      const result = await call((cb) =>
        native.execute(sql, JSON.stringify(params), cb),
      );
      return result.changes ?? 0;
    },
    async batch(statements: SqlStatement[]) {
      if (statements.length === 0) return;
      await call((cb) => native.executeBatch(JSON.stringify(statements), cb));
    },
    async reset() {
      await call((cb) => native.deleteDatabase(cb));
    },
  };
}

let driver: SqlDriver | null = null;

export function db(): SqlDriver {
  if (!driver) throw new Error('Database has not been initialized.');
  return driver;
}

/** Opens the database and applies pending migrations. Call once at startup. */
export async function initDatabase(
  sqlDriver: SqlDriver = createNativeDriver(),
): Promise<void> {
  await runMigrations(sqlDriver);
  driver = sqlDriver;
}

/** Deletes all stored data and recreates an empty, migrated database. */
export async function resetDatabase(): Promise<void> {
  const current = db();
  await current.reset();
  await runMigrations(current);
}
