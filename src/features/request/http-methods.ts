/**
 * Single source of truth for HTTP method configuration.
 */

export const STANDARD_METHODS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
  'QUERY',
  'CONNECT',
  'TRACE',
] as const;

export type StandardMethod = (typeof STANDARD_METHODS)[number];

export const METHOD_COLORS: Record<StandardMethod, string> = {
  GET: '#22c55e', // green
  POST: '#f59e0b', // amber
  PUT: '#3b82f6', // blue
  PATCH: '#a855f7', // purple
  DELETE: '#ef4444', // red
  HEAD: '#14b8a6', // teal
  OPTIONS: '#9ca3af', // gray
  QUERY: '#06b6d4', // cyan
  CONNECT: '#6366f1', // indigo
  TRACE: '#f97316', // orange
};

/** Neutral color for custom methods. */
export const CUSTOM_METHOD_COLOR = '#a3a3a3';

/**
 * Methods whose requests must not carry content: GET and HEAD are rejected
 * with a body by the native HTTP stacks; RFC 9110 forbids content in TRACE,
 * and CONNECT has no request content.
 */
const METHODS_WITHOUT_BODY = new Set(['GET', 'HEAD', 'TRACE', 'CONNECT']);

/**
 * Methods that OkHttp requires to carry a body. When the user selects
 * "None", an empty body is sent instead of failing.
 */
const METHODS_REQUIRING_BODY = new Set(['POST', 'PUT', 'PATCH']);

/** Known compatibility caveats shown before sending. */
export const METHOD_WARNINGS: Partial<Record<StandardMethod, string>> = {
  CONNECT:
    'CONNECT opens a proxy tunnel. Mobile HTTP stacks (OkHttp, NSURLSession) usually reject it.',
  TRACE: 'Many servers and some HTTP stacks reject TRACE.',
  QUERY: 'QUERY is a recent method. Server support varies.',
};

export function isStandardMethod(method: string): method is StandardMethod {
  return (STANDARD_METHODS as readonly string[]).includes(method);
}

export function methodColor(method: string): string {
  return isStandardMethod(method) ? METHOD_COLORS[method] : CUSTOM_METHOD_COLOR;
}

export function methodAllowsBody(method: string): boolean {
  return !METHODS_WITHOUT_BODY.has(method.toUpperCase());
}

export function methodRequiresBody(method: string): boolean {
  return METHODS_REQUIRING_BODY.has(method.toUpperCase());
}

export function methodWarning(method: string): string | null {
  return isStandardMethod(method) ? (METHOD_WARNINGS[method] ?? null) : null;
}

/** RFC 9110 `token` characters. */
const METHOD_TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** Returns an error message, or null when the method name is valid. */
export function validateMethodName(method: string): string | null {
  if (method.length === 0) return 'Method name is required.';
  if (method.length > 32) return 'Method name must be 32 characters or fewer.';
  if (!METHOD_TOKEN.test(method)) {
    return "Method name may only contain letters, digits and !#$%&'*+-.^_`|~ (no spaces).";
  }
  return null;
}
