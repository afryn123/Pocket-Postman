import { callNative, getNativeModule } from './native-modules.js';

/**
 * Platform-backed secret storage (Android Keystore / iOS Keychain).
 * SQLite never stores these values in plaintext.
 */
export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}

export function createNativeSecretStore(): SecretStore {
  const native = () => getNativeModule('PocketSecureStorage');
  return {
    async get(key) {
      const value = await callNative<string | null>((cb) =>
        native().getItem(key, cb),
      );
      return value ?? null;
    },
    async set(key, value) {
      await callNative<null>((cb) => native().setItem(key, value, cb));
    },
    async remove(key) {
      await callNative<null>((cb) => native().removeItem(key, cb));
    },
    async clear() {
      await callNative<null>((cb) => native().clear(cb));
    },
  };
}

let store: SecretStore = createNativeSecretStore();

export function secrets(): SecretStore {
  return store;
}

/** Replaces the secret store (used by tests). */
export function setSecretStore(next: SecretStore): void {
  store = next;
}

export const secretKeys = {
  environmentVariable: (variableId: string) => `env-var:${variableId}`,
  requestAuth: (requestId: string) => `request-auth:${requestId}`,
};
