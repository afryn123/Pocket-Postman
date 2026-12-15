import { useCallback, useEffect, useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Button, IconButton } from '../../../components/Button.js';
import { EmptyState } from '../../../components/EmptyState.js';
import { Loading } from '../../../components/Loading.js';
import { MethodBadge } from '../../../components/MethodBadge.js';
import { ConfirmModal, Modal } from '../../../components/Modal.js';
import { TextField } from '../../../components/TextField.js';
import { listRequests, moveRequest } from '../../request/request.repository.js';
import {
  deleteCollection,
  deleteRequest,
  duplicateRequest,
  loadRequest,
} from '../../request/request.service.js';
import type { SavedRequest } from '../../request/request.types.js';
import {
  createCollection,
  listCollections,
  renameCollection,
} from '../collection.repository.js';
import type { Collection } from '../collection.types.js';

type Dialog =
  | { kind: 'create' }
  | { kind: 'rename'; collection: Collection }
  | { kind: 'delete-collection'; collection: Collection }
  | { kind: 'request-actions'; request: SavedRequest }
  | { kind: 'move'; request: SavedRequest }
  | { kind: 'delete-request'; request: SavedRequest };

function matches(text: string, query: string) {
  return text.toLowerCase().includes(query);
}

export function CollectionsScreen() {
  const { openDraft, notify, notifyError, dataVersion, bumpData } =
    useAppState();
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [requests, setRequests] = useState<SavedRequest[]>([]);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [nameInput, setNameInput] = useState('');

  const reload = useCallback(() => {
    Promise.all([listCollections(), listRequests()])
      .then(([c, r]) => {
        setCollections(c);
        setRequests(r);
      })
      .catch(notifyError);
  }, [notifyError]);

  useEffect(reload, [reload, dataVersion]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setDialog(null);
    try {
      await action();
      bumpData();
      notify(message);
    } catch (error) {
      notifyError(error);
    }
  };

  const open = async (request: SavedRequest) => {
    try {
      const loaded = await loadRequest(request.id);
      if (loaded) openDraft(loaded);
    } catch (error) {
      notifyError(error);
    }
  };

  if (collections === null) return <Loading />;

  const query = search.trim().toLowerCase();
  const requestMatches = (r: SavedRequest) =>
    !query ||
    matches(r.name, query) ||
    matches(r.url, query) ||
    matches(r.method, query);

  const groups: { collection: Collection | null; items: SavedRequest[] }[] = [
    ...collections.map((collection) => ({
      collection,
      items: requests.filter((r) => r.collectionId === collection.id),
    })),
    {
      collection: null,
      items: requests.filter((r) => r.collectionId === null),
    },
  ]
    .map((group) => ({
      collection: group.collection,
      items:
        query && group.collection && matches(group.collection.name, query)
          ? group.items
          : group.items.filter(requestMatches),
    }))
    .filter(
      (group) =>
        group.items.length > 0 ||
        (group.collection !== null &&
          (!query || matches(group.collection.name, query))),
    );

  const openDialogWithName = (next: Dialog, name: string) => {
    setNameInput(name);
    setDialog(next);
  };

  return (
    <view className="screen">
      <view className="header-row">
        <text className="screen-title">Collections</text>
        <Button
          label="+ New"
          small
          variant="primary"
          onTap={() => openDialogWithName({ kind: 'create' }, '')}
        />
      </view>
      <view style={{ padding: '0 12px' }}>
        <TextField
          value={search}
          placeholder="Search collections and requests"
          onChange={setSearch}
        />
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          {groups.length === 0 ? (
            query ? (
              <EmptyState
                title="No matches"
                message={`Nothing matches "${search}".`}
              />
            ) : (
              <EmptyState
                title="No collections yet"
                message="Group saved requests into collections."
                actionLabel="Create collection"
                onAction={() => openDialogWithName({ kind: 'create' }, '')}
              />
            )
          ) : null}
          {groups.map(({ collection, items }) => {
            const id = collection?.id ?? 'unsorted';
            const isOpen = query.length > 0 || (expanded[id] ?? true);
            return (
              <view key={id} className="card">
                <view className="row">
                  <view
                    className="row grow"
                    bindtap={() => setExpanded({ ...expanded, [id]: !isOpen })}
                  >
                    <text className="list-title">{`${isOpen ? '▾' : '▸'} ${collection?.name ?? 'Unsorted'}`}</text>
                    <text className="muted">{`  ${items.length}`}</text>
                  </view>
                  {collection ? (
                    <view className="row">
                      <IconButton
                        icon="✎"
                        onTap={() =>
                          openDialogWithName(
                            { kind: 'rename', collection },
                            collection.name,
                          )
                        }
                      />
                      <IconButton
                        icon="🗑"
                        onTap={() =>
                          setDialog({ kind: 'delete-collection', collection })
                        }
                      />
                    </view>
                  ) : null}
                </view>
                {isOpen
                  ? items.map((request) => (
                      <view
                        key={request.id}
                        className="list-row"
                        bindtap={() => open(request)}
                      >
                        <view style={{ width: '64px' }}>
                          <MethodBadge method={request.method} />
                        </view>
                        <view className="column grow">
                          <text className="list-title">{request.name}</text>
                          <text className="list-subtitle mono" text-maxline="1">
                            {request.url || '(no URL)'}
                          </text>
                        </view>
                        <IconButton
                          icon="⋯"
                          onTap={() =>
                            setDialog({ kind: 'request-actions', request })
                          }
                        />
                      </view>
                    ))
                  : null}
                {isOpen && items.length === 0 ? (
                  <text className="muted">
                    No requests. Save one from the Request tab.
                  </text>
                ) : null}
              </view>
            );
          })}
        </view>
      </scroll-view>

      {dialog?.kind === 'create' || dialog?.kind === 'rename' ? (
        <Modal
          title={
            dialog.kind === 'create' ? 'New collection' : 'Rename collection'
          }
          onClose={() => setDialog(null)}
        >
          <TextField
            value={nameInput}
            placeholder="Collection name"
            onChange={setNameInput}
          />
          <view className="modal-actions">
            <Button
              label="Cancel"
              variant="ghost"
              onTap={() => setDialog(null)}
            />
            <view className="spacer-s" />
            <Button
              label={dialog.kind === 'create' ? 'Create' : 'Rename'}
              variant="primary"
              disabled={nameInput.trim().length === 0}
              onTap={() =>
                dialog.kind === 'create'
                  ? run(
                      () => createCollection(nameInput.trim()),
                      'Collection created',
                    )
                  : run(
                      () =>
                        renameCollection(
                          dialog.collection.id,
                          nameInput.trim(),
                        ),
                      'Collection renamed',
                    )
              }
            />
          </view>
        </Modal>
      ) : null}

      {dialog?.kind === 'delete-collection' ? (
        <ConfirmModal
          title="Delete collection?"
          message={`"${dialog.collection.name}" and all of its requests will be deleted. History entries are kept.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={() =>
            run(
              () => deleteCollection(dialog.collection.id),
              'Collection deleted',
            )
          }
        />
      ) : null}

      {dialog?.kind === 'request-actions' ? (
        <Modal title={dialog.request.name} onClose={() => setDialog(null)}>
          <view
            className="list-row"
            bindtap={() =>
              run(
                () => duplicateRequest(dialog.request.id),
                'Request duplicated',
              )
            }
          >
            <text className="list-title">Duplicate</text>
          </view>
          <view
            className="list-row"
            bindtap={() => setDialog({ kind: 'move', request: dialog.request })}
          >
            <text className="list-title">Move to…</text>
          </view>
          <view
            className="list-row"
            bindtap={() =>
              setDialog({ kind: 'delete-request', request: dialog.request })
            }
          >
            <text className="list-title status-error">Delete</text>
          </view>
        </Modal>
      ) : null}

      {dialog?.kind === 'move' ? (
        <Modal title="Move to collection" onClose={() => setDialog(null)}>
          {[null, ...collections].map((target) => (
            <view
              key={target?.id ?? 'none'}
              className="list-row"
              bindtap={() =>
                run(
                  () => moveRequest(dialog.request.id, target?.id ?? null),
                  'Request moved',
                )
              }
            >
              <text className="list-title grow">
                {target?.name ?? 'Unsorted'}
              </text>
              {dialog.request.collectionId === (target?.id ?? null) ? (
                <text className="list-title">✓</text>
              ) : null}
            </view>
          ))}
        </Modal>
      ) : null}

      {dialog?.kind === 'delete-request' ? (
        <ConfirmModal
          title="Delete request?"
          message={`"${dialog.request.name}" will be deleted. History entries are kept.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={() =>
            run(() => deleteRequest(dialog.request.id), 'Request deleted')
          }
        />
      ) : null}
    </view>
  );
}
