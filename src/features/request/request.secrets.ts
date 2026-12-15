import {
  redactText,
  redactUrl,
  sanitizeDraft,
} from '../history/history.sanitize.js';
import { isSensitiveHeader } from './request.builder.js';
import type { AuthSecrets, RequestDraft } from './request.types.js';

const PRIVATE_FIELDS = [
  'url',
  'headers',
  'queryParams',
  'bodyText',
  'bodyFields',
] as const;
export type PrivateRequestFields = Pick<
  RequestDraft,
  (typeof PRIVATE_FIELDS)[number]
>;
export type StoredRequestSecrets = Partial<AuthSecrets> & {
  privateFields?: Partial<PrivateRequestFields>;
};

/** Keep imported cookies, tokens and body credentials out of SQLite as well as auth. */
export function protectRequest(draft: RequestDraft): {
  publicDraft: RequestDraft;
  stored: StoredRequestSecrets;
} {
  const known = [
    draft.auth.bearerToken,
    draft.auth.basicPassword,
    draft.auth.apiKeyValue,
    ...draft.headers
      .filter((h) => isSensitiveHeader(h.key))
      .map((h) => h.value),
  ].filter(
    (value) => value.length >= 3 && !/^\s*\{\{[^{}]+\}\}\s*$/.test(value),
  );
  const publicDraft = sanitizeDraft(draft, []);
  publicDraft.url = redactUrl(draft.url, known);
  publicDraft.bodyText = redactText(publicDraft.bodyText, known);
  for (const field of ['headers', 'queryParams', 'bodyFields'] as const) {
    publicDraft[field] = publicDraft[field].map((pair) => ({
      ...pair,
      value: redactText(pair.value, known),
    }));
  }
  // Opaque text can contain credentials in formats that cannot be inspected reliably.
  if (draft.bodyType === 'text' && draft.bodyText) publicDraft.bodyText = '';
  const privateFields: Partial<PrivateRequestFields> = {};
  for (const field of PRIVATE_FIELDS) {
    if (JSON.stringify(publicDraft[field]) !== JSON.stringify(draft[field])) {
      Object.assign(privateFields, { [field]: draft[field] });
    }
  }
  const stored: StoredRequestSecrets = {
    bearerToken: draft.auth.bearerToken,
    basicPassword: draft.auth.basicPassword,
    apiKeyValue: draft.auth.apiKeyValue,
    ...(Object.keys(privateFields).length ? { privateFields } : {}),
  };
  return { publicDraft, stored };
}
