import { db } from '../../database/client.js';
import { nowIso, uuid } from '../../utils/id.js';
import type { Collection } from './collection.types.js';

interface CollectionRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

const toCollection = (row: CollectionRow): Collection => ({
  id: row.id,
  name: row.name,
  description: row.description,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function listCollections(): Promise<Collection[]> {
  const rows = await db().query<CollectionRow>(
    'SELECT * FROM collections ORDER BY name COLLATE NOCASE',
  );
  return rows.map(toCollection);
}

export async function createCollection(
  name: string,
  description: string | null = null,
): Promise<Collection> {
  const now = nowIso();
  const collection: Collection = {
    id: uuid(),
    name,
    description,
    createdAt: now,
    updatedAt: now,
  };
  await db().run(
    'INSERT INTO collections (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [collection.id, name, description, now, now],
  );
  return collection;
}

export async function renameCollection(id: string, name: string) {
  await db().run(
    'UPDATE collections SET name = ?, updated_at = ? WHERE id = ?',
    [name, nowIso(), id],
  );
}

/** Requests in the collection are removed by ON DELETE CASCADE. */
export async function deleteCollection(id: string): Promise<void> {
  await db().run('DELETE FROM collections WHERE id = ?', [id]);
}
