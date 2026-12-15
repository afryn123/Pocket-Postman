import { describe, expect, test } from '@rstest/core';

import {
  redactJsonSecrets,
  redactText,
  redactUrl,
  sanitizeDraft,
} from '../src/features/history/history.sanitize.js';
import { REDACTED } from '../src/features/history/history.types.js';
import {
  newDraft,
  newKeyValue,
} from '../src/features/request/request.draft.js';
import { EMPTY_AUTH } from '../src/features/request/request.types.js';

describe('redaction', () => {
  test('redacts known secrets, including URL-encoded forms', () => {
    expect(redactText('token=a b c and a%20b%20c', ['a b c'])).toBe(
      `token=${REDACTED} and ${REDACTED}`,
    );
  });

  test('redacts sensitive query parameter values', () => {
    expect(
      redactUrl('https://x.io/p?page=1&api_key=zzz&access_token=t#f', []),
    ).toBe(
      `https://x.io/p?page=1&api_key=${REDACTED}&access_token=${REDACTED}#f`,
    );
  });

  test('redacts sensitive JSON body fields but keeps templates', () => {
    expect(
      redactJsonSecrets(
        '{"user":"bob","password":"hunter2","token":"{{tok}}"}',
      ),
    ).toBe(`{"user":"bob","password":"${REDACTED}","token":"{{tok}}"}`);
  });

  test('history snapshot keeps variable references and drops credentials', () => {
    const snapshot = sanitizeDraft(
      {
        ...newDraft(),
        url: 'https://x.io/{{id}}',
        headers: [
          newKeyValue('Authorization', 'Bearer literal-secret'),
          newKeyValue('X-Token-Ref', '{{token}}'),
          newKeyValue('Accept', 'json'),
        ],
        auth: {
          ...EMPTY_AUTH,
          type: 'basic',
          basicUsername: 'me',
          basicPassword: 'pw-literal',
        },
        bodyType: 'text',
        bodyText: 'contains resolved-secret-value here',
      },
      ['resolved-secret-value'],
    );
    expect(snapshot.url).toBe('https://x.io/{{id}}');
    expect(snapshot.headers[0]?.value).toBe(REDACTED);
    expect(snapshot.headers[2]?.value).toBe('json');
    expect(snapshot.auth.basicPassword).toBe(REDACTED);
    expect(snapshot.auth.basicUsername).toBe('me');
    expect(snapshot.bodyText).toBe(`contains ${REDACTED} here`);
    expect(JSON.stringify(snapshot)).not.toContain('pw-literal');
    expect(JSON.stringify(snapshot)).not.toContain('literal-secret');
  });
});
