import {
  executeRequest,
  type FetchLike,
  type RunningRequest,
} from '../../lib/http.js';
import { secretKeys, secrets } from '../../lib/secure-storage.js';
import { nowIso, uuid } from '../../utils/id.js';
import { parseStoredJson } from '../../utils/json.js';
import * as collectionRepository from '../collections/collection.repository.js';
import { loadVariableContext } from '../environments/environment.service.js';
import { addHistoryEntry } from '../history/history.repository.js';
import {
  redactText,
  redactUrl,
  sanitizeDraft,
} from '../history/history.sanitize.js';
import type { HttpOutcome } from '../response/response.types.js';
import { type PrepareResult, prepareRequest } from './request.builder.js';
import * as repository from './request.repository.js';
import type {
  AuthSecrets,
  RequestDraft,
  SavedRequest,
} from './request.types.js';

async function writeAuthSecrets(requestId: string, draft: RequestDraft) {
  const { bearerToken, basicPassword, apiKeyValue } = draft.auth;
  const key = secretKeys.requestAuth(requestId);
  if (bearerToken || basicPassword || apiKeyValue) {
    const value: AuthSecrets = { bearerToken, basicPassword, apiKeyValue };
    await secrets().set(key, JSON.stringify(value));
  } else {
    await secrets().remove(key);
  }
}

async function withAuthSecrets(request: SavedRequest): Promise<SavedRequest> {
  const stored = await secrets().get(secretKeys.requestAuth(request.id));
  const values = parseStoredJson<Partial<AuthSecrets>>(stored, {});
  return { ...request, auth: { ...request.auth, ...values } };
}

/** Saves the draft to SQLite (auth secrets go to secure storage). */
export async function saveRequest(draft: RequestDraft): Promise<SavedRequest> {
  const name = draft.name.trim();
  if (!name) throw new Error('Request name is required.');
  const saved = await repository.upsertRequest({ ...draft, name });
  await writeAuthSecrets(saved.id, draft);
  return { ...saved, auth: draft.auth };
}

export async function loadRequest(id: string): Promise<SavedRequest | null> {
  const request = await repository.getRequest(id);
  return request ? withAuthSecrets(request) : null;
}

export async function duplicateRequest(id: string): Promise<SavedRequest> {
  const original = await loadRequest(id);
  if (!original) throw new Error('Request not found.');
  return saveRequest({ ...original, id: null, name: `${original.name} copy` });
}

export async function deleteRequest(id: string): Promise<void> {
  await repository.deleteRequest(id);
  await secrets().remove(secretKeys.requestAuth(id));
}

/** Deletes a collection, its requests, and their stored auth secrets. */
export async function deleteCollection(collectionId: string): Promise<void> {
  const ids = await repository.listRequestIdsInCollection(collectionId);
  await collectionRepository.deleteCollection(collectionId);
  for (const id of ids) await secrets().remove(secretKeys.requestAuth(id));
}

/** Resolves environment variables and validates the draft. */
export async function prepareForSend(
  draft: RequestDraft,
  environmentId: string | null,
): Promise<PrepareResult> {
  const context = await loadVariableContext(environmentId);
  return prepareRequest(draft, context);
}

/**
 * Sends a prepared request and records a sanitized history entry when it
 * completes. History failures never hide the HTTP result.
 */
export function sendRequest(
  draft: RequestDraft,
  prepared: Extract<PrepareResult, { ok: true }>['request'],
  fetchImpl?: FetchLike,
): RunningRequest {
  const executedAt = nowIso();
  const running = executeRequest(prepared, fetchImpl);
  const promise = running.promise.then(async (outcome: HttpOutcome) => {
    try {
      await addHistoryEntry({
        id: uuid(),
        requestId: draft.id,
        method: prepared.method,
        url: redactUrl(prepared.url, prepared.sensitiveValues),
        snapshot: sanitizeDraft(draft, prepared.sensitiveValues),
        statusCode: outcome.ok ? outcome.response.status : null,
        durationMs: outcome.ok
          ? outcome.response.durationMs
          : outcome.error.durationMs,
        responseSize: outcome.ok ? outcome.response.sizeBytes : null,
        errorMessage: outcome.ok
          ? null
          : redactText(outcome.error.message, prepared.sensitiveValues),
        executedAt,
      });
    } catch {
      // Recording history is best-effort; the response is still shown.
    }
    return outcome;
  });
  return { promise, cancel: running.cancel };
}
