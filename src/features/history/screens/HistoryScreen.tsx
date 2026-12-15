import { useCallback, useEffect, useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Button, IconButton } from '../../../components/Button.js';
import { EmptyState } from '../../../components/EmptyState.js';
import { Loading } from '../../../components/Loading.js';
import { MethodBadge } from '../../../components/MethodBadge.js';
import { ConfirmModal } from '../../../components/Modal.js';
import { Chips } from '../../../components/Tabs.js';
import { TextField } from '../../../components/TextField.js';
import {
  formatBytes,
  formatDuration,
  formatTimestamp,
} from '../../../utils/format.js';
import { newDraft } from '../../request/request.draft.js';
import { statusTone } from '../../response/response.format.js';
import {
  clearHistory,
  deleteHistoryEntry,
  listHistory,
  listHistoryMethods,
} from '../history.repository.js';
import type { HistoryEntry } from '../history.types.js';

const ALL = '__all__';

export function HistoryScreen() {
  const { openDraft, notify, notifyError, dataVersion, bumpData } =
    useAppState();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [methods, setMethods] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState(ALL);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(() => {
    Promise.all([
      listHistory({ search, method: method === ALL ? null : method }),
      listHistoryMethods(),
    ])
      .then(([list, available]) => {
        setEntries(list);
        setMethods(available);
      })
      .catch(notifyError);
  }, [search, method, notifyError]);

  useEffect(reload, [reload, dataVersion]);

  const reopen = (entry: HistoryEntry) => {
    // Reopened entries are unsaved copies; redacted secrets must be re-entered.
    const base = entry.snapshot ?? {
      ...newDraft(),
      method: entry.method,
      url: entry.url,
    };
    openDraft({ ...base, id: null });
  };

  const remove = async (id: string) => {
    try {
      await deleteHistoryEntry(id);
      bumpData();
    } catch (error) {
      notifyError(error);
    }
  };

  const clearAll = async () => {
    setConfirmClear(false);
    try {
      await clearHistory();
      bumpData();
      notify('History cleared');
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <view className="screen">
      <view className="header-row">
        <text className="screen-title">History</text>
        <Button
          label="Clear all"
          small
          variant="danger"
          disabled={!entries?.length}
          onTap={() => setConfirmClear(true)}
        />
      </view>
      <view className="column" style={{ padding: '0 12px' }}>
        <TextField
          value={search}
          placeholder="Search by URL"
          onChange={setSearch}
        />
        {methods.length > 0 ? (
          <view style={{ marginTop: '8px' }}>
            <Chips
              options={[
                { value: ALL, label: 'All' },
                ...methods.map((m) => ({ value: m, label: m })),
              ]}
              value={method}
              onChange={setMethod}
            />
          </view>
        ) : null}
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          {entries === null ? <Loading /> : null}
          {entries?.length === 0 ? (
            <EmptyState
              title={
                search || method !== ALL
                  ? 'No matching requests'
                  : 'No history yet'
              }
              message="Sent requests appear here. Response bodies and credentials are never stored."
            />
          ) : null}
          {entries?.map((entry) => (
            <view
              key={entry.id}
              className="list-row"
              bindtap={() => reopen(entry)}
            >
              <view style={{ width: '64px' }}>
                <MethodBadge method={entry.method} />
              </view>
              <view className="column grow">
                <text className="list-title mono" text-maxline="2">
                  {entry.url}
                </text>
                <view className="row" style={{ marginTop: '2px' }}>
                  {entry.statusCode !== null ? (
                    <text
                      className={`metric status-${statusTone(entry.statusCode)}`}
                    >
                      {String(entry.statusCode)}
                    </text>
                  ) : (
                    <text className="metric status-error">Failed</text>
                  )}
                  {entry.durationMs !== null ? (
                    <text className="metric">
                      {formatDuration(entry.durationMs)}
                    </text>
                  ) : null}
                  {entry.responseSize !== null ? (
                    <text className="metric">
                      {formatBytes(entry.responseSize)}
                    </text>
                  ) : null}
                  <text className="metric">
                    {formatTimestamp(entry.executedAt)}
                  </text>
                </view>
                {entry.errorMessage ? (
                  <text className="list-subtitle status-error" text-maxline="2">
                    {entry.errorMessage}
                  </text>
                ) : null}
              </view>
              <IconButton icon="✕" onTap={() => remove(entry.id)} />
            </view>
          ))}
        </view>
      </scroll-view>
      {confirmClear ? (
        <ConfirmModal
          title="Clear history?"
          message="All history entries will be permanently deleted."
          confirmLabel="Clear"
          danger
          onCancel={() => setConfirmClear(false)}
          onConfirm={clearAll}
        />
      ) : null}
    </view>
  );
}
