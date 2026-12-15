import { db } from '../../database/client.js';
import { parseStoredJson } from '../../utils/json.js';
import type { RequestDraft } from '../request/request.types.js';
import { HISTORY_LIMIT, type HistoryEntry } from './history.types.js';

interface HistoryRow {
  id: string;
  request_id: string | null;
  method: string;
  url: string;
  request_snapshot: string | null;
  status_code: number | null;
  duration_ms: number | null;
  response_size: number | null;
  error_message: string | null;
  executed_at: string;
}

const toEntry = (row: HistoryRow): HistoryEntry => ({
  id: row.id,
  requestId: row.request_id,
  method: row.method,
  url: row.url,
  snapshot: parseStoredJson<RequestDraft | null>(row.request_snapshot, null),
  statusCode: row.status_code,
  durationMs: row.duration_ms,
  responseSize: row.response_size,
  errorMessage: row.error_message,
  executedAt: row.executed_at,
});

/** Inserts an entry and trims history to the newest HISTORY_LIMIT rows. */
export async function addHistoryEntry(entry: HistoryEntry): Promise<void> {
  await db().batch([
    {
      sql: `INSERT INTO request_history
        (id, request_id, method, url, request_snapshot, status_code, duration_ms, response_size, error_message, executed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        entry.id,
        entry.requestId,
        entry.method,
        entry.url,
        entry.snapshot ? JSON.stringify(entry.snapshot) : null,
        entry.statusCode,
        entry.durationMs,
        entry.responseSize,
        entry.errorMessage,
        entry.executedAt,
      ],
    },
    {
      sql: `DELETE FROM request_history WHERE id NOT IN (
        SELECT id FROM request_history ORDER BY executed_at DESC, rowid DESC LIMIT ?
      )`,
      params: [HISTORY_LIMIT],
    },
  ]);
}

export interface HistoryFilter {
  search?: string;
  method?: string | null;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listHistory(
  filter: HistoryFilter = {},
): Promise<HistoryEntry[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.search?.trim()) {
    where.push("url LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(filter.search.trim())}%`);
  }
  if (filter.method) {
    where.push('method = ?');
    params.push(filter.method);
  }
  const rows = await db().query<HistoryRow>(
    `SELECT * FROM request_history ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY executed_at DESC, rowid DESC LIMIT ?`,
    [...params, HISTORY_LIMIT],
  );
  return rows.map(toEntry);
}

/** Distinct methods present in history, for the filter chips. */
export async function listHistoryMethods(): Promise<string[]> {
  const rows = await db().query<{ method: string }>(
    'SELECT DISTINCT method FROM request_history ORDER BY method',
  );
  return rows.map((row) => row.method);
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  await db().run('DELETE FROM request_history WHERE id = ?', [id]);
}

export async function clearHistory(): Promise<void> {
  await db().run('DELETE FROM request_history');
}
