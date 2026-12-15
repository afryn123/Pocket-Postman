export interface HttpResponse {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
  sizeBytes: number;
  durationMs: number;
}

export type HttpErrorKind =
  | 'timeout'
  | 'cancelled'
  | 'network'
  | 'ssl'
  | 'unsupported-method'
  | 'unknown';

export interface HttpError {
  kind: HttpErrorKind;
  message: string;
  durationMs: number;
}

export type HttpOutcome =
  | { ok: true; response: HttpResponse }
  | { ok: false; error: HttpError };
