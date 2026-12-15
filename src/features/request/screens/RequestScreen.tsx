import { useRef, useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Banner } from '../../../components/Banner.js';
import { Button } from '../../../components/Button.js';
import { EmptyState } from '../../../components/EmptyState.js';
import { KeyValueEditor } from '../../../components/KeyValueEditor.js';
import { Loading } from '../../../components/Loading.js';
import { MethodBadge } from '../../../components/MethodBadge.js';
import { ConfirmModal } from '../../../components/Modal.js';
import { Tabs } from '../../../components/Tabs.js';
import { TextField } from '../../../components/TextField.js';
import type { RunningRequest } from '../../../lib/http.js';
import { EnvironmentSelector } from '../../environments/components/EnvironmentSelector.js';
import { ResponseViewer } from '../../response/components/ResponseViewer.js';
import type { HttpOutcome } from '../../response/response.types.js';
import { AuthEditor } from '../components/AuthEditor.js';
import { BodyEditor } from '../components/BodyEditor.js';
import { CurlExportModal } from '../components/CurlExportModal.js';
import { CurlImportModal } from '../components/CurlImportModal.js';
import { MethodPicker } from '../components/MethodPicker.js';
import { SaveRequestModal } from '../components/SaveRequestModal.js';
import { methodWarning } from '../http-methods.js';
import { activePairs } from '../request.builder.js';
import { generateCurl } from '../request.curl.js';
import { newDraft } from '../request.draft.js';
import {
  prepareForSend,
  saveRequest,
  sendRequest,
} from '../request.service.js';
import type { PreparedRequest, RequestDraft } from '../request.types.js';

type ConfigTab = 'params' | 'headers' | 'auth' | 'body';

const countLabel = (label: string, count: number) =>
  count > 0 ? `${label} (${count})` : label;

