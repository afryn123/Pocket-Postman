import { useEffect, useState } from '@lynx-js/react';

import { Button } from '../../../components/Button.js';
import { Modal } from '../../../components/Modal.js';
import { Chips } from '../../../components/Tabs.js';
import { TextField } from '../../../components/TextField.js';
import {
  createCollection,
  listCollections,
} from '../../collections/collection.repository.js';
import type { Collection } from '../../collections/collection.types.js';

const NO_COLLECTION = '__none__';

export function SaveRequestModal({
  initialName,
  initialCollectionId,
  onSave,
  onClose,
  onError,
}: {
  initialName: string;
  initialCollectionId: string | null;
  onSave: (name: string, collectionId: string | null) => void;
  onClose: () => void;
  onError: (error: unknown) => void;
}) {
  const [name, setName] = useState(initialName);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionId, setCollectionId] = useState(
    initialCollectionId ?? NO_COLLECTION,
  );
  const [newCollection, setNewCollection] = useState('');

  useEffect(() => {
    listCollections().then(setCollections).catch(onError);
  }, [onError]);

  const addCollection = async () => {
    const trimmed = newCollection.trim();
    if (!trimmed) return;
    try {
      const created = await createCollection(trimmed);
      setCollections((list) => [...list, created]);
      setCollectionId(created.id);
      setNewCollection('');
    } catch (error) {
      onError(error);
    }
  };

  return (
    <Modal title="Save request" onClose={onClose}>
      <TextField label="Name" value={name} onChange={setName} />
      <text className="section-label">COLLECTION</text>
      <Chips
        options={[
          { value: NO_COLLECTION, label: 'No collection' },
          ...collections.map((c) => ({ value: c.id, label: c.name })),
        ]}
        value={collectionId}
        onChange={setCollectionId}
      />
      <view className="row">
        <view className="grow">
          <TextField
            value={newCollection}
            placeholder="New collection name"
            onChange={setNewCollection}
            onConfirm={addCollection}
          />
        </view>
        <view className="spacer-s" />
        <Button label="Create" small onTap={addCollection} />
      </view>
      <view className="modal-actions">
        <Button label="Cancel" variant="ghost" onTap={onClose} />
        <view className="spacer-s" />
        <Button
          label="Save"
          variant="primary"
          disabled={name.trim().length === 0}
          onTap={() =>
            onSave(
              name.trim(),
              collectionId === NO_COLLECTION ? null : collectionId,
            )
          }
        />
      </view>
    </Modal>
  );
}
