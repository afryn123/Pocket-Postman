export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonParseResult =
  | { ok: true; value: JsonValue }
  | { ok: false; error: string };

export function parseJson(text: string): JsonParseResult {
  try {
    return { ok: true, value: JSON.parse(text) as JsonValue };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid JSON',
    };
  }
}

/** Returns an error message, or null when `text` is valid JSON. */
export function validateJson(text: string): string | null {
  if (text.trim().length === 0) return null;
  const result = parseJson(text);
  return result.ok ? null : `Invalid JSON body: ${result.error}`;
}

export function prettyJson(value: JsonValue): string {
  return JSON.stringify(value, null, 2);
}

/** Pretty-prints text that looks like JSON; returns null otherwise. */
export function tryFormatJson(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  const result = parseJson(trimmed);
  return result.ok ? prettyJson(result.value) : null;
}

/** Parses JSON stored in SQLite, falling back when it is missing or broken. */
export function parseStoredJson<T>(
  text: string | null | undefined,
  fallback: T,
): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
