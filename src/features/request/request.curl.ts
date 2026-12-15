import { parseHttpUrl, validateHeader } from '../../utils/validation.js';
import { quoteShell, tokenizeCurl } from './curl.shell.js';
import { methodAllowsBody, validateMethodName } from './http-methods.js';
import { newDraft, newKeyValue } from './request.draft.js';
import {
  EMPTY_AUTH,
  MAX_TIMEOUT_MS,
  MIN_TIMEOUT_MS,
  type PreparedRequest,
  type RequestDraft,
} from './request.types.js';

const VALUE_OPTIONS: Record<string, string> = {
  X: 'request',
  request: 'request',
  H: 'header',
  header: 'header',
  d: 'data',
  data: 'data',
  'data-ascii': 'data',
  'data-raw': 'data-raw',
  'data-binary': 'data',
  'data-urlencode': 'data-urlencode',
  json: 'json',
  F: 'form',
  form: 'form',
  'form-string': 'form-string',
  u: 'user',
  user: 'user',
  url: 'url',
  m: 'max-time',
  'max-time': 'max-time',
  b: 'cookie',
  cookie: 'cookie',
  A: 'user-agent',
  'user-agent': 'user-agent',
  e: 'referer',
  referer: 'referer',
  'oauth2-bearer': 'bearer',
};
const FLAGS = new Set([
  'L',
  'location',
  'g',
  'globoff',
  's',
  'silent',
  'S',
  'show-error',
  'i',
  'include',
  'v',
  'verbose',
  'f',
  'fail',
  'compressed',
  'basic',
  'I',
  'head',
  'G',
  'get',
]);

