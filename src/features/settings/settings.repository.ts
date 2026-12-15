import { db } from '../../database/client.js';

export const SETTING_KEYS = {
  activeEnvironmentId: 'active_environment_id',
  theme: 'theme',
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

export async function getSetting(key: SettingKey): Promise<string | null> {
  const rows = await db().query<{ value: string | null }>(
    'SELECT value FROM settings WHERE key = ?',
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function setSetting(
  key: SettingKey,
  value: string | null,
): Promise<void> {
  await db().run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}
