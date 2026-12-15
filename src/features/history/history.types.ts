import type { RequestDraft } from '../request/request.types.js';

export interface HistoryEntry {
  id: string;
  requestId: string | null;
  method: string;
  /** Resolved URL with sensitive values redacted. */
  url: string;
  /** Sanitized, unresolved request draft that can be reopened. */
  snapshot: RequestDraft | null;
  statusCode: number | null;
  durationMs: number | null;
  responseSize: number | null;
  errorMessage: string | null;
  executedAt: string;
}

export const HISTORY_LIMIT = 500;
export const REDACTED = '••••••';
