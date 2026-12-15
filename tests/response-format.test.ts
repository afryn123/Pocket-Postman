import { describe, expect, test } from '@rstest/core';
import type { PreparedRequest } from '../src/features/request/request.types.js';
import {
  collapsedPreview,
  formatBody,
  statusTone,
  truncateForDisplay,
} from '../src/features/response/response.format.js';
import {
  classifyError,
  executeRequest,
  type FetchLike,
} from '../src/lib/http.js';
import { base64Utf8, utf8ByteLength } from '../src/utils/encoding.js';
import {
  formatBytes,
  formatDuration,
  statusText,
} from '../src/utils/format.js';
import { tryFormatJson, validateJson } from '../src/utils/json.js';

describe('JSON helpers', () => {
  test('validateJson', () => {
    expect(validateJson('{"a":1}')).toBeNull();
    expect(validateJson('')).toBeNull();
    expect(validateJson('{a:1}')).toMatch(/Invalid JSON body/);
  });

  test('tryFormatJson pretty-prints objects only', () => {
    expect(tryFormatJson('{"a":[1]}')).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(tryFormatJson('plain')).toBeNull();
  });
});

describe('formatBody', () => {
  test('parses JSON by content type or shape', () => {
    const result = formatBody('{"ok":true}', [
      ['Content-Type', 'application/json'],
    ]);
    expect(result.kind).toBe('json');
    expect(formatBody('[1,2]', []).kind).toBe('json');
  });

  test('handles non-JSON, invalid JSON and empty bodies', () => {
    expect(
      formatBody('<html></html>', [['content-type', 'text/html']]),
    ).toEqual({ kind: 'text', text: '<html></html>', note: null });
    const invalid = formatBody('{broken', [
      ['content-type', 'application/json'],
    ]);
    expect(invalid.kind === 'text' && invalid.note).toMatch(/not valid JSON/);
    expect(formatBody('', []).kind).toBe('empty');
  });

  test('truncates large text for display', () => {
    const result = truncateForDisplay('x'.repeat(50), 10);
    expect(result).toEqual({
      text: 'x'.repeat(10),
      truncated: true,
      totalChars: 50,
    });
  });

  test('previews and status tones', () => {
    expect(collapsedPreview([1, 2])).toBe('[ 2 items ]');
    expect(collapsedPreview({ a: 1 })).toBe('{ 1 key }');
    expect(statusTone(204)).toBe('success');
    expect(statusTone(302)).toBe('redirect');
    expect(statusTone(500)).toBe('error');
  });
});

describe('formatting utilities', () => {
  test('sizes, durations, status text and encodings', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatDuration(250)).toBe('250 ms');
    expect(formatDuration(1500)).toBe('1.50 s');
    expect(statusText(404, '')).toBe('Not Found');
    expect(statusText(200, 'Fine')).toBe('Fine');
    expect(utf8ByteLength('aé✓😀')).toBe(Buffer.byteLength('aé✓😀'));
    expect(base64Utf8('ab')).toBe('YWI=');
    expect(base64Utf8('😀')).toBe(Buffer.from('😀').toString('base64'));
  });
});

describe('executeRequest', () => {
  const request: PreparedRequest = {
    method: 'GET',
    url: 'https://x.io',
    headers: [],
    body: null,
    timeoutMs: 50,
    sensitiveValues: [],
    warnings: [],
    sendsCredentialsInsecurely: false,
  };

  test('returns status, headers, body and size', async () => {
    const fetchImpl: FetchLike = async () => ({
      status: 200,
      statusText: '',
      headers: { forEach: (cb) => cb('application/json', 'content-type') },
      text: async () => '{"a":"é"}',
    });
    const outcome = await executeRequest(request, fetchImpl).promise;
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.response.statusText).toBe('OK');
      expect(outcome.response.headers).toEqual([
        ['content-type', 'application/json'],
      ]);
      expect(outcome.response.sizeBytes).toBe(10);
    }
  });

  test('times out and can be cancelled', async () => {
    const never: FetchLike = () => new Promise(() => {});
    const timedOut = await executeRequest(request, never).promise;
    expect(!timedOut.ok && timedOut.error.kind).toBe('timeout');
    const running = executeRequest({ ...request, timeoutMs: 10_000 }, never);
    running.cancel();
    const cancelled = await running.promise;
    expect(!cancelled.ok && cancelled.error.kind).toBe('cancelled');
  });

  test('classifies native errors', () => {
    expect(classifyError('SSL handshake failed', 'GET').kind).toBe('ssl');
    expect(classifyError('Unable to resolve host', 'GET').kind).toBe('network');
    expect(
      classifyError('method CONNECT must not have a request body', 'CONNECT')
        .kind,
    ).toBe('unsupported-method');
  });
});
