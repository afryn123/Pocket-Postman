import { beforeEach, describe, expect, test } from '@rstest/core';

import { db } from '../src/database/client.js';
import { listHistory } from '../src/features/history/history.repository.js';
import { parseCurl } from '../src/features/request/request.curl.js';
import { newDraft } from '../src/features/request/request.draft.js';
import {
  deleteRequest,
  duplicateRequest,
  loadRequest,
  prepareForSend,
  saveRequest,
  sendRequest,
} from '../src/features/request/request.service.js';
import { secretKeys } from '../src/lib/secure-storage.js';
import { type createMemorySecretStore, setupTestStorage } from './helpers.js';

let store: ReturnType<typeof createMemorySecretStore>;
beforeEach(async () => {
  ({ secretStore: store } = await setupTestStorage());
});

describe('imported request credentials', () => {
  test('save/load and duplicate preserve imported credentials without plaintext in SQLite', async () => {
    const draft = parseCurl(
      `curl 'https://example.com/users?api_key=url-secret' -H 'Authorization: Bearer bearer-secret' -H 'Cookie: session=cookie-secret' -H 'X-API-Key: header-secret' --json '{"password":"body-secret","name":"Ada"}'`,
    );
    const saved = await saveRequest(draft);
    const loaded = await loadRequest(saved.id);
    expect(loaded).toMatchObject({
      url: draft.url,
      headers: draft.headers,
      bodyText: draft.bodyText,
      auth: draft.auth,
    });
    const rows = await db().query('SELECT * FROM requests');
    for (const secret of [
      'url-secret',
      'bearer-secret',
      'cookie-secret',
      'header-secret',
      'body-secret',
    ]) {
      expect(JSON.stringify(rows)).not.toContain(secret);
      expect([...store.data.values()].join()).toContain(secret);
    }
    const copy = await duplicateRequest(saved.id);
    expect((await loadRequest(copy.id))?.headers).toEqual(draft.headers);
    await deleteRequest(saved.id);
    expect(store.data.has(secretKeys.requestAuth(saved.id))).toBe(false);
    expect((await loadRequest(copy.id))?.bodyText).toBe(draft.bodyText);
  });

  test('keeps multipart passwords, URL-encoded credentials and opaque text in secure storage', async () => {
    for (const command of [
      `curl 'https://example.com' --form-string 'password=field-secret'`,
      `curl 'https://example.com' -d 'password=form-secret'`,
      `curl 'https://example.com' -H 'Content-Type: text/plain' --data-raw 'opaque-secret'`,
    ]) {
      const draft = parseCurl(command);
      const saved = await saveRequest(draft);
      expect((await loadRequest(saved.id))?.bodyText).toBe(draft.bodyText);
      expect((await loadRequest(saved.id))?.bodyFields).toEqual(
        draft.bodyFields,
      );
    }
    expect(
      JSON.stringify(await db().query('SELECT * FROM requests')),
    ).not.toMatch(/field-secret|form-secret|opaque-secret/);
  });

  test('send history does not retain credentials from the URL or imported body', async () => {
    const draft = parseCurl(
      `curl 'https://example.com?token=url-secret' -b 'sid=cookie-secret' --json '{"password":"body-secret"}'`,
    );
    const prepared = await prepareForSend(draft, null);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    await sendRequest(draft, prepared.request, async () => ({
      status: 200,
      statusText: 'OK',
      headers: { forEach() {} },
      async text() {
        return '{}';
      },
    })).promise;
    const history = JSON.stringify(await listHistory());
    expect(history).not.toMatch(/url-secret|cookie-secret|body-secret/);
  });

  test('does not write a database row if secure storage fails', async () => {
    store.set = async () => {
      throw new Error('Secure storage unavailable');
    };
    await expect(
      saveRequest(parseCurl(`curl 'https://example.com' -b 'sid=secret'`)),
    ).rejects.toThrow('Secure storage unavailable');
    expect(await db().query('SELECT * FROM requests')).toEqual([]);
  });

  test('restores previous credentials if the database update fails', async () => {
    const saved = await saveRequest(
      parseCurl(`curl 'https://example.com' -u 'user:old-secret'`),
    );
    const previous = store.data.get(secretKeys.requestAuth(saved.id));
    const driver = db();
    const run = driver.run;
    driver.run = async () => {
      throw new Error('Database unavailable');
    };
    try {
      await expect(
        saveRequest({
          ...saved,
          auth: { ...saved.auth, basicPassword: 'new-secret' },
        }),
      ).rejects.toThrow('Database unavailable');
    } finally {
      driver.run = run;
    }
    expect(store.data.get(secretKeys.requestAuth(saved.id))).toBe(previous);
    expect((await loadRequest(saved.id))?.auth.basicPassword).toBe(
      'old-secret',
    );
  });

  test('clears encrypted fields when credentials are removed from a saved request', async () => {
    const saved = await saveRequest(
      parseCurl(`curl 'https://example.com' -b 'sid=old-secret'`),
    );
    await saveRequest({
      ...newDraft(),
      id: saved.id,
      name: 'Public',
      url: 'https://example.com',
    });
    expect(store.data.has(secretKeys.requestAuth(saved.id))).toBe(false);
    expect((await loadRequest(saved.id))?.headers).toEqual([]);
  });
});
