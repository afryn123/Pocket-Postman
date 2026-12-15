import { beforeEach, describe, expect, test } from '@rstest/core';

import { db, resetDatabase } from '../src/database/client.js';
import {
  getSchemaVersion,
  LATEST_SCHEMA_VERSION,
  runMigrations,
} from '../src/database/migrations.js';
import {
  createCollection,
  listCollections,
  renameCollection,
} from '../src/features/collections/collection.repository.js';
import {
  createEnvironment,
  listEnvironments,
  listStoredVariables,
} from '../src/features/environments/environment.repository.js';
import {
  deleteEnvironment,
  loadVariableContext,
  loadVariables,
  saveVariables,
} from '../src/features/environments/environment.service.js';
import {
  addHistoryEntry,
  clearHistory,
  deleteHistoryEntry,
  listHistory,
  listHistoryMethods,
} from '../src/features/history/history.repository.js';
import {
  HISTORY_LIMIT,
  REDACTED,
} from '../src/features/history/history.types.js';
import {
  newDraft,
  newKeyValue,
} from '../src/features/request/request.draft.js';
import {
  getRequest,
  listRequests,
  moveRequest,
} from '../src/features/request/request.repository.js';
import {
  deleteCollection,
  deleteRequest,
  duplicateRequest,
  loadRequest,
  prepareForSend,
  saveRequest,
  sendRequest,
} from '../src/features/request/request.service.js';
import { EMPTY_AUTH } from '../src/features/request/request.types.js';
import {
  getSetting,
  SETTING_KEYS,
  setSetting,
} from '../src/features/settings/settings.repository.js';
import type { FetchLike } from '../src/lib/http.js';
import { type createMemorySecretStore, setupTestStorage } from './helpers.js';

let secretStore: ReturnType<typeof createMemorySecretStore>;

beforeEach(async () => {
  ({ secretStore } = await setupTestStorage());
});

describe('initialization and migrations', () => {
  test('creates all tables at the latest schema version', async () => {
    expect(await getSchemaVersion(db())).toBe(LATEST_SCHEMA_VERSION);
    const tables = await db().query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual([
      'collections',
      'environment_variables',
      'environments',
      'request_history',
      'requests',
      'settings',
    ]);
  });

  test('migrations are idempotent', async () => {
    await runMigrations(db());
    expect(await getSchemaVersion(db())).toBe(LATEST_SCHEMA_VERSION);
  });

  test('foreign keys are enforced', async () => {
    await expect(
      db().run(
        "INSERT INTO environment_variables (id, environment_id, key, created_at, updated_at) VALUES ('v', 'missing', 'k', 'now', 'now')",
      ),
    ).rejects.toThrow();
  });

  test('a failed batch is rolled back', async () => {
    await expect(
      db().batch([
        {
          sql: "INSERT INTO settings (key, value) VALUES ('a', '1')",
          params: [],
        },
        { sql: 'INSERT INTO nope VALUES (1)', params: [] },
      ]),
    ).rejects.toThrow();
    expect(await getSetting('theme')).toBeNull();
    expect(await db().query('SELECT * FROM settings')).toEqual([]);
  });

  test('reset deletes all data and re-migrates', async () => {
    await createCollection('Temp');
    await resetDatabase();
    expect(await listCollections()).toEqual([]);
    expect(await getSchemaVersion(db())).toBe(LATEST_SCHEMA_VERSION);
  });
});

describe('requests', () => {
  test('save and load round-trips the full configuration', async () => {
    const saved = await saveRequest({
      ...newDraft(),
      name: 'Create user',
      method: 'PROPFIND',
      url: '{{base_url}}/users',
      headers: [newKeyValue('Accept', 'application/json')],
      queryParams: [{ ...newKeyValue('debug', '1'), enabled: false }],
      bodyType: 'form-urlencoded',
      bodyFields: [newKeyValue('name', 'Ada')],
      timeoutMs: 12_000,
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 'plain-secret' },
    });

    const loaded = await loadRequest(saved.id);
    expect(loaded?.method).toBe('PROPFIND');
    expect(loaded?.queryParams[0]?.enabled).toBe(false);
    expect(loaded?.bodyFields[0]?.value).toBe('Ada');
    expect(loaded?.timeoutMs).toBe(12_000);
    expect(loaded?.auth.bearerToken).toBe('plain-secret');

    // The secret is in secure storage, not SQLite.
    const rows = await db().query<{ auth_config: string }>(
      'SELECT auth_config FROM requests',
    );
    expect(rows[0]?.auth_config).not.toContain('plain-secret');
    expect([...secretStore.data.values()].join()).toContain('plain-secret');
  });

  test('update keeps the id; duplicate creates a copy with secrets', async () => {
    const saved = await saveRequest({
      ...newDraft(),
      name: 'A',
      auth: { ...EMPTY_AUTH, type: 'apikey', apiKeyValue: 'k' },
    });
    await saveRequest({ ...saved, name: 'A2' });
    expect((await getRequest(saved.id))?.name).toBe('A2');

    const copy = await duplicateRequest(saved.id);
    expect(copy.id).not.toBe(saved.id);
    expect(copy.name).toBe('A2 copy');
    expect((await loadRequest(copy.id))?.auth.apiKeyValue).toBe('k');
  });

  test('delete removes the request and its secrets but keeps history', async () => {
    const saved = await saveRequest({
      ...newDraft(),
      name: 'X',
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 'tok' },
    });
    await addHistoryEntry(historyEntry({ requestId: saved.id }));
    await deleteRequest(saved.id);
    expect(await getRequest(saved.id)).toBeNull();
    expect(secretStore.data.size).toBe(0);
    const history = await listHistory();
    expect(history).toHaveLength(1);
    expect(history[0]?.requestId).toBeNull();
  });

  test('rejects empty names', async () => {
    await expect(saveRequest({ ...newDraft(), name: '  ' })).rejects.toThrow(
      /name is required/,
    );
  });
});