/** Imports the HTTP subset of Bash-style cURL. No subprocess, file or network I/O. */
export function parseCurl(input: string): RequestDraft {
  const tokens = tokenizeCurl(input);
  if (!/^curl(?:\.exe)?$/i.test(tokens.shift() ?? '')) {
    throw new Error('The command must start with curl or curl.exe.');
  }
  const draft = newDraft();
  draft.name = 'Imported cURL request';
  const urls: string[] = [];
  const data: { value: string; json: boolean }[] = [];
  let explicitMethod = '';
  let head = false;
  let get = false;
  let json = false;
  let onlyUrls = false;
  const header = (name: string, value: string) => {
    if (validateHeader(name, value))
      throw new Error('Invalid header name or value in cURL.');
    draft.headers.push(newKeyValue(name, value));
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '--' && !onlyUrls) {
      onlyUrls = true;
      continue;
    }
    if (onlyUrls || !token.startsWith('-')) {
      urls.push(token);
      continue;
    }
    const long = token.startsWith('--');
    const equals = long ? token.indexOf('=') : -1;
    let key = long
      ? token.slice(2, equals < 0 ? undefined : equals)
      : token.slice(1, 2);
    let inline =
      equals >= 0
        ? token.slice(equals + 1)
        : !long && token.length > 2
          ? token.slice(2)
          : undefined;
    if (!long && inline !== undefined && FLAGS.has(key)) {
      const cluster = token.slice(1).split('');
      if (!cluster.every((flag) => FLAGS.has(flag)))
        throw new Error('Unsupported short cURL option combination.');
      for (const flag of cluster) {
        if (flag === 'I') head = true;
        if (flag === 'G') get = true;
      }
      continue;
    }
    if (FLAGS.has(key)) {
      if (inline !== undefined)
        throw new Error('This cURL flag does not accept a value.');
      if (key === 'I' || key === 'head') head = true;
      if (key === 'G' || key === 'get') get = true;
      continue;
    }
    key = VALUE_OPTIONS[key] ?? '';
    if (!key)
      throw new Error(
        'Unsupported cURL option. File uploads, proxy, TLS overrides and shell commands cannot be imported.',
      );
    const value = inline ?? tokens[++i];
    if (value === undefined)
      throw new Error('A cURL option is missing its value.');
    inline = undefined;
    switch (key) {
      case 'url':
        urls.push(value);
        break;
      case 'request':
        explicitMethod = value;
        break;
      case 'header': {
        if (value.startsWith('@'))
          throw new Error('Headers from files are not supported.');
        if (value.endsWith(';') && !value.includes(':')) {
          header(value.slice(0, -1).trim(), '');
          break;
        }
        const colon = value.indexOf(':');
        if (colon <= 0) throw new Error('Headers must use Name: value syntax.');
        if (!value.slice(colon + 1).trim())
          throw new Error(
            'Suppressing automatic headers with Name: is not supported. Use Name; for an empty header.',
          );
        header(value.slice(0, colon).trim(), value.slice(colon + 1).trim());
        break;
      }
      case 'user': {
        const colon = value.indexOf(':');
        if (colon < 0)
          throw new Error(
            'Basic auth must include username:password; interactive password prompts are not supported.',
          );
        draft.auth = {
          ...EMPTY_AUTH,
          type: 'basic',
          basicUsername: value.slice(0, colon),
          basicPassword: value.slice(colon + 1),
        };
        break;
      }
      case 'bearer':
        draft.auth = { ...EMPTY_AUTH, type: 'bearer', bearerToken: value };
        break;
      case 'cookie':
        if (!value.includes('='))
          throw new Error(
            'Cookie files are not supported. Use literal name=value cookies.',
          );
        header('Cookie', value);
        break;
      case 'user-agent':
        header('User-Agent', value);
        break;
      case 'referer':
        header('Referer', value);
        break;
      case 'max-time': {
        const ms = Number(value) * 1000;
        if (
          !value.trim() ||
          !Number.isInteger(ms) ||
          ms < MIN_TIMEOUT_MS ||
          ms > MAX_TIMEOUT_MS
        )
          throw new Error('Timeout must be between 1 and 600 seconds.');
        draft.timeoutMs = ms;
        break;
      }
      case 'form':
      case 'form-string': {
        const equals = value.indexOf('=');
        if (equals <= 0)
          throw new Error('Multipart fields must use name=value syntax.');
        const content = value.slice(equals + 1);
        if (key === 'form' && (/^[@<"]/.test(content) || content.includes(';')))
          throw new Error(
            'Only plain text multipart fields are supported. Use --form-string for literal @, < or semicolon values.',
          );
        draft.bodyFields.push(newKeyValue(value.slice(0, equals), content));
        draft.bodyType = 'multipart';
        break;
      }
      default: {
        if (
          key !== 'data-raw' &&
          key !== 'data-urlencode' &&
          value.startsWith('@')
        )
          throw new Error(
            'Reading request bodies from files or stdin is not supported.',
          );
        data.push({
          value: key === 'data-urlencode' ? urlEncodeData(value) : value,
          json: key === 'json',
        });
        if (key === 'json') json = true;
      }
    }
  }
  if (urls.length !== 1)
    throw new Error('Import exactly one request URL at a time.');
  if (data.length && draft.bodyType === 'multipart')
    throw new Error('A request cannot mix --data and --form options.');
  if (head && data.length && !get)
    throw new Error('--head cannot be combined with a request body.');
  draft.url = urls[0];
  extractUrlAuth(draft);
  const checkUrl = draft.url
    .replace(/^\{\{[^{}]+\}\}/, 'https://example.invalid')
    .replace(/\{\{[^{}]+\}\}/g, 'value');
  if (!parseHttpUrl(checkUrl) || /[\r\n]/.test(draft.url))
    throw new Error(
      'Enter one valid http:// or https:// URL, or use {{base_url}}.',
    );
  const joined = data
    .map((part, index) => `${index > 0 && !part.json ? '&' : ''}${part.value}`)
    .join('');
  const hasHeader = (name: string) =>
    draft.headers.some((h) => h.key.toLowerCase() === name.toLowerCase());
  if (get && data.length) {
    const hash = draft.url.indexOf('#');
    const base = hash < 0 ? draft.url : draft.url.slice(0, hash);
    draft.url = `${base}${base.includes('?') ? '&' : '?'}${joined}${hash < 0 ? '' : draft.url.slice(hash)}`;
  } else if (data.length) {
    if (!hasHeader('Content-Type'))
      header(
        'Content-Type',
        json ? 'application/json' : 'application/x-www-form-urlencoded',
      );
    const type =
      draft.headers
        .find((h) => h.key.toLowerCase() === 'content-type')
        ?.value.toLowerCase() ?? '';
    draft.bodyText = joined;
    draft.bodyType = /\bjson\b|\+json\b/.test(type) ? 'json' : 'text';
    if (type.startsWith('application/x-www-form-urlencoded') && joined) {
      const fields = parseFormFields(joined);
      if (fields) {
        draft.bodyType = 'form-urlencoded';
        draft.bodyFields = fields;
        draft.bodyText = '';
      }
    }
    if (type.startsWith('multipart/form-data'))
      importMultipart(draft, type, joined);
  }
  if (json && !hasHeader('Accept')) header('Accept', 'application/json');
  if (get && draft.bodyType === 'multipart')
    throw new Error('--get cannot be combined with multipart fields.');
  draft.method =
    explicitMethod ||
    (head
      ? 'HEAD'
      : get
        ? 'GET'
        : data.length || draft.bodyType === 'multipart'
          ? 'POST'
          : 'GET');
  if (validateMethodName(draft.method))
    throw new Error('Invalid HTTP method in cURL.');
  if (draft.bodyType !== 'none' && !methodAllowsBody(draft.method))
    throw new Error(
      'This HTTP method cannot carry the imported body in Pocket Postman.',
    );
  normalizeAuthorization(draft);
  const hash = draft.url.indexOf('#');
  const query = draft.url.indexOf('?');
  if (query >= 0 && (hash < 0 || query < hash)) {
    const fields = parseFormFields(
      draft.url.slice(query + 1, hash < 0 ? undefined : hash),
    );
    if (fields) {
      draft.queryParams = fields;
      draft.url = `${draft.url.slice(0, query)}${hash < 0 ? '' : draft.url.slice(hash)}`;
    }
  }
  return draft;
}

function parseFormFields(body: string) {
  try {
    if (!body.split('&').every((pair) => pair.indexOf('=') > 0)) return null;
    return body.split('&').map((pair) => {
      const equals = pair.indexOf('=');
      return newKeyValue(
        decodeURIComponent(pair.slice(0, equals).replace(/\+/g, ' ')),
        decodeURIComponent(pair.slice(equals + 1).replace(/\+/g, ' ')),
      );
    });
  } catch {
    return null;
  }
}

function urlEncodeData(value: string): string {
  const equals = value.indexOf('=');
  if (equals >= 0) {
    const name = value.slice(0, equals);
    const encoded = encodeURIComponent(value.slice(equals + 1));
    return name ? `${name}=${encoded}` : encoded;
  }
  if (value.includes('@'))
    throw new Error('URL-encoded data from files is not supported.');
  return encodeURIComponent(value);
}

function extractUrlAuth(draft: RequestDraft) {
  const match = /^(https?:\/\/)([^/?#]+)@(.*)$/i.exec(draft.url);
  if (!match) return;
  const credentials = match[2];
  const colon = credentials.indexOf(':');
  if (colon < 0)
    throw new Error('URL credentials must include username:password.');
  try {
    if (draft.auth.type === 'none')
      draft.auth = {
        ...EMPTY_AUTH,
        type: 'basic',
        basicUsername: decodeURIComponent(credentials.slice(0, colon)),
        basicPassword: decodeURIComponent(credentials.slice(colon + 1)),
      };
  } catch {
    throw new Error('Invalid URL credentials.');
  }
  draft.url = `${match[1]}${match[3]}`;
}

function normalizeAuthorization(draft: RequestDraft) {
  const authorization = draft.headers.filter(
    (h) => h.key.toLowerCase() === 'authorization',
  );
  if (!authorization.length) return;
  // An explicit Authorization header takes precedence over --user.
  draft.auth = { ...EMPTY_AUTH };
  if (authorization.length !== 1) return;
  const value = authorization[0].value;
  const bearer = /^Bearer\s+(.+)$/i.exec(value);
  if (bearer)
    draft.auth = { ...EMPTY_AUTH, type: 'bearer', bearerToken: bearer[1] };
  else {
    const basic = /^Basic\s+([A-Za-z\d+/]+={0,2})$/i.exec(value);
    if (!basic) return;
    const decoded = decodeBasic(basic[1]);
    if (decoded === null || !decoded.includes(':')) return;
    const colon = decoded.indexOf(':');
    draft.auth = {
      ...EMPTY_AUTH,
      type: 'basic',
      basicUsername: decoded.slice(0, colon),
      basicPassword: decoded.slice(colon + 1),
    };
  }
  draft.headers = draft.headers.filter((h) => h !== authorization[0]);
}

function decodeBasic(value: string): string | null {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = 0;
  let count = 0;
  let escaped = '';
  for (const char of value.replace(/=+$/, '')) {
    bits = (bits << 6) | alphabet.indexOf(char);
    count += 6;
    if (count >= 8) {
      count -= 8;
      escaped += `%${((bits >> count) & 255).toString(16).padStart(2, '0')}`;
    }
  }
  try {
    return decodeURIComponent(escaped);
  } catch {
    return null;
  }
}

function importMultipart(
  draft: RequestDraft,
  contentType: string,
  body: string,
) {
  // Preserve the boundary's case; header names and MIME type are case-insensitive.
  const original =
    draft.headers.find((h) => h.key.toLowerCase() === 'content-type')?.value ??
    contentType;
  const boundary = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(original);
  const delimiter = `--${boundary?.[1] ?? boundary?.[2] ?? ''}`;
  if (
    !boundary ||
    (!body.startsWith(`${delimiter}\r\n`) && body !== `${delimiter}--\r\n`) ||
    !body.endsWith(`${delimiter}--\r\n`)
  )
    throw new Error(
      'Unsupported raw multipart body. Use --form-string fields instead.',
    );
  const parts =
    body === `${delimiter}--\r\n`
      ? []
      : body
          .slice(delimiter.length + 2, -(delimiter.length + 6))
          .split(`\r\n${delimiter}\r\n`);
  draft.bodyFields = parts.map((part) => {
    const match =
      /^Content-Disposition: form-data; name="([^"\r\n]+)"\r\n\r\n([\s\S]*)$/i.exec(
        part,
      );
    if (!match)
      throw new Error(
        'Only text multipart fields are supported; file parts and custom part headers cannot be imported.',
      );
    return newKeyValue(match[1], match[2]);
  });
  draft.bodyType = 'multipart';
  draft.bodyText = '';
  draft.headers = draft.headers.filter(
    (h) => h.key.toLowerCase() !== 'content-type',
  );
}

/** Exports exactly the prepared URL, headers and text body, including resolved auth. */
export function generateCurl(request: PreparedRequest): string {
  const lines = ['curl --location --globoff'];
  if (request.method.toUpperCase() === 'HEAD') lines.push('--head');
  lines.push(
    `--request ${quoteShell(request.method)}`,
    `--url ${quoteShell(request.url)}`,
    `--max-time ${request.timeoutMs / 1000}`,
  );
  for (const [name, value] of request.headers)
    lines.push(
      `--header ${quoteShell(value ? `${name}: ${value}` : `${name};`)}`,
    );
  if (request.body !== null)
    lines.push(`--data-raw ${quoteShell(request.body)}`);
  return lines.join(' \\\n  ');
}
