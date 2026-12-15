import { describe, expect, test } from '@rstest/core';

import {
  methodAllowsBody,
  methodColor,
  validateMethodName,
} from '../src/features/request/http-methods.js';
import {
  buildAuth,
  buildUrl,
  encodeFormBody,
  encodeMultipartBody,
  prepareRequest,
} from '../src/features/request/request.builder.js';
import {
  newDraft,
  newKeyValue,
} from '../src/features/request/request.draft.js';
import type { RequestDraft } from '../src/features/request/request.types.js';
import { EMPTY_AUTH } from '../src/features/request/request.types.js';

const context = {
  values: { base_url: 'https://api.example.com', token: 's3cr3t-token' },
  secretValues: ['s3cr3t-token'],
};

function draft(patch: Partial<RequestDraft>): RequestDraft {
  return { ...newDraft(), ...patch };
}

function prepared(patch: Partial<RequestDraft>) {
  const result = prepareRequest(draft(patch), context);
  if (!result.ok) throw new Error(result.errors.join('; '));
  return result.request;
}

describe('URL and query parameters', () => {
  test('appends encoded params and keeps existing query and fragment', () => {
    expect(
      buildUrl('https://x.io/a?b=1#frag', [
        ['q', 'a b&c'],
        ['é', '✓'],
      ]),
    ).toBe('https://x.io/a?b=1&q=a%20b%26c&%C3%A9=%E2%9C%93#frag');
  });

  test('skips disabled and empty-key params, resolves variables', () => {
    const disabled = { ...newKeyValue('off', '1'), enabled: false };
    const request = prepared({
      url: '{{base_url}}/users',
      queryParams: [newKeyValue('page', '2'), disabled, newKeyValue('', 'x')],
    });
    expect(request.url).toBe('https://api.example.com/users?page=2');
  });

  test('rejects invalid URLs with a clear message', () => {
    const result = prepareRequest(draft({ url: 'ftp://example.com' }), context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/http:\/\/ or https:\/\//);
    const bad = prepareRequest(draft({ url: 'https://exa mple.com' }), context);
    expect(bad.ok).toBe(false);
  });

  test('reports undefined variables', () => {
    const result = prepareRequest(
      draft({ url: '{{missing_host}}/x' }),
      context,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/\{\{missing_host\}\}/);
  });
});

describe('headers', () => {
  test('includes enabled headers and validates names', () => {
    const request = prepared({
      url: 'https://x.io',
      headers: [
        newKeyValue('Accept', 'application/json'),
        { ...newKeyValue('X-Off', '1'), enabled: false },
      ],
    });
    expect(request.headers).toEqual([['Accept', 'application/json']]);
    const bad = prepareRequest(
      draft({ url: 'https://x.io', headers: [newKeyValue('Bad Header', 'x')] }),
      context,
    );
    expect(bad.ok).toBe(false);
  });

  test('rejects header values with line breaks', () => {
    const bad = prepareRequest(
      draft({
        url: 'https://x.io',
        headers: [newKeyValue('X-A', 'a\r\nInjected: 1')],
      }),
      context,
    );
    expect(bad.ok).toBe(false);
  });
});

describe('authentication', () => {
  test('bearer token from a variable', () => {
    const request = prepared({
      url: 'https://x.io',
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: '{{token}}' },
    });
    expect(request.headers).toContainEqual([
      'Authorization',
      'Bearer s3cr3t-token',
    ]);
    expect(request.sensitiveValues).toContain('s3cr3t-token');
  });

  test('basic auth uses UTF-8 base64', () => {
    const { headers } = buildAuth({
      ...EMPTY_AUTH,
      type: 'basic',
      basicUsername: 'user',
      basicPassword: 'pässword',
    });
    expect(headers).toEqual([
      [
        'Authorization',
        `Basic ${Buffer.from('user:pässword').toString('base64')}`,
      ],
    ]);
  });

  test('api key in header or query', () => {
    const header = prepared({
      url: 'https://x.io',
      auth: {
        ...EMPTY_AUTH,
        type: 'apikey',
        apiKeyName: 'X-API-Key',
        apiKeyValue: 'k1',
      },
    });
    expect(header.headers).toContainEqual(['X-API-Key', 'k1']);
    const query = prepared({
      url: 'https://x.io',
      auth: {
        ...EMPTY_AUTH,
        type: 'apikey',
        apiKeyName: 'api_key',
        apiKeyValue: 'k 2',
        apiKeyLocation: 'query',
      },
    });
    expect(query.url).toBe('https://x.io?api_key=k%202');
  });

  test('auth header replaces a manual header with the same name', () => {
    const request = prepared({
      url: 'https://x.io',
      headers: [newKeyValue('authorization', 'old')],
      auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 'new' },
    });
    expect(request.headers).toEqual([['Authorization', 'Bearer new']]);
  });

  test('flags credentials sent over plain HTTP', () => {
    expect(
      prepared({
        url: 'http://x.io',
        auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 'abc' },
      }).sendsCredentialsInsecurely,
    ).toBe(true);
    expect(
      prepared({
        url: 'https://x.io',
        auth: { ...EMPTY_AUTH, type: 'bearer', bearerToken: 'abc' },
      }).sendsCredentialsInsecurely,
    ).toBe(false);
    expect(prepared({ url: 'http://x.io' }).sendsCredentialsInsecurely).toBe(
      false,
    );
  });
});

