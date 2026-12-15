import { isStandardMethod } from '../features/request/http-methods.js';
import type { PreparedRequest } from '../features/request/request.types.js';
import type {
  HttpError,
  HttpErrorKind,
  HttpOutcome,
} from '../features/response/response.types.js';
import { utf8ByteLength } from '../utils/encoding.js';
import { errorMessage, statusText } from '../utils/format.js';

export interface FetchResponseLike {
  status: number;
  statusText: string;
  headers: { forEach(callback: (value: string, key: string) => void): void };
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: [string, string][]; body?: string },
) => Promise<FetchResponseLike>;

export interface RunningRequest {
  promise: Promise<HttpOutcome>;
  /**
   * Stops waiting for the response. Lynx fetch has no AbortController, so the
   * native request may still finish in the background; its result is ignored.
   */
  cancel(): void;
}

class StopError extends Error {
  constructor(readonly kind: 'timeout' | 'cancelled') {
    super(kind);
  }
}

/** Maps a native error message to a user-facing category. */
export function classifyError(
  message: string,
  method: string,
): { kind: HttpErrorKind; message: string } {
  if (/ssl|tls|certificate|handshake|trust/i.test(message)) {
    return {
      kind: 'ssl',
      message: `Secure connection failed: ${message}. Certificate verification is enforced; check the server certificate.`,
    };
  }
  if (
    /method/i.test(message) ||
    (!isStandardMethod(method) &&
      /invalid|unsupported|not allowed/i.test(message))
  ) {
    return {
      kind: 'unsupported-method',
      message: `The native networking layer rejected the ${method} method: ${message}`,
    };
  }
  if (/timed? ?out|timeout/i.test(message)) {
    return { kind: 'timeout', message: `Request timed out: ${message}` };
  }
  if (
    /network|host|resolve|connect|refused|unreachable|offline|internet|dns/i.test(
      message,
    )
  ) {
    return { kind: 'network', message: `Network error: ${message}` };
  }
  return { kind: 'unknown', message };
}

function defaultFetch(): FetchLike {
  if (typeof fetch !== 'function') {
    throw new Error(
      'fetch is unavailable. Lynx 2.18+ with the HTTP service registered in the host app is required.',
    );
  }
  return fetch as unknown as FetchLike;
}

/** Executes a prepared request with timeout and cancellation. */
export function executeRequest(
  request: PreparedRequest,
  fetchImpl?: FetchLike,
): RunningRequest {
  const started = Date.now();
  let stop: (error: StopError) => void = () => {};
  const stopped = new Promise<never>((_, reject) => {
    stop = reject;
  });
  const timer = setTimeout(
    () => stop(new StopError('timeout')),
    request.timeoutMs,
  );

  const run = async (): Promise<HttpOutcome> => {
    const doFetch = fetchImpl ?? defaultFetch();
    const init: Parameters<FetchLike>[1] = {
      method: request.method,
      headers: request.headers,
    };
    if (request.body !== null) init.body = request.body;

    const response = await doFetch(request.url, init);
    const body = await response.text();
    const headers: [string, string][] = [];
    response.headers?.forEach?.((value, key) => {
      headers.push([key, value]);
    });
    return {
      ok: true,
      response: {
        status: response.status,
        statusText: statusText(response.status, response.statusText),
        headers,
        body,
        sizeBytes: utf8ByteLength(body),
        durationMs: Date.now() - started,
      },
    };
  };

  const promise = Promise.race([run(), stopped])
    .catch((error: unknown): HttpOutcome => {
      const durationMs = Date.now() - started;
      let result: HttpError;
      if (error instanceof StopError) {
        result = {
          kind: error.kind,
          durationMs,
          message:
            error.kind === 'timeout'
              ? `Request timed out after ${request.timeoutMs} ms.`
              : 'Request cancelled.',
        };
      } else {
        result = {
          ...classifyError(errorMessage(error), request.method),
          durationMs,
        };
      }
      return { ok: false, error: result };
    })
    .finally(() => clearTimeout(timer));

  return { promise, cancel: () => stop(new StopError('cancelled')) };
}