describe('collections', () => {
  test('create, rename, move requests, and delete with cascade', async () => {
    const api = await createCollection('API');
    const other = await createCollection('Other');
    await renameCollection(api.id, 'Public API');
    expect((await listCollections()).map((c) => c.name)).toEqual([
      'Other',
      'Public API',
    ]);

    const request = await saveRequest({
      ...newDraft(),
      name: 'R',
      collectionId: api.id,
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 't' },
    });
    await moveRequest(request.id, other.id);
    expect((await getRequest(request.id))?.collectionId).toBe(other.id);
    await moveRequest(request.id, null);
    expect((await getRequest(request.id))?.collectionId).toBeNull();

    await moveRequest(request.id, api.id);
    await deleteCollection(api.id);
    expect(await listRequests()).toEqual([]);
    expect(secretStore.data.size).toBe(0);
  });

  test('saving into a deleted collection falls back to unsorted', async () => {
    const gone = await createCollection('Gone');
    await deleteCollection(gone.id);
    const saved = await saveRequest({
      ...newDraft(),
      name: 'R',
      collectionId: gone.id,
    });
    expect(saved.collectionId).toBeNull();
  });
});

describe('environments', () => {
  test('secret variables are stored in secure storage only', async () => {
    const env = await createEnvironment('Staging');
    await saveVariables(env.id, [
      {
        id: 'v1',
        environmentId: env.id,
        key: 'base_url',
        value: 'https://staging.example.com',
        isSecret: false,
      },
      {
        id: 'v2',
        environmentId: env.id,
        key: 'token',
        value: 'top-secret',
        isSecret: true,
      },
    ]);

    const stored = await listStoredVariables(env.id);
    expect(stored.find((v) => v.key === 'token')?.value).toBeNull();
    expect(stored.find((v) => v.key === 'base_url')?.value).toBe(
      'https://staging.example.com',
    );

    const loaded = await loadVariables(env.id);
    expect(loaded.find((v) => v.key === 'token')?.value).toBe('top-secret');

    const context = await loadVariableContext(env.id);
    expect(context.values.token).toBe('top-secret');
    expect(context.secretValues).toEqual(['top-secret']);
  });

  test('unique keys per environment are enforced', async () => {
    const env = await createEnvironment('Dev');
    await expect(
      saveVariables(env.id, [
        {
          id: 'a',
          environmentId: env.id,
          key: 'k',
          value: '1',
          isSecret: false,
        },
        {
          id: 'b',
          environmentId: env.id,
          key: 'k',
          value: '2',
          isSecret: false,
        },
      ]),
    ).rejects.toThrow(/more than once/);
    await expect(
      db().batch([
        {
          sql: "INSERT INTO environment_variables (id, environment_id, key, created_at, updated_at) VALUES ('x', ?, 'dup', 'n', 'n')",
          params: [env.id],
        },
        {
          sql: "INSERT INTO environment_variables (id, environment_id, key, created_at, updated_at) VALUES ('y', ?, 'dup', 'n', 'n')",
          params: [env.id],
        },
      ]),
    ).rejects.toThrow();
  });

  test('removing a secret variable or environment deletes its secret', async () => {
    const env = await createEnvironment('Prod');
    await saveVariables(env.id, [
      {
        id: 's',
        environmentId: env.id,
        key: 'token',
        value: 'x',
        isSecret: true,
      },
    ]);
    expect(secretStore.data.size).toBe(1);
    await saveVariables(env.id, []);
    expect(secretStore.data.size).toBe(0);

    await saveVariables(env.id, [
      {
        id: 's2',
        environmentId: env.id,
        key: 'token',
        value: 'y',
        isSecret: true,
      },
    ]);
    await deleteEnvironment(env.id);
    expect(await listEnvironments()).toEqual([]);
    expect(secretStore.data.size).toBe(0);
  });

  test('active environment is stored in settings', async () => {
    const env = await createEnvironment('Dev');
    await setSetting(SETTING_KEYS.activeEnvironmentId, env.id);
    expect(await getSetting(SETTING_KEYS.activeEnvironmentId)).toBe(env.id);
    await setSetting(SETTING_KEYS.activeEnvironmentId, null);
    expect(await getSetting(SETTING_KEYS.activeEnvironmentId)).toBeNull();
  });
});