export function RequestScreen() {
  const {
    draft,
    setDraft,
    openDraft,
    activeEnvironmentId,
    notify,
    notifyError,
    bumpData,
  } = useAppState();
  const [configTab, setConfigTab] = useState<ConfigTab>('params');
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<HttpOutcome | null>(null);
  const [sending, setSending] = useState(false);
  const [showMethods, setShowMethods] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [curlExport, setCurlExport] = useState<{
    command: string;
    warnings: string[];
  } | null>(null);
  const [insecure, setInsecure] = useState<PreparedRequest | null>(null);
  const running = useRef<RunningRequest | null>(null);

  const update = (patch: Partial<RequestDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    if (errors.length) setErrors([]);
  };

  const execute = (prepared: PreparedRequest) => {
    setWarnings(prepared.warnings);
    setOutcome(null);
    setSending(true);
    const request = sendRequest(draft, prepared);
    running.current = request;
    request.promise.then((result) => {
      if (running.current !== request) return;
      running.current = null;
      setOutcome(result);
      setSending(false);
      bumpData();
    });
  };

  const send = async () => {
    if (sending) return;
    setErrors([]);
    try {
      const result = await prepareForSend(draft, activeEnvironmentId);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      if (result.request.sendsCredentialsInsecurely)
        setInsecure(result.request);
      else execute(result.request);
    } catch (error) {
      notifyError(error);
    }
  };

  const persist = async (next: RequestDraft) => {
    try {
      const saved = await saveRequest(next);
      setDraft(() => ({ ...next, id: saved.id, name: saved.name }));
      bumpData();
      notify('Request saved');
    } catch (error) {
      notifyError(error);
    }
  };

  const onSaveTap = () => {
    if (draft.id) persist(draft);
    else setShowSave(true);
  };

  const exportCurl = async () => {
    'background only';
    if (exporting) return;
    setExporting(true);
    setErrors([]);
    try {
      const result = await prepareForSend(draft, activeEnvironmentId);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      setCurlExport({
        command: generateCurl(result.request),
        warnings: result.request.warnings,
      });
    } catch (error) {
      notifyError(error);
    } finally {
      setExporting(false);
    }
  };

  const warning = methodWarning(draft.method);

  return (
    <view className="screen">
      <view className="header-row">
        <EnvironmentSelector />
        <view className="row">
          <Button
            label="New"
            small
            variant="ghost"
            onTap={() => {
              openDraft(newDraft());
              setOutcome(null);
              setErrors([]);
              setWarnings([]);
            }}
          />
          <view className="spacer-s" />
          <Button label={draft.id ? 'Save' : 'Save…'} small onTap={onSaveTap} />
        </view>
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          <view className="row" style={{ marginBottom: '12px' }}>
            <Button
              label="Import cURL"
              small
              variant="ghost"
              disabled={sending}
              onTap={() => setShowImport(true)}
            />
            <view className="spacer-s" />
            <Button
              label={exporting ? 'Preparing…' : 'Copy as cURL'}
              small
              variant="ghost"
              disabled={exporting}
              onTap={exportCurl}
            />
          </view>
          <view className="row">
            <view className="grow">
              <TextField
                value={draft.name}
                placeholder="Request name"
                onChange={(name) => update({ name })}
              />
            </view>
            <view className="spacer-s" />
            <view style={{ width: '110px' }}>
              <TextField
                value={String(draft.timeoutMs)}
                placeholder="Timeout ms"
                numeric
                onChange={(value) => update({ timeoutMs: Number(value) || 0 })}
              />
            </view>
          </view>
          <view className="spacer-s" />
          <view className="row">
            <view
              className="method-button"
              bindtap={() => setShowMethods(true)}
            >
              <MethodBadge method={draft.method} />
            </view>
            <view className="grow">
              <TextField
                value={draft.url}
                placeholder="{{base_url}}/api/users"
                monospace
                onChange={(url) => update({ url })}
                onConfirm={send}
              />
            </view>
            <view className="spacer-s" />
            {sending ? (
              <Button
                label="Cancel"
                variant="danger"
                onTap={() => running.current?.cancel()}
              />
            ) : (
              <Button label="Send" variant="primary" onTap={send} />
            )}
          </view>
          {warning ? <Banner tone="warning" messages={[warning]} /> : null}
          <Banner tone="error" messages={errors} />

          <Tabs
            options={[
              {
                value: 'params',
                label: countLabel(
                  'Params',
                  activePairs(draft.queryParams).length,
                ),
              },
              {
                value: 'headers',
                label: countLabel('Headers', activePairs(draft.headers).length),
              },
              { value: 'auth', label: 'Auth' },
              { value: 'body', label: 'Body' },
            ]}
            value={configTab}
            onChange={setConfigTab}
          />
          <view className="column" style={{ paddingTop: '10px' }}>
            {configTab === 'params' ? (
              <KeyValueEditor
                rows={draft.queryParams}
                addLabel="Add parameter"
                onChange={(queryParams) => update({ queryParams })}
              />
            ) : null}
            {configTab === 'headers' ? (
              <KeyValueEditor
                rows={draft.headers}
                keyPlaceholder="Header"
                addLabel="Add header"
                onChange={(headers) => update({ headers })}
              />
            ) : null}
            {configTab === 'auth' ? (
              <AuthEditor
                auth={draft.auth}
                onChange={(auth) => update({ auth })}
              />
            ) : null}
            {configTab === 'body' ? (
              <BodyEditor draft={draft} onChange={update} />
            ) : null}
          </view>

          <text className="section-label">RESPONSE</text>
          <Banner tone="warning" messages={warnings} />
          {sending ? <Loading label="Sending request…" /> : null}
          {!sending && outcome === null ? (
            <EmptyState
              title="No response yet"
              message="Enter a URL and tap Send. Use {{variables}} from the active environment."
            />
          ) : null}
          {!sending && outcome && !outcome.ok ? (
            <Banner tone="error" messages={[outcome.error.message]} />
          ) : null}
          {!sending && outcome?.ok ? (
            <ResponseViewer
              response={outcome.response}
              onCopied={() => notify('Copied to clipboard')}
              onError={notifyError}
            />
          ) : null}
        </view>
      </scroll-view>

      {showImport ? (
        <CurlImportModal
          onClose={() => setShowImport(false)}
          onImport={(imported) => {
            'background only';
            openDraft(imported);
            setShowImport(false);
            setOutcome(null);
            setErrors([]);
            setWarnings([]);
            setConfigTab(imported.bodyType === 'none' ? 'params' : 'body');
            notify('cURL imported as a new request');
          }}
        />
      ) : null}
      {curlExport ? (
        <CurlExportModal
          command={curlExport.command}
          warnings={curlExport.warnings}
          onClose={() => setCurlExport(null)}
          onCopied={() => {
            'background only';
            setCurlExport(null);
            notify('cURL copied to clipboard');
          }}
          onError={notifyError}
        />
      ) : null}
      {showMethods ? (
        <MethodPicker
          current={draft.method}
          onClose={() => setShowMethods(false)}
          onSelect={(method) => {
            update({ method });
            setShowMethods(false);
          }}
        />
      ) : null}
      {showSave ? (
        <SaveRequestModal
          initialName={draft.name}
          initialCollectionId={draft.collectionId}
          onClose={() => setShowSave(false)}
          onError={notifyError}
          onSave={(name, collectionId) => {
            setShowSave(false);
            persist({ ...draft, name, collectionId });
          }}
        />
      ) : null}
      {insecure ? (
        <ConfirmModal
          title="Unencrypted connection"
          message="This request sends credentials over plain HTTP. Anyone on the network could read them. Send anyway?"
          confirmLabel="Send anyway"
          danger
          onCancel={() => setInsecure(null)}
          onConfirm={() => {
            const prepared = insecure;
            setInsecure(null);
            execute(prepared);
          }}
        />
      ) : null}
    </view>
  );
}
