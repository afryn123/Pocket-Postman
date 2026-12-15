import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, test } from '@rstest/core';

import { createNativeDriver } from '../src/database/client.js';
import { runMigrations } from '../src/database/migrations.js';
import { NativeModuleMissingError } from '../src/lib/native-modules.js';
import { createNativeSecretStore } from '../src/lib/secure-storage.js';

/**
 * Fake native modules that follow the same JSON-string protocol as the
 * Kotlin (android/) and Objective-C (ios/) implementations.
 */
function installFakeNativeModules() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const run = (sql: string, params: (string | number | null)[]) => {
    const statement = db.prepare(sql);
    return statement.columns().length > 0
      ? { rows: statement.all(...params) }
      : { changes: Number(statement.run(...params).changes) };
  };
  const reply = (cb: (json: string) => void, fn: () => object) => {
    try {
      cb(JSON.stringify(fn()));
    } catch (error) {
      cb(JSON.stringify({ error: (error as Error).message }));
    }
  };
  const secrets = new Map<string, string>();
  (globalThis as { NativeModules?: unknown }).NativeModules = {
    PocketDatabase: {
      execute: (sql: string, paramsJson: string, cb: (json: string) => void) =>
        reply(cb, () => run(sql, JSON.parse(paramsJson))),
      executeBatch: (json: string, cb: (json: string) => void) =>
        reply(cb, () => {
          db.exec('BEGIN');
          try {
            for (const s of JSON.parse(json)) run(s.sql, s.params);
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
          return {};
        }),
      deleteDatabase: (cb: (json: string) => void) => reply(cb, () => ({})),
    },
    PocketSecureStorage: {
      setItem: (k: string, v: string, cb: (json: string) => void) =>
        reply(cb, () => {
          secrets.set(k, v);
          return { value: null };
        }),
      getItem: (k: string, cb: (json: string) => void) =>
        reply(cb, () => ({ value: secrets.get(k) ?? null })),
      removeItem: (k: string, cb: (json: string) => void) =>
        reply(cb, () => {
          secrets.delete(k);
          return { value: null };
        }),
      clear: (cb: (json: string) => void) =>
        reply(cb, () => {
          secrets.clear();
          return { value: null };
        }),
    },
  };
}

afterEach(() => {
  delete (globalThis as { NativeModules?: unknown }).NativeModules;
});

describe('native module protocol', () => {
  test('driver round-trips params, rows, changes and batch rollback', async () => {
    installFakeNativeModules();
    const driver = createNativeDriver();
    await runMigrations(driver);
    expect(
      await driver.run('INSERT INTO settings (key, value) VALUES (?, ?)', [
        'k',
        'v',
      ]),
    ).toBe(1);
    expect(
      await driver.query('SELECT value FROM settings WHERE key = ?', ['k']),
    ).toEqual([{ value: 'v' }]);
    await expect(
      driver.batch([
        {
          sql: 'INSERT INTO settings (key, value) VALUES (?, ?)',
          params: ['a', '1'],
        },
        {
          sql: 'INSERT INTO settings (key, value) VALUES (?, ?)',
          params: ['k', 'dup'],
        },
      ]),
    ).rejects.toThrow(/Database error/);
    expect(await driver.query('SELECT key FROM settings ORDER BY key')).toEqual(
      [{ key: 'k' }],
    );
  });

  test('secure storage returns values and null for missing keys', async () => {
    installFakeNativeModules();
    const store = createNativeSecretStore();
    await store.set('a', 'secret');
    expect(await store.get('a')).toBe('secret');
    await store.remove('a');
    expect(await store.get('a')).toBeNull();
  });

  test('missing native modules produce a clear error', () => {
    expect(() => createNativeDriver()).toThrow(NativeModuleMissingError);
  });
});