function historyEntry(
  patch: Partial<Parameters<typeof addHistoryEntry>[0]> = {},
) {
  return {
    id: crypto.randomUUID(),
    requestId: null,
    method: 'GET',
    url: 'https://x.io',
    snapshot: null,
    statusCode: 200,
    durationMs: 10,
    responseSize: 5,
    errorMessage: null,
    executedAt: new Date().toISOString(),
    ...patch,
  };
}

describe('history', () => {
  test('search, filter by method, delete and clear', async () => {
    await addHistoryEntry(
      historyEntry({
        method: 'GET',
        url: 'https://a.io/users',
        executedAt: '2026-01-01T00:00:00.000Z',
      }),
    );
    await addHistoryEntry(
      historyEntry({
        method: 'POST',
        url: 'https://b.io/orders',
        executedAt: '2026-01-02T00:00:00.000Z',
      }),
    );

    expect((await listHistory()).map((e) => e.method)).toEqual(['POST', 'GET']);
    expect(await listHistory({ search: 'users' })).toHaveLength(1);
    expect(await listHistory({ search: '%' })).toHaveLength(0);
    expect(await listHistory({ method: 'POST' })).toHaveLength(1);
    expect(await listHistoryMethods()).toEqual(['GET', 'POST']);

    const [first] = await listHistory();
    await deleteHistoryEntry(first?.id ?? '');
    expect(await listHistory()).toHaveLength(1);
    await clearHistory();
    expect(await listHistory()).toEqual([]);
  });

  test(`keeps only the latest ${HISTORY_LIMIT} entries`, async () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      await addHistoryEntry(
        historyEntry({
          url: `https://x.io/${i}`,
          executedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
        }),
      );
    }
    const rows = await db().query<{ count: number }>(
      'SELECT COUNT(*) AS count FROM request_history',
    );
    expect(rows[0]?.count).toBe(HISTORY_LIMIT);
    const latest = await listHistory();
    expect(latest[0]?.url).toBe(`https://x.io/${HISTORY_LIMIT + 4}`);
  });

  test('sending a request records a sanitized history entry', async () => {
    const env = await createEnvironment('Dev');
    await saveVariables(env.id, [
      {
        id: 'v1',
        environmentId: env.id,
        key: 'base_url',
        value: 'https://api.example.com',
        isSecret: false,
      },
      {
        id: 'v2',
        environmentId: env.id,
        key: 'token',
        value: 'very-secret-token',
        isSecret: true,
      },
    ]);
    const draft = {
      ...newDraft(),
      url: '{{base_url}}/me',
      queryParams: [newKeyValue('sig', '{{token}}')],
      auth: {
        ...EMPTY_AUTH,
        type: 'bearer' as const,
        bearerToken: '{{token}}',
      },
    };
    const prepared = await prepareForSend(draft, env.id);
    if (!prepared.ok) throw new Error(prepared.errors.join());

    let sentAuth = '';
    const fetchImpl: FetchLike = async (_url, init) => {
      sentAuth = init.headers.find(([k]) => k === 'Authorization')?.[1] ?? '';
      return {
        status: 200,
        statusText: 'OK',
        headers: { forEach: () => {} },
        text: async () => '{"secret":"response"}',
      };
    };
    const outcome = await sendRequest(draft, prepared.request, fetchImpl)
      .promise;
    expect(outcome.ok).toBe(true);
    expect(sentAuth).toBe('Bearer very-secret-token');

    const [entry] = await listHistory();
    expect(entry?.url).toBe(`https://api.example.com/me?sig=${REDACTED}`);
    expect(entry?.statusCode).toBe(200);
    expect(entry?.snapshot?.auth.bearerToken).toBe('{{token}}');
    const raw = await db().query<{ request_snapshot: string }>(
      'SELECT request_snapshot FROM request_history',
    );
    expect(raw[0]?.request_snapshot).not.toContain('very-secret-token');
    expect(raw[0]?.request_snapshot).not.toContain('response');
  });

  test('failed requests are recorded with a redacted error', async () => {
    const draft = {
      ...newDraft(),
      url: 'https://x.io',
      auth: {
        ...EMPTY_AUTH,
        type: 'bearer' as const,
        bearerToken: 'leaky-token',
      },
    };
    const prepared = await prepareForSend(draft, null);
    if (!prepared.ok) throw new Error(prepared.errors.join());
    const fetchImpl: FetchLike = async () => {
      throw new Error('Unable to resolve host; header was Bearer leaky-token');
    };
    const outcome = await sendRequest(draft, prepared.request, fetchImpl)
      .promise;
    expect(!outcome.ok && outcome.error.kind).toBe('network');
    const [entry] = await listHistory();
    expect(entry?.statusCode).toBeNull();
    expect(entry?.errorMessage).toContain(REDACTED);
    expect(entry?.errorMessage).not.toContain('leaky-token');
  });
});
