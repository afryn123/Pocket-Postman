import { describe, expect, test } from '@rstest/core';

import {
  interpolate,
  validateVariables,
} from '../src/features/environments/environment.service.js';

describe('interpolate', () => {
  const vars = { base_url: 'https://api.example.com', access_token: 'abc123' };

  test('replaces Postman-style variables', () => {
    expect(interpolate('{{base_url}}/api/users', vars)).toEqual({
      value: 'https://api.example.com/api/users',
      missing: [],
    });
  });

  test('allows whitespace inside braces and repeated references', () => {
    expect(
      interpolate('Bearer {{ access_token }} {{access_token}}', vars).value,
    ).toBe('Bearer abc123 abc123');
  });

  test('reports missing variables once and leaves them untouched', () => {
    const result = interpolate('{{host}}/{{host}}/{{base_url}}', vars);
    expect(result.missing).toEqual(['host']);
    expect(result.value).toBe('{{host}}/{{host}}/https://api.example.com');
  });

  test('does not resolve prototype property names', () => {
    expect(interpolate('{{constructor}}', {}).missing).toEqual(['constructor']);
  });

  test('empty values are defined, not missing', () => {
    expect(interpolate('x{{empty}}y', { empty: '' })).toEqual({
      value: 'xy',
      missing: [],
    });
  });
});

describe('validateVariables', () => {
  test('rejects duplicate and invalid keys', () => {
    expect(validateVariables([{ key: 'a' }, { key: 'a' }])).toMatch(
      /more than once/,
    );
    expect(validateVariables([{ key: 'has space' }])).toMatch(
      /may only contain/,
    );
    expect(
      validateVariables([{ key: 'base_url' }, { key: 'api.v2-key' }]),
    ).toBeNull();
  });
});
