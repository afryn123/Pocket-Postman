import { base64Utf8 } from '../../utils/encoding.js';
import { validateJson } from '../../utils/json.js';
import {
  parseHttpUrl,
  validateHeader,
  validateTimeout,
  validateUrl,
} from '../../utils/validation.js';
import { interpolate } from '../environments/environment.service.js';
import type { VariableContext } from '../environments/environment.types.js';
import {
  methodAllowsBody,
  methodRequiresBody,
  validateMethodName,
} from './http-methods.js';
import {
  type AuthConfig,
  type KeyValue,
  MAX_TIMEOUT_MS,
  MIN_TIMEOUT_MS,
  type PreparedRequest,
  type RequestDraft,
} from './request.types.js';

export type PrepareResult =
  | { ok: true; request: PreparedRequest }
  | { ok: false; errors: string[] };

/** Header names whose values are treated as credentials. */
const SENSITIVE_HEADER =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-access-token)$/i;

export function isSensitiveHeader(name: string): boolean {
  return SENSITIVE_HEADER.test(name);
}

export function activePairs(pairs: KeyValue[]): KeyValue[] {
  return pairs.filter((pair) => pair.enabled && pair.key.trim().length > 0);
}

/** Appends encoded query parameters to a URL, keeping any existing query. */
export function buildUrl(url: string, params: [string, string][]): string {
  const parsed = parseHttpUrl(url);
  if (!parsed) return url;
  const added = params
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const query = [parsed.query, added].filter(Boolean).join('&');
  return `${parsed.base}${query ? `?${query}` : ''}${parsed.fragment}`;
}

export function encodeFormBody(fields: [string, string][]): string {
  const encode = (s: string) => encodeURIComponent(s).replace(/%20/g, '+');
  return fields.map(([k, v]) => `${encode(k)}=${encode(v)}`).join('&');
}

