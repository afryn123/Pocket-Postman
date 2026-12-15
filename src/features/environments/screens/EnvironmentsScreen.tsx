import { useCallback, useEffect, useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Banner } from '../../../components/Banner.js';
import { Button, IconButton } from '../../../components/Button.js';
import { Checkbox } from '../../../components/Checkbox.js';
import { EmptyState } from '../../../components/EmptyState.js';
import { Loading } from '../../../components/Loading.js';
import { ConfirmModal, Modal } from '../../../components/Modal.js';
import { TextField } from '../../../components/TextField.js';
import { uuid } from '../../../utils/id.js';
import {
  createEnvironment,
  listEnvironments,
  renameEnvironment,
} from '../environment.repository.js';
import {
  deleteEnvironment,
  loadVariables,
  saveVariables,
  validateVariables,
} from '../environment.service.js';
import type { Environment, EnvironmentVariable } from '../environment.types.js';

export function EnvironmentsScreen() {
  const {
    activeEnvironmentId,
    setActiveEnvironment,
    notify,
    notifyError,
    dataVersion,
    bumpData,
  } = useAppState();
  const [environments, setEnvironments] = useState<Environment[] | null>(null);
  const [editing, setEditing] = useState<Environment | null>(null);
  const [nameDialog, setNameDialog] = useState<{
    target: Environment | null;
    name: string;
  } | null>(null);
  const [toDelete, setToDelete] = useState<Environment | null>(null);

  const reload = useCallback(() => {
    listEnvironments().then(setEnvironments).catch(notifyError);
  }, [notifyError]);
  useEffect(reload, [reload, dataVersion]);

  const submitName = async () => {
    if (!nameDialog) return;
    const name = nameDialog.name.trim();
    if (!name) return;
    setNameDialog(null);
    try {
      if (nameDialog.target)
        await renameEnvironment(nameDialog.target.id, name);
      else {
        const created = await createEnvironment(name);
        if (environments?.length === 0) setActiveEnvironment(created.id);
      }
      bumpData();
    } catch (error) {
      notifyError(error);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    try {
      await deleteEnvironment(target.id);
      if (activeEnvironmentId === target.id) setActiveEnvironment(null);
      bumpData();
      notify('Environment deleted');
    } catch (error) {
      notifyError(error);
    }
  };

  if (editing) {
    return (
      <VariableEditor
        environment={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          bumpData();
          notify('Variables saved');
        }}
        onError={notifyError}
      />
    );
  }

  if (environments === null) return <Loading />;

  return (
    <view className="screen">
      <view className="header-row">
        <text className="screen-title">Environments</text>
        <Button
          label="+ New"
          small
          variant="primary"
          onTap={() => setNameDialog({ target: null, name: '' })}
        />
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          {environments.length === 0 ? (
            <EmptyState
              title="No environments"
              message="Create Development, Staging or Production environments and reference their variables as {{name}}."
              actionLabel="Create environment"
              onAction={() =>
                setNameDialog({ target: null, name: 'Development' })
              }
            />
          ) : null}
          {environments.map((environment) => {
            const active = environment.id === activeEnvironmentId;
            return (
              <view key={environment.id} className="card">
                <view className="row">
                  <view
                    className="column grow"
                    bindtap={() => setEditing(environment)}
                  >
                    <text className="list-title">{environment.name}</text>
                    <text className="list-subtitle">
                      {active
                        ? 'Active · tap to edit variables'
                        : 'Tap to edit variables'}
                    </text>
                  </view>
                  <Button
                    label={active ? 'Active' : 'Use'}
                    small
                    variant={active ? 'primary' : 'secondary'}
                    onTap={() =>
                      setActiveEnvironment(active ? null : environment.id)
                    }
                  />
                  <IconButton
                    icon="✎"
                    onTap={() =>
                      setNameDialog({
                        target: environment,
                        name: environment.name,
                      })
                    }
                  />
                  <IconButton icon="🗑" onTap={() => setToDelete(environment)} />
                </view>
              </view>
            );
          })}
        </view>
      </scroll-view>

      {nameDialog ? (
        <Modal
          title={nameDialog.target ? 'Rename environment' : 'New environment'}
          onClose={() => setNameDialog(null)}
        >
          <TextField
            value={nameDialog.name}
            placeholder="Environment name"
            onChange={(name) => setNameDialog({ ...nameDialog, name })}
            onConfirm={submitName}
          />
          <view className="modal-actions">
            <Button
              label="Cancel"
              variant="ghost"
              onTap={() => setNameDialog(null)}
            />
            <view className="spacer-s" />
            <Button
              label="Save"
              variant="primary"
              disabled={!nameDialog.name.trim()}
              onTap={submitName}
            />
          </view>
        </Modal>
      ) : null}
      {toDelete ? (
        <ConfirmModal
          title="Delete environment?"
          message={`"${toDelete.name}" and its variables (including secrets) will be deleted.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setToDelete(null)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </view>
  );
}

function VariableEditor({
  environment,
  onClose,
  onSaved,
  onError,
}: {
  environment: Environment;
  onClose: () => void;
  onSaved: () => void;
  onError: (error: unknown) => void;
}) {
  const [variables, setVariables] = useState<EnvironmentVariable[] | null>(
    null,
  );
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadVariables(environment.id).then(setVariables).catch(onError);
  }, [environment.id, onError]);

  if (variables === null) return <Loading />;

  const update = (id: string, patch: Partial<EnvironmentVariable>) => {
    setError(null);
    setVariables(variables.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  };

  const save = async () => {
    const rows = variables.filter((v) => v.key.trim() || v.value);
    const cleaned = rows.map((v) => ({ ...v, key: v.key.trim() }));
    const validation = validateVariables(cleaned);
    if (validation) {
      setError(validation);
      return;
    }
    setSaving(true);
    try {
      await saveVariables(environment.id, cleaned);
      setVariables(cleaned);
      onSaved();
    } catch (e) {
      onError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <view className="screen">
      <view className="header-row">
        <Button label="‹ Back" small variant="ghost" onTap={onClose} />
        <text className="list-title">{environment.name}</text>
        <Button
          label={saving ? 'Saving…' : 'Save'}
          small
          variant="primary"
          disabled={saving}
          onTap={save}
        />
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          <text className="muted">
            Reference variables as {'{{name}}'} in URLs, params, headers, auth
            and bodies. Secret values are stored in the device keychain/keystore
            and masked here.
          </text>
          <view className="spacer-m" />
          {variables.map((variable) => (
            <view key={variable.id} className="card">
              <view className="row">
                <view className="grow">
                  <TextField
                    value={variable.key}
                    placeholder="name"
                    monospace
                    onChange={(key) => update(variable.id, { key })}
                  />
                </view>
                <IconButton
                  icon="✕"
                  onTap={() =>
                    setVariables(variables.filter((v) => v.id !== variable.id))
                  }
                />
              </view>
              <view className="spacer-s" />
              <TextField
                key={`${variable.id}-${variable.isSecret && !revealed[variable.id] ? 'masked' : 'plain'}`}
                value={variable.value}
                placeholder="value"
                monospace
                secure={variable.isSecret && !revealed[variable.id]}
                onChange={(value) => update(variable.id, { value })}
              />
              <view className="row" style={{ marginTop: '6px' }}>
                <Checkbox
                  checked={variable.isSecret}
                  onChange={(isSecret) => update(variable.id, { isSecret })}
                />
                <text className="muted grow">Secret</text>
                {variable.isSecret ? (
                  <Button
                    label={revealed[variable.id] ? 'Hide' : 'Reveal'}
                    small
                    variant="ghost"
                    onTap={() =>
                      setRevealed({
                        ...revealed,
                        [variable.id]: !revealed[variable.id],
                      })
                    }
                  />
                ) : null}
              </view>
            </view>
          ))}
          {error ? <Banner tone="error" messages={[error]} /> : null}
          <view className="row">
            <Button
              label="+ Add variable"
              small
              onTap={() =>
                setVariables([
                  ...variables,
                  {
                    id: uuid(),
                    environmentId: environment.id,
                    key: '',
                    value: '',
                    isSecret: false,
                  },
                ])
              }
            />
          </view>
        </view>
      </scroll-view>
    </view>
  );
}
