import { db, type SqlStatement } from '../../database/client.js';
import { nowIso, uuid } from '../../utils/id.js';
import type { Environment, EnvironmentVariable } from './environment.types.js';

interface EnvironmentRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

interface VariableRow {
  id: string;
  environment_id: string;
  key: string;
  value: string | null;
  is_secret: number;
}

/** A variable row as stored: secret values are null in SQLite. */
export type StoredVariable = Omit<EnvironmentVariable, 'value'> & {
  value: string | null;
};

const toEnvironment = (row: EnvironmentRow): Environment => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function listEnvironments(): Promise<Environment[]> {
  const rows = await db().query<EnvironmentRow>(
    'SELECT * FROM environments ORDER BY name COLLATE NOCASE',
  );
  return rows.map(toEnvironment);
}

export async function getEnvironment(id: string): Promise<Environment | null> {
  const rows = await db().query<EnvironmentRow>(
    'SELECT * FROM environments WHERE id = ?',
    [id],
  );
  return rows[0] ? toEnvironment(rows[0]) : null;
}

export async function createEnvironment(name: string): Promise<Environment> {
  const now = nowIso();
  const environment = { id: uuid(), name, createdAt: now, updatedAt: now };
  await db().run(
    'INSERT INTO environments (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    [environment.id, name, now, now],
  );
  return environment;
}

export async function renameEnvironment(id: string, name: string) {
  await db().run(
    'UPDATE environments SET name = ?, updated_at = ? WHERE id = ?',
    [name, nowIso(), id],
  );
}

/** Variables are removed by ON DELETE CASCADE. */
export async function deleteEnvironment(id: string): Promise<void> {
  await db().run('DELETE FROM environments WHERE id = ?', [id]);
}

export async function listStoredVariables(
  environmentId: string,
): Promise<StoredVariable[]> {
  const rows = await db().query<VariableRow>(
    'SELECT * FROM environment_variables WHERE environment_id = ? ORDER BY created_at, key',
    [environmentId],
  );
  return rows.map((row) => ({
    id: row.id,
    environmentId: row.environment_id,
    key: row.key,
    value: row.value,
    isSecret: row.is_secret === 1,
  }));
}

/**
 * Replaces all variables of an environment in one transaction.
 * Secret values must already be stripped (value = null).
 */
export async function replaceVariables(
  environmentId: string,
  variables: StoredVariable[],
): Promise<void> {
  const now = nowIso();
  const statements: SqlStatement[] = [
    {
      sql: 'DELETE FROM environment_variables WHERE environment_id = ?',
      params: [environmentId],
    },
    ...variables.map((variable) => ({
      sql: `INSERT INTO environment_variables
        (id, environment_id, key, value, is_secret, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [
        variable.id,
        environmentId,
        variable.key,
        variable.isSecret ? null : variable.value,
        variable.isSecret ? 1 : 0,
        now,
        now,
      ],
    })),
    {
      sql: 'UPDATE environments SET updated_at = ? WHERE id = ?',
      params: [now, environmentId],
    },
  ];
  await db().batch(statements);
}
