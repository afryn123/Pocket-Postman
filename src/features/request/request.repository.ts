import { db, type SqlValue } from '../../database/client.js';
import { nowIso, uuid } from '../../utils/id.js';
import { parseStoredJson } from '../../utils/json.js';
import {
  type AuthConfig,
  type BodyType,
  DEFAULT_TIMEOUT_MS,
  EMPTY_AUTH,
  type KeyValue,
  type RequestDraft,
  type SavedRequest,
} from './request.types.js';

interface RequestRow {
  id: string;
  collection_id: string | null;
  name: string;
  method: string;
  url: string;
  headers: string | null;
  query_params: string | null;
  auth_config: string | null;
  body_type: string | null;
  body: string | null;
  timeout_ms: number | null;
  created_at: string;
  updated_at: string;
}

const FORM_BODY_TYPES: BodyType[] = ['form-urlencoded', 'multipart'];

/** Auth config as stored in SQLite: secret fields are always blank. */
export function stripAuthSecrets(auth: AuthConfig): AuthConfig {
  return { ...auth, bearerToken: '', basicPassword: '', apiKeyValue: '' };
}

function toRequest(row: RequestRow): SavedRequest {
  const bodyType = (row.body_type ?? 'none') as BodyType;
  const isForm = FORM_BODY_TYPES.includes(bodyType);
  return {
    id: row.id,
    collectionId: row.collection_id,
    name: row.name,
    method: row.method,
    url: row.url,
    headers: parseStoredJson<KeyValue[]>(row.headers, []),
    queryParams: parseStoredJson<KeyValue[]>(row.query_params, []),
    auth: {
      ...EMPTY_AUTH,
      ...parseStoredJson<Partial<AuthConfig>>(row.auth_config, {}),
    },
    bodyType,
    bodyText: isForm ? '' : (row.body ?? ''),
    bodyFields: isForm ? parseStoredJson<KeyValue[]>(row.body, []) : [],
    timeoutMs: row.timeout_ms ?? DEFAULT_TIMEOUT_MS,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function bodyColumn(draft: RequestDraft): string | null {
  if (draft.bodyType === 'none') return null;
  return FORM_BODY_TYPES.includes(draft.bodyType)
    ? JSON.stringify(draft.bodyFields)
    : draft.bodyText;
}

/**
 * Inserts a new request or updates an existing one (by `draft.id`).
 * A collection that no longer exists resolves to NULL ("Unsorted").
 */
export async function upsertRequest(
  draft: RequestDraft,
): Promise<SavedRequest> {
  const now = nowIso();
  const id = draft.id ?? uuid();
  const existing = draft.id ? await getRequest(draft.id) : null;
  const values: SqlValue[] = [
    draft.collectionId,
    draft.name,
    draft.method,
    draft.url,
    JSON.stringify(draft.headers),
    JSON.stringify(draft.queryParams),
    JSON.stringify(stripAuthSecrets(draft.auth)),
    draft.bodyType,
    bodyColumn(draft),
    draft.timeoutMs,
  ];
  if (existing) {
    await db().run(
      `UPDATE requests SET collection_id = (SELECT id FROM collections WHERE id = ?), name = ?, method = ?, url = ?, headers = ?,
        query_params = ?, auth_config = ?, body_type = ?, body = ?, timeout_ms = ?, updated_at = ?
       WHERE id = ?`,
      [...values, now, id],
    );
  } else {
    await db().run(
      `INSERT INTO requests (collection_id, name, method, url, headers, query_params,
        auth_config, body_type, body, timeout_ms, created_at, updated_at, id)
       VALUES ((SELECT id FROM collections WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...values, now, now, id],
    );
  }
  const saved = await getRequest(id);
  if (!saved) throw new Error('Request could not be saved.');
  return saved;
}

export async function getRequest(id: string): Promise<SavedRequest | null> {
  const rows = await db().query<RequestRow>(
    'SELECT * FROM requests WHERE id = ?',
    [id],
  );
  return rows[0] ? toRequest(rows[0]) : null;
}

export async function listRequests(): Promise<SavedRequest[]> {
  const rows = await db().query<RequestRow>(
    'SELECT * FROM requests ORDER BY name COLLATE NOCASE',
  );
  return rows.map(toRequest);
}

export async function listRequestIdsInCollection(
  collectionId: string,
): Promise<string[]> {
  const rows = await db().query<{ id: string }>(
    'SELECT id FROM requests WHERE collection_id = ?',
    [collectionId],
  );
  return rows.map((row) => row.id);
}

export async function moveRequest(
  id: string,
  collectionId: string | null,
): Promise<void> {
  await db().run(
    'UPDATE requests SET collection_id = ?, updated_at = ? WHERE id = ?',
    [collectionId, nowIso(), id],
  );
}

/** History rows keep their data; `request_id` is set to NULL by the FK. */
export async function deleteRequest(id: string): Promise<void> {
  await db().run('DELETE FROM requests WHERE id = ?', [id]);
}
