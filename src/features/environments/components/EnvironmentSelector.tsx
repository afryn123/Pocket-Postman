import { useEffect, useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Modal } from '../../../components/Modal.js';
import { listEnvironments } from '../environment.repository.js';
import type { Environment } from '../environment.types.js';

/** Compact active-environment selector shown on the Request screen. */
export function EnvironmentSelector() {
  const {
    activeEnvironmentId,
    setActiveEnvironment,
    dataVersion,
    notifyError,
  } = useAppState();
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    listEnvironments().then(setEnvironments).catch(notifyError);
  }, [dataVersion, notifyError]);

  const active = environments.find((e) => e.id === activeEnvironmentId);
  const choose = (id: string | null) => {
    setActiveEnvironment(id);
    setOpen(false);
  };

  return (
    <view>
      <view className="chip" bindtap={() => setOpen(true)}>
        <text className="chip-label">{`◎ ${active?.name ?? 'No environment'} ▾`}</text>
      </view>
      {open ? (
        <Modal title="Active environment" onClose={() => setOpen(false)}>
          <view className="list-row" bindtap={() => choose(null)}>
            <text className="list-title grow">No environment</text>
            {activeEnvironmentId === null ? (
              <text className="list-title">✓</text>
            ) : null}
          </view>
          {environments.map((environment) => (
            <view
              key={environment.id}
              className="list-row"
              bindtap={() => choose(environment.id)}
            >
              <text className="list-title grow">{environment.name}</text>
              {environment.id === activeEnvironmentId ? (
                <text className="list-title">✓</text>
              ) : null}
            </view>
          ))}
          {environments.length === 0 ? (
            <text className="muted">Create environments in the Envs tab.</text>
          ) : null}
        </Modal>
      ) : null}
    </view>
  );
}
