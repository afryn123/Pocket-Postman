import { callNative, getNativeModule } from './native-modules.js';

export async function copyToClipboard(text: string): Promise<void> {
  const clipboard = getNativeModule('PocketClipboard');
  await callNative<null>((cb) => clipboard.setString(text, cb));
}