/** Text-only multipart body (Lynx fetch has no FormData support). */
export function encodeMultipartBody(
  fields: [string, string][],
  boundary: string,
): string {
  const escapeName = (name: string) => name.replace(/["\r\n]/g, '_');
  const parts = fields.map(
    ([k, v]) =>
      `--${boundary}\r\nContent-Disposition: form-data; name="${escapeName(k)}"\r\n\r\n${v}\r\n`,
  );
  return `${parts.join('')}--${boundary}--\r\n`;
}

export interface AuthOutput {
  headers: [string, string][];
  query: [string, string][];
  secrets: string[];
}

/** Converts a (resolved) auth configuration into headers or query params. */
export function buildAuth(auth: AuthConfig): AuthOutput {
  switch (auth.type) {
    case 'bearer':
      return {
        headers: [['Authorization', `Bearer ${auth.bearerToken}`]],
        query: [],
        secrets: [auth.bearerToken],
      };
    case 'basic': {
      const encoded = base64Utf8(`${auth.basicUsername}:${auth.basicPassword}`);
      return {
        headers: [['Authorization', `Basic ${encoded}`]],
        query: [],
        secrets: [auth.basicPassword, encoded],
      };
    }
    case 'apikey': {
      const pair: [string, string] = [auth.apiKeyName, auth.apiKeyValue];
      return auth.apiKeyLocation === 'query'
        ? { headers: [], query: [pair], secrets: [auth.apiKeyValue] }
        : { headers: [pair], query: [], secrets: [auth.apiKeyValue] };
    }
    default:
      return { headers: [], query: [], secrets: [] };
  }
}

function hasHeader(headers: [string, string][], name: string): boolean {
  const lower = name.toLowerCase();
  return headers.some(([key]) => key.toLowerCase() === lower);
}

/**
 * Resolves variables and validates a draft, producing everything the network
 * layer needs. Pure: no I/O.
 */
export function prepareRequest(
  draft: RequestDraft,
  context: VariableContext,
): PrepareResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missing = new Set<string>();

  const resolve = (text: string) => {
    const result = interpolate(text, context.values);
    for (const name of result.missing) missing.add(name);
    return result.value;
  };
  const resolvePairs = (pairs: KeyValue[]): [string, string][] =>
    activePairs(pairs).map((p) => [resolve(p.key.trim()), resolve(p.value)]);

  const method = draft.method.trim();
  const methodError = validateMethodName(method);
  if (methodError) errors.push(methodError);

  const baseUrl = resolve(draft.url.trim());
  const params = resolvePairs(draft.queryParams);
  const headers = resolvePairs(draft.headers);

  const auth: AuthConfig = {
    ...draft.auth,
    bearerToken: resolve(draft.auth.bearerToken),
    basicUsername: resolve(draft.auth.basicUsername),
    basicPassword: resolve(draft.auth.basicPassword),
    apiKeyName: resolve(draft.auth.apiKeyName.trim()),
    apiKeyValue: resolve(draft.auth.apiKeyValue),
  };
  if (auth.type === 'apikey' && auth.apiKeyName.length === 0) {
    errors.push('API key name is required.');
  }
  const authOutput = buildAuth(auth);
  // Auth replaces a manually entered header with the same name.
  const finalHeaders = headers.filter(
    ([name]) =>
      !authOutput.headers.some(([a]) => a.toLowerCase() === name.toLowerCase()),
  );
  finalHeaders.push(...authOutput.headers);
  params.push(...authOutput.query);

  let body: string | null = null;
  const sendsBody = draft.bodyType !== 'none' && methodAllowsBody(method);
  if (draft.bodyType !== 'none' && !sendsBody) {
    warnings.push(
      `${method} requests cannot carry a body; the body was not sent.`,
    );
  }
  if (sendsBody) {
    switch (draft.bodyType) {
      case 'json': {
        body = resolve(draft.bodyText);
        const jsonError = validateJson(body);
        if (jsonError) errors.push(jsonError);
        if (!hasHeader(finalHeaders, 'Content-Type')) {
          finalHeaders.push(['Content-Type', 'application/json']);
        }
        break;
      }
      case 'text':
        body = resolve(draft.bodyText);
        if (!hasHeader(finalHeaders, 'Content-Type')) {
          finalHeaders.push(['Content-Type', 'text/plain; charset=utf-8']);
        }
        break;
      case 'form-urlencoded':
        body = encodeFormBody(resolvePairs(draft.bodyFields));
        if (!hasHeader(finalHeaders, 'Content-Type')) {
          finalHeaders.push([
            'Content-Type',
            'application/x-www-form-urlencoded',
          ]);
        }
        break;
      case 'multipart': {
        const boundary = `----PocketHitAPI${Date.now().toString(16)}`;
        body = encodeMultipartBody(resolvePairs(draft.bodyFields), boundary);
        // The boundary must match the body, so this header is always ours.
        const index = finalHeaders.findIndex(
          ([name]) => name.toLowerCase() === 'content-type',
        );
        if (index >= 0) finalHeaders.splice(index, 1);
        finalHeaders.push([
          'Content-Type',
          `multipart/form-data; boundary=${boundary}`,
        ]);
        break;
      }
    }
  } else if (methodRequiresBody(method)) {
    body = '';
  }

  if (missing.size > 0) {
    errors.unshift(
      `Undefined variable${missing.size > 1 ? 's' : ''}: ${[...missing].map((m) => `{{${m}}}`).join(', ')}. Define ${missing.size > 1 ? 'them' : 'it'} in the active environment.`,
    );
  }

  const urlError = validateUrl(baseUrl);
  if (urlError && missing.size === 0) errors.push(urlError);
  for (const [name, value] of finalHeaders) {
    const headerError = validateHeader(name, value);
    if (headerError) errors.push(headerError);
  }
  const timeoutError = validateTimeout(
    draft.timeoutMs,
    MIN_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
  );
  if (timeoutError) errors.push(timeoutError);

  if (errors.length > 0) return { ok: false, errors };

  const sensitiveValues = [
    ...context.secretValues,
    ...authOutput.secrets,
    ...finalHeaders.filter(([n]) => isSensitiveHeader(n)).map(([, v]) => v),
  ].filter((value) => value.length >= 3);

  const hasCredentials =
    draft.auth.type !== 'none' ||
    finalHeaders.some(([name]) => isSensitiveHeader(name));

  return {
    ok: true,
    request: {
      method,
      url: buildUrl(baseUrl, params),
      headers: finalHeaders,
      body,
      timeoutMs: draft.timeoutMs,
      sensitiveValues: [...new Set(sensitiveValues)],
      warnings,
      sendsCredentialsInsecurely:
        hasCredentials && baseUrl.toLowerCase().startsWith('http://'),
    },
  };
}
