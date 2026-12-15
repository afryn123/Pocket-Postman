import { describe, expect, test } from '@rstest/core';

import {
  quoteShell,
  tokenizeCurl,
} from '../src/features/request/curl.shell.js';
import { prepareRequest } from '../src/features/request/request.builder.js';
import {
  generateCurl,
  parseCurl,
} from '../src/features/request/request.curl.js';
import {
  newDraft,
  newKeyValue,
} from '../src/features/request/request.draft.js';
import {
  EMPTY_AUTH,
  type RequestDraft,
} from '../src/features/request/request.types.js';

const context = {
  values: { base_url: 'https://example.com', token: 'secret-value' },
  secretValues: ['secret-value'],
};
function prepare(draft: RequestDraft) {
  const result = prepareRequest(draft, context);
  if (!result.ok) throw new Error(result.errors.join('; '));
  return result.request;
}

describe('cURL import', () => {
  test('imports a browser-style multiline JSON request with bearer auth', () => {
    const draft = parseCurl(
      `curl 'https://example.com/users?page=2&sort=name' \\\n      -H 'Content-Type: application/json' \\\n      -H 'Authorization: Bearer secret-value' \\\n      --data-raw '{"name":"Ada","active":true}'`,
    );
    expect(draft).toMatchObject({
      id: null,
      collectionId: null,
      method: 'POST',
      bodyType: 'json',
      bodyText: '{"name":"Ada","active":true}',
      auth: { type: 'bearer', bearerToken: 'secret-value' },
    });
    expect(draft.headers.map((h) => h.key)).toEqual(['Content-Type']);
    expect(prepare(draft).url).toBe(
      'https://example.com/users?page=2&sort=name',
    );
  });

  test('supports long equals syntax, attached short options and custom methods', () => {
    const draft = parseCurl(
      `curl.exe --url='https://example.com' -XPROPFIND -H'X-Trace: a:b' --data-raw='hi' --max-time=1.25`,
    );
    expect(draft.method).toBe('PROPFIND');
    expect(draft.timeoutMs).toBe(1250);
    expect(draft.headers[0]).toMatchObject({ key: 'X-Trace', value: 'a:b' });
    expect(prepare(draft).body).toBe('hi');
  });

  test('keeps literal @ bodies, repeated data, and form-urlencoded values', () => {
    expect(
      parseCurl(`curl 'https://example.com' --data-raw '@literal'`).bodyText,
    ).toBe('@literal');
    const draft = parseCurl(
      `curl 'https://example.com' -d 'name=Ada+Lovelace' --data-urlencode 'tag=a&b' -d 'tag=two'`,
    );
    expect(draft.bodyType).toBe('form-urlencoded');
    expect(draft.bodyFields.map(({ key, value }) => [key, value])).toEqual([
      ['name', 'Ada Lovelace'],
      ['tag', 'a&b'],
      ['tag', 'two'],
    ]);
    expect(prepare(draft).body).toBe('name=Ada+Lovelace&tag=a%26b&tag=two');
  });

  test('does not guess JSON when curl would send form-urlencoded data', () => {
    const prepared = prepare(
      parseCurl(`curl 'https://example.com' -d '{"a":1}'`),
    );
    expect(prepared.body).toBe('{"a":1}');
    expect(prepared.headers).toContainEqual([
      'Content-Type',
      'application/x-www-form-urlencoded',
    ]);
  });

  test('--json concatenates pieces and sets MIME headers', () => {
    const request = prepare(
      parseCurl(`curl 'https://example.com' --json '{"a":' --json '1}'`),
    );
    expect(request.body).toBe('{"a":1}');
    expect(request.headers).toContainEqual([
      'Content-Type',
      'application/json',
    ]);
    expect(request.headers).toContainEqual(['Accept', 'application/json']);
  });

  test('imports multipart text including literal file-like values', () => {
    const draft = parseCurl(
      `curl 'https://example.com' -F 'name=Ada' --form-string 'note=@literal;type=text/plain'`,
    );
    expect(draft.method).toBe('POST');
    expect(draft.bodyType).toBe('multipart');
    expect(draft.bodyFields[1]?.value).toBe('@literal;type=text/plain');
    expect(prepare(draft).body).toContain(
      'name="note"\r\n\r\n@literal;type=text/plain',
    );
  });

  test('--get moves data into the URL without a body', () => {
    const request = prepare(
      parseCurl(
        `curl -sSL -G 'https://example.com?q=old#anchor' --data-urlencode 'q=a b'`,
      ),
    );
    expect(request.method).toBe('GET');
    expect(request.url).toBe('https://example.com?q=old&q=a%20b#anchor');
    expect(request.body).toBeNull();
  });

  test('imports HEAD, cookies, user agent and referrer', () => {
    const request = prepare(
      parseCurl(
        `curl -I 'https://example.com' -b 'sid=abc' -A 'Pocket Test' -e 'https://origin.test/'`,
      ),
    );
    expect(request.method).toBe('HEAD');
    expect(request.headers).toEqual([
      ['Cookie', 'sid=abc'],
      ['User-Agent', 'Pocket Test'],
      ['Referer', 'https://origin.test/'],
    ]);
  });

  test('extracts auth from --user, explicit headers and URL credentials', () => {
    expect(
      parseCurl(`curl 'https://example.com' -u 'ada:p:a:ss'`).auth,
    ).toMatchObject({
      type: 'basic',
      basicUsername: 'ada',
      basicPassword: 'p:a:ss',
    });
    const url = parseCurl(`curl 'https://ada:p%40ss@example.com/path'`);
    expect(url.url).toBe('https://example.com/path');
    expect(url.auth.basicPassword).toBe('p@ss');
    const bearer = parseCurl(
      `curl 'https://example.com' -u 'old:secret' -H 'Authorization: Bearer token'`,
    );
    expect(bearer.auth).toMatchObject({
      type: 'bearer',
      bearerToken: 'token',
      basicPassword: '',
    });
    const basic = Buffer.from('ada:pässword').toString('base64');
    expect(
      parseCurl(`curl 'https://example.com' -H 'Authorization: Basic ${basic}'`)
        .auth.basicPassword,
    ).toBe('pässword');
  });

  test('preserves environment placeholders', () => {
    const draft = parseCurl(
      `curl '{{base_url}}/users' -H 'Authorization: Bearer {{token}}'`,
    );
    expect(draft.url).toBe('{{base_url}}/users');
    expect(prepare(draft).headers).toContainEqual([
      'Authorization',
      'Bearer secret-value',
    ]);
  });

  test('supports ANSI-C quoted multiline body strings', () => {
    const draft = parseCurl(
      String.raw`curl 'https://example.com' --data-raw $'line1\r\nline2\t\u00e9'`,
    );
    expect(draft.bodyText).toBe('line1\r\nline2\té');
  });

  test('handles quotes, escaped quotes, backslashes and empty strings literally', () => {
    const literal = `O'Neil \\ "quoted"\n$(not-executed) & value`;
    expect(tokenizeCurl(`curl ${quoteShell(literal)} ''`)).toEqual([
      'curl',
      literal,
      '',
    ]);
    expect(tokenizeCurl(String.raw`curl "a\"b" "c\nd"`)).toEqual([
      'curl',
      'a"b',
      'c\\nd',
    ]);
  });

  test('rejects unsupported or ambiguous requests with clear errors', () => {
    for (const command of [
      `curl 'https://a.test' 'https://b.test'`,
      `curl 'https://a.test' --data @body.json`,
      `curl 'https://a.test' -F 'file=@image.png'`,
      `curl 'https://a.test' --data-urlencode 'name@file'`,
      `curl 'https://a.test' --insecure`,
      `curl 'https://a.test' --proxy 'https://proxy.test'`,
      `curl 'https://a.test' -XGET --data-raw 'x'`,
      `curl 'https://a.test' -F 'a=b' -d 'x=y'`,
      `curl 'https://a.test' --max-time 0`,
      `curl 'https://a.test' --max-time 601`,
      `curl 'https://a.test' --url`,
      `curl 'https://a.test' -H 'Bad Header: x'`,
      `curl 'https://a.test' -H $'X-Test: x\r\nInjected: y'`,
      `curl 'https://a.test' -u username`,
      `curl 'ftp://example.com'`,
    ])
      expect(() => parseCurl(command)).toThrow();
  });

  test('never evaluates shell commands, variables, pipelines or redirection', () => {
    for (const command of [
      `curl https://example.com; echo hi`,
      `curl https://example.com | other`,
      `curl https://example.com > output`,
      `curl https://example.com --data-raw "$(cat secret)"`,
      'curl https://example.com --data-raw "$TOKEN"',
      'curl https://example.com --data-raw `whoami`',
      `curl 'https://example.com`,
    ])
      expect(() => parseCurl(command)).toThrow();
    expect(() =>
      parseCurl(`curl 'https://example.com' --data-raw '\0'`),
    ).toThrow();
  });

  test('parser errors do not echo pasted credentials', () => {
    const secret = 'must-not-appear-in-errors';
    try {
      parseCurl(`curl 'ftp://${secret}@example.com' --unknown '${secret}'`);
    } catch (error) {
      expect((error as Error).message).not.toContain(secret);
    }
  });
});

