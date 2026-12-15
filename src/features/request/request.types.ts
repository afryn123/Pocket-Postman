export interface KeyValue {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export type AuthType = 'none' | 'bearer' | 'basic' | 'apikey';

export interface AuthConfig {
  type: AuthType;
  bearerToken: string;
  basicUsername: string;
  basicPassword: string;
  apiKeyName: string;
  apiKeyValue: string;
  apiKeyLocation: 'header' | 'query';
}

/** Auth fields kept in secure storage instead of SQLite. */
export type AuthSecrets = Pick<
  AuthConfig,
  'bearerToken' | 'basicPassword' | 'apiKeyValue'
>;

export type BodyType =
  | 'none'
  | 'json'
  | 'text'
  | 'form-urlencoded'
  | 'multipart';

/** The editable request shown on the Request screen. */
export interface RequestDraft {
  /** Saved request id, or null for an unsaved request. */
  id: string | null;
  collectionId: string | null;
  name: string;
  method: string;
  url: string;
  queryParams: KeyValue[];
  headers: KeyValue[];
  auth: AuthConfig;
  bodyType: BodyType;
  /** Raw body for `json` and `text`. */
  bodyText: string;
  /** Fields for `form-urlencoded` and `multipart`. */
  bodyFields: KeyValue[];
  timeoutMs: number;
}

export interface SavedRequest extends RequestDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** A fully resolved request ready for the network layer. */
export interface PreparedRequest {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
  timeoutMs: number;
  /** Resolved secret values that must never be persisted or logged. */
  sensitiveValues: string[];
  /** Notes shown to the user, e.g. a body ignored for GET. */
  warnings: string[];
  /** True when credentials would travel over plain HTTP. */
  sendsCredentialsInsecurely: boolean;
}

export const DEFAULT_TIMEOUT_MS = 30_000;
export const MIN_TIMEOUT_MS = 1_000;
export const MAX_TIMEOUT_MS = 600_000;

export const EMPTY_AUTH: AuthConfig = {
  type: 'none',
  bearerToken: '',
  basicUsername: '',
  basicPassword: '',
  apiKeyName: 'X-API-Key',
  apiKeyValue: '',
  apiKeyLocation: 'header',
};

export const BODY_TYPE_LABELS: Record<BodyType, string> = {
  none: 'None',
  json: 'JSON',
  text: 'Text',
  'form-urlencoded': 'URL Encoded',
  multipart: 'Multipart',
};

export const AUTH_TYPE_LABELS: Record<AuthType, string> = {
  none: 'No Auth',
  bearer: 'Bearer',
  basic: 'Basic',
  apikey: 'API Key',
};
