import { type JsonValue, parseJson, prettyJson } from '../../utils/json.js';

/** Max characters rendered in Raw/Pretty text views. */
export const MAX_DISPLAY_CHARS = 100_000;
/** Bodies larger than this are not parsed into the JSON tree. */
export const MAX_TREE_CHARS = 2_000_000;
/** Children rendered per JSON node before "show more". */
export const TREE_PAGE_SIZE = 100;

export interface Truncated {
  text: string;
  truncated: boolean;
  totalChars: number;
}

export function truncateForDisplay(
  text: string,
  limit = MAX_DISPLAY_CHARS,
): Truncated {
  return text.length <= limit
    ? { text, truncated: false, totalChars: text.length }
    : { text: text.slice(0, limit), truncated: true, totalChars: text.length };
}

export function headerValue(
  headers: [string, string][],
  name: string,
): string | null {
  const lower = name.toLowerCase();
  return headers.find(([key]) => key.toLowerCase() === lower)?.[1] ?? null;
}

export type FormattedBody =
  | { kind: 'empty' }
  | { kind: 'json'; value: JsonValue; pretty: string }
  | { kind: 'text'; text: string; note: string | null };

/**
 * Decides how the Pretty tab shows a body: as a JSON tree when it parses,
 * otherwise as plain text with an explanation.
 */
export function formatBody(
  body: string,
  headers: [string, string][],
): FormattedBody {
  if (body.length === 0) return { kind: 'empty' };
  const contentType = headerValue(headers, 'content-type') ?? '';
  const looksJson =
    /json/i.test(contentType) || /^\s*[[{]/.test(body.slice(0, 64));
  if (!looksJson) {
    return { kind: 'text', text: body, note: null };
  }
  if (body.length > MAX_TREE_CHARS) {
    return {
      kind: 'text',
      text: body,
      note: 'Response is too large to format; showing raw text.',
    };
  }
  const parsed = parseJson(body);
  if (!parsed.ok) {
    return {
      kind: 'text',
      text: body,
      note: `Body is not valid JSON (${parsed.error}).`,
    };
  }
  return {
    kind: 'json',
    value: parsed.value,
    pretty: prettyJson(parsed.value),
  };
}

export type JsonTokenType = 'key' | 'string' | 'number' | 'boolean' | 'null';

export function jsonTokenType(value: JsonValue): JsonTokenType {
  if (value === null) return 'null';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  return 'boolean';
}

/** Short preview of a collapsed object/array, e.g. `{ 3 keys }`. */
export function collapsedPreview(value: JsonValue): string {
  if (Array.isArray(value))
    return `[ ${value.length} item${value.length === 1 ? '' : 's'} ]`;
  if (value && typeof value === 'object') {
    const count = Object.keys(value).length;
    return `{ ${count} key${count === 1 ? '' : 's'} }`;
  }
  return JSON.stringify(value);
}

export function statusTone(status: number): 'success' | 'redirect' | 'error' {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'redirect';
  return 'error';
}