describe('cURL export', () => {
  test('exports prepared values, timeout, active pairs and resolved authentication', () => {
    const request = prepare({
      ...newDraft(),
      method: 'PATCH',
      url: '{{base_url}}/users',
      timeoutMs: 2500,
      queryParams: [
        newKeyValue('q', 'two words'),
        { ...newKeyValue('disabled', 'no'), enabled: false },
      ],
      headers: [newKeyValue('X-Note', `O'Neil`)],
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: '{{token}}' },
      bodyType: 'json',
      bodyText: '{"ok":true}',
    });
    const command = generateCurl(request);
    expect(command).toContain('--location --globoff');
    expect(command).not.toContain('disabled');
    const roundTrip = prepare(parseCurl(command));
    expect(roundTrip).toMatchObject({
      method: request.method,
      url: request.url,
      body: request.body,
      timeoutMs: request.timeoutMs,
    });
    expect([...roundTrip.headers].sort()).toEqual([...request.headers].sort());
  });

  test('round-trips raw bodies starting with @ and containing quotes/newlines', () => {
    const request = prepare({
      ...newDraft(),
      method: 'POST',
      url: 'https://example.com',
      bodyType: 'text',
      bodyText: `@file\nO'Neil says "hi"\r\n$HOME`,
    });
    expect(prepare(parseCurl(generateCurl(request))).body).toBe(request.body);
  });

  test('round-trips multipart with repeated keys and a case-sensitive boundary', () => {
    const request = prepare({
      ...newDraft(),
      method: 'POST',
      url: 'https://example.com',
      bodyType: 'multipart',
      bodyFields: [
        newKeyValue('tag', 'one'),
        newKeyValue('tag', 'two\r\nlines'),
        newKeyValue('note', '@literal'),
      ],
    });
    const imported = parseCurl(generateCurl(request));
    expect(imported.bodyType).toBe('multipart');
    expect(imported.bodyFields.map(({ key, value }) => [key, value])).toEqual([
      ['tag', 'one'],
      ['tag', 'two\r\nlines'],
      ['note', '@literal'],
    ]);
    expect(prepare(imported).body).toContain('two\r\nlines');
  });

  test('exports HEAD semantics and literal empty header values', () => {
    const request = prepare({
      ...newDraft(),
      method: 'HEAD',
      url: 'https://example.com',
      headers: [newKeyValue('X-Empty', '')],
    });
    const command = generateCurl(request);
    expect(command).toContain('--head');
    expect(prepare(parseCurl(command)).headers).toEqual([['X-Empty', '']]);
    expect(prepare(parseCurl(command)).body).toBeNull();
  });
});
