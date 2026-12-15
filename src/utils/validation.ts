export interface ParsedUrl {
  scheme: 'http' | 'https';
  /** Everything before `?` and `#`. */
  base: string;
  /** Query string without the leading `?`, or empty. */
  query: string;
  fragment: string;
}

const URL_PATTERN = /^(https?):\/\/([^/?#\s]+)([^?#\s]*)(\?[^#\s]*)?(#\S*)?$/i;
const HOST_PATTERN =
  /^(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*)(:\d{1,5})?$/;

/**
 * Parses an absolute http(s) URL. A small parser is used because the Lynx
 * JS runtime does not guarantee a WHATWG `URL` implementation.
 */
export function parseHttpUrl(url: string): ParsedUrl | null {
  const match = URL_PATTERN.exec(url);
  if (!match) return null;
  const [, scheme = '', authority = '', path = '', query = '', fragment = ''] =
    match;
  const hostPort = authority.includes('@')
    ? authority.slice(authority.lastIndexOf('@') + 1)
    : authority;
  if (!HOST_PATTERN.test(hostPort)) return null;
  const port = /:(\d+)$/.exec(hostPort)?.[1];
  if (port && Number(port) > 65535) return null;
  return {
    scheme: scheme.toLowerCase() as 'http' | 'https',
    base: `${scheme}://${authority}${path}`,
    query: query.replace(/^\?/, ''),
    fragment,
  };
}

/** Returns an error message, or null when the URL is valid. */
export function validateUrl(url: string): string | null {
  if (url.trim().length === 0) return 'Enter a request URL.';
  if (!/^https?:\/\//i.test(url)) {
    return 'URL must start with http:// or https://.';
  }
  if (!parseHttpUrl(url)) return `"${url}" is not a valid URL.`;
  return null;
}

/** RFC 9110 header field-name characters. */
const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export function validateHeader(name: string, value: string): string | null {
  if (!HEADER_NAME.test(name)) return `Invalid header name "${name}".`;
  if (/[\r\n]/.test(value)) {
    return `Header "${name}" must not contain line breaks.`;
  }
  return null;
}

/** Returns an error message, or null when the timeout is valid. */
export function validateTimeout(ms: number, min: number, max: number) {
  if (!Number.isInteger(ms) || ms < min || ms > max) {
    return `Timeout must be a whole number between ${min} and ${max} ms.`;
  }
  return null;
}

export function isBlank(value: string): boolean {
  return value.trim().length === 0;
}
