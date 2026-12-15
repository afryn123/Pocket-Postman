import { isSensitiveHeader } from '../request/request.builder.js';
import type { RequestDraft } from '../request/request.types.js';
import { REDACTED } from './history.types.js';

/** Query parameter names whose values are always redacted. */
const SENSITIVE_PARAM =
  /(token|secret|password|passwd|api[-_]?key|apikey|^auth$|authorization|signature|^sig$|session|credential)/i;

const containsTemplateOnly = (value: string) =>
  /^\s*(\{\{[^{}]+\}\}\s*)+$/.test(value);

/** Replaces every occurrence of the given secret values. */
export function redactText(text: string, secrets: string[]): string {
  let result = text;
  // Longest first, so a secret containing another secret is fully replaced.
  const sorted = [...secrets]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const secret of sorted) {
    result = result.split(secret).join(REDACTED);
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) result = result.split(encoded).join(REDACTED);
  }
  return result;
}

/** Redacts known secrets and sensitive-looking query parameter values. */
export function redactUrl(url: string, secrets: string[]): string {
  const redacted = redactText(url, secrets);
  const queryStart = redacted.indexOf('?');
  if (queryStart < 0) return redacted;
  const hashStart = redacted.indexOf('#', queryStart);
  const end = hashStart < 0 ? redacted.length : hashStart;
  const query = redacted
    .slice(queryStart + 1, end)
    .split('&')
    .map((pair) => {
      const [name = '', ...rest] = pair.split('=');
      return rest.length > 0 && SENSITIVE_PARAM.test(decodeSafe(name))
        ? `${name}=${REDACTED}`
        : pair;
    })
    .join('&');
  return `${redacted.slice(0, queryStart + 1)}${query}${redacted.slice(end)}`;
}

function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Builds a history snapshot of the (unresolved) draft without credentials.
 * Variable references like `{{token}}` are kept since they hold no secret.
 */
export function sanitizeDraft(
  draft: RequestDraft,
  secrets: string[],
): RequestDraft {
  const keepTemplate = (value: string) =>
    containsTemplateOnly(value) ? value : value ? REDACTED : '';

  const sanitized: RequestDraft = {
    ...draft,
    url: redactUrl(draft.url, secrets),
    headers: draft.headers.map((h) =>
      isSensitiveHeader(h.key) ? { ...h, value: keepTemplate(h.value) } : h,
    ),
    queryParams: draft.queryParams.map((p) =>
      SENSITIVE_PARAM.test(p.key) ? { ...p, value: keepTemplate(p.value) } : p,
    ),
    bodyFields: draft.bodyFields.map((f) =>
      SENSITIVE_PARAM.test(f.key) ? { ...f, value: keepTemplate(f.value) } : f,
    ),
    bodyText: redactJsonSecrets(draft.bodyText),
    auth: {
      ...draft.auth,
      bearerToken: keepTemplate(draft.auth.bearerToken),
      basicPassword: keepTemplate(draft.auth.basicPassword),
      apiKeyValue: keepTemplate(draft.auth.apiKeyValue),
    },
  };
  return JSON.parse(
    redactText(JSON.stringify(sanitized), secrets.map(jsonEscapeInner)),
  ) as RequestDraft;
}

/** Redacts string values of sensitive-looking keys in a JSON-ish body. */
export function redactJsonSecrets(body: string): string {
  return body.replace(
    /("([^"\\]*(?:\\.[^"\\]*)*)"\s*:\s*)"((?:[^"\\]|\\.)*)"/g,
    (match, prefix: string, key: string, value: string) =>
      SENSITIVE_PARAM.test(key) && !containsTemplateOnly(value)
        ? `${prefix}"${REDACTED}"`
        : match,
  );
}

/** A secret as it appears inside a JSON string literal. */
function jsonEscapeInner(secret: string): string {
  return JSON.stringify(secret).slice(1, -1);
}
