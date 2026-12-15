import type { SqlDriver, SqlStatement } from './client.js';
import { SCHEMA_V1 } from './schema.js';

/**
 * Ordered list of migrations. To change the schema, append a new entry with
 * the next version number; never edit a migration that has shipped.
 */
export const MIGRATIONS: { version: number; statements: string[] }[] = [
  { version: 1, statements: SCHEMA_V1 },
];

export const LATEST_SCHEMA_VERSION =
  MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

export async function getSchemaVersion(driver: SqlDriver): Promise<number> {
  const rows = await driver.query<{ user_version: number }>(
    'PRAGMA user_version',
  );
  return Number(rows[0]?.user_version ?? 0);
}

/** Applies every migration newer than the stored `user_version`. */
export async function runMigrations(driver: SqlDriver): Promise<void> {
  // Foreign keys are also enabled by the native driver when it opens the
  // connection; this keeps the behavior explicit and covers the test driver.
  await driver.run('PRAGMA foreign_keys = ON');

  const current = await getSchemaVersion(driver);
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    const statements: SqlStatement[] = migration.statements.map((sql) => ({
      sql,
      params: [],
    }));
    statements.push({
      // PRAGMA does not accept bound parameters; the version is a trusted int.
      sql: `PRAGMA user_version = ${Math.trunc(migration.version)}`,
      params: [],
    });
    await driver.batch(statements);
  }
}
