/**
 * Typed access to the custom native modules implemented in the Android and
 * iOS host apps (see `android/` and `ios/`). Lynx itself does not ship SQLite,
 * secure storage or clipboard access, so the host app must register these.
 */

export type SqlValue = string | number | null;

export interface SqlStatement {
  sql: string;
  params: SqlValue[];
}

/**
 * Every native method takes only string arguments and answers through a
 * callback with one JSON string. Strings are the simplest type to pass across
 * the Lynx bridge identically on Android and iOS.
 */
export type JsonCallback = (json: string) => void;

/** Result shape of PocketDatabase calls. */
export interface NativeSqlResult {
  error?: string;
  rows?: Record<string, SqlValue>[];
  changes?: number;
}

/** Result shape of secure storage and clipboard calls. */
export interface NativeResult<T> {
  error?: string;
  value?: T;
}

export interface PocketDatabaseModule {
  /** Runs one statement. `paramsJson` is a JSON array of bound values. */
  execute(sql: string, paramsJson: string, callback: JsonCallback): void;
  /** `statementsJson` is a JSON array of {sql, params}; one transaction. */
  executeBatch(statementsJson: string, callback: JsonCallback): void;
  /** Closes and deletes the database file, then reopens an empty one. */
  deleteDatabase(callback: JsonCallback): void;
}

export interface PocketSecureStorageModule {
  setItem(key: string, value: string, callback: JsonCallback): void;
  getItem(key: string, callback: JsonCallback): void;
  removeItem(key: string, callback: JsonCallback): void;
  clear(callback: JsonCallback): void;
}

export interface PocketClipboardModule {
  setString(text: string, callback: JsonCallback): void;
}

interface PocketNativeModules {
  PocketDatabase?: PocketDatabaseModule;
  PocketSecureStorage?: PocketSecureStorageModule;
  PocketClipboard?: PocketClipboardModule;
}

export class NativeModuleMissingError extends Error {
  constructor(moduleName: string) {
    super(
      `Native module "${moduleName}" is not registered. Run Pocket Postman inside its own Android/iOS host app (see README), not in a generic Lynx Explorer.`,
    );
    this.name = 'NativeModuleMissingError';
  }
}

function modules(): PocketNativeModules {
  return typeof NativeModules === 'undefined'
    ? {}
    : (NativeModules as PocketNativeModules);
}

export function getNativeModule<K extends keyof PocketNativeModules>(
  name: K,
): NonNullable<PocketNativeModules[K]> {
  const module = modules()[name];
  if (!module) throw new NativeModuleMissingError(name);
  return module as NonNullable<PocketNativeModules[K]>;
}

/** Calls a native method and parses its JSON reply; rejects on `error`. */
export function callNativeJson<R extends { error?: string }>(
  invoke: (callback: JsonCallback) => void,
): Promise<R> {
  return new Promise((resolve, reject) => {
    try {
      invoke((json) => {
        let result: R;
        try {
          result = JSON.parse(json) as R;
        } catch {
          reject(new Error('Malformed reply from native module.'));
          return;
        }
        if (result.error) reject(new Error(result.error));
        else resolve(result);
      });
    } catch (error) {
      reject(error);
    }
  });
}

/** Calls a native method that replies with `{ value }`. */
export async function callNative<T>(
  invoke: (callback: JsonCallback) => void,
): Promise<T> {
  const result = await callNativeJson<NativeResult<T>>(invoke);
  return result.value as T;
}
