/**
 * Schema version 1. Each entry is a single SQL statement because the native
 * drivers execute one statement per call.
 */
export const SCHEMA_V1: string[] = [
  `CREATE TABLE collections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE requests (
    id TEXT PRIMARY KEY,
    collection_id TEXT REFERENCES collections(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    headers TEXT,
    query_params TEXT,
    auth_config TEXT,
    body_type TEXT,
    body TEXT,
    timeout_ms INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  'CREATE INDEX idx_requests_collection_id ON requests(collection_id)',
  'CREATE INDEX idx_requests_name ON requests(name)',
  `CREATE TABLE environments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE environment_variables (
    id TEXT PRIMARY KEY,
    environment_id TEXT NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value TEXT,
    is_secret INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (environment_id, key)
  )`,
  `CREATE TABLE request_history (
    id TEXT PRIMARY KEY,
    request_id TEXT REFERENCES requests(id) ON DELETE SET NULL,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    request_snapshot TEXT,
    status_code INTEGER,
    duration_ms INTEGER,
    response_size INTEGER,
    error_message TEXT,
    executed_at TEXT NOT NULL
  )`,
  'CREATE INDEX idx_history_executed_at ON request_history(executed_at)',
  'CREATE INDEX idx_history_method ON request_history(method)',
  'CREATE INDEX idx_history_request_id ON request_history(request_id)',
  `CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )`,
];