describe('bodies and methods', () => {
  test('JSON body is validated after interpolation and gets a content type', () => {
    const request = prepared({
      method: 'POST',
      url: 'https://x.io',
      bodyType: 'json',
      bodyText: '{"t":"{{token}}"}',
    });
    expect(request.body).toBe('{"t":"s3cr3t-token"}');
    expect(request.headers).toContainEqual([
      'Content-Type',
      'application/json',
    ]);
    const bad = prepareRequest(
      draft({
        method: 'POST',
        url: 'https://x.io',
        bodyType: 'json',
        bodyText: '{bad',
      }),
      context,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toMatch(/Invalid JSON/);
  });

  test('GET and HEAD never carry a body', () => {
    const request = prepared({
      method: 'GET',
      url: 'https://x.io',
      bodyType: 'text',
      bodyText: 'hi',
    });
    expect(request.body).toBeNull();
    expect(request.warnings[0]).toMatch(/cannot carry a body/);
    expect(methodAllowsBody('HEAD')).toBe(false);
    expect(methodAllowsBody('QUERY')).toBe(true);
    expect(methodAllowsBody('PROPFIND')).toBe(true);
  });

  test('POST without body sends an empty body', () => {
    expect(prepared({ method: 'POST', url: 'https://x.io' }).body).toBe('');
  });

  test('custom methods are preserved exactly and validated', () => {
    expect(
      prepared({
        method: 'PROPFIND',
        url: 'https://x.io',
        bodyType: 'text',
        bodyText: 'x',
      }).method,
    ).toBe('PROPFIND');
    expect(validateMethodName('BAD METHOD')).toMatch(/no spaces/);
    expect(validateMethodName('')).toMatch(/required/);
    expect(methodColor('PROPFIND')).toBe('#a3a3a3');
    expect(methodColor('GET')).toBe('#22c55e');
  });

  test('form encodings', () => {
    expect(
      encodeFormBody([
        ['a b', 'c&d'],
        ['e', ''],
      ]),
    ).toBe('a+b=c%26d&e=');
    expect(encodeMultipartBody([['name', 'v']], 'XYZ')).toBe(
      '--XYZ\r\nContent-Disposition: form-data; name="name"\r\n\r\nv\r\n--XYZ--\r\n',
    );
    const request = prepared({
      method: 'POST',
      url: 'https://x.io',
      bodyType: 'multipart',
      bodyFields: [newKeyValue('a', '1')],
    });
    const contentType =
      request.headers.find(([k]) => k === 'Content-Type')?.[1] ?? '';
    const boundary = contentType.split('boundary=')[1] ?? '';
    expect(request.body).toContain(`--${boundary}--`);
  });

  test('validates timeout range', () => {
    expect(
      prepareRequest(draft({ url: 'https://x.io', timeoutMs: 10 }), context).ok,
    ).toBe(false);
  });
});
