import { useState } from '@lynx-js/react';

import { useAppState } from '../../../app/AppState.js';
import { Button } from '../../../components/Button.js';
import { ConfirmModal } from '../../../components/Modal.js';
import { Chips } from '../../../components/Tabs.js';
import { resetDatabase } from '../../../database/client.js';
import { secrets } from '../../../lib/secure-storage.js';
import { HISTORY_LIMIT } from '../../history/history.types.js';
import { newDraft } from '../../request/request.draft.js';

export function SettingsScreen() {
  const {
    theme,
    setTheme,
    setActiveEnvironment,
    openDraft,
    notify,
    notifyError,
    bumpData,
    setTab,
  } = useAppState();
  const [confirmReset, setConfirmReset] = useState(false);

  const clearAllData = async () => {
    setConfirmReset(false);
    try {
      await resetDatabase();
      await secrets().clear();
      setActiveEnvironment(null);
      setTheme(theme); // re-persist the theme in the fresh database
      openDraft(newDraft());
      setTab('settings');
      bumpData();
      notify('All local data deleted');
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <view className="screen">
      <view className="header-row">
        <text className="screen-title">Settings</text>
      </view>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-content">
          <text className="section-label">APPEARANCE</text>
          <Chips
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            value={theme}
            onChange={setTheme}
          />

          <text className="section-label">PRIVACY & SECURITY</text>
          <view className="card">
            <text className="banner-text">
              • All data stays on this device. No accounts, sync or analytics.
            </text>
            <text className="banner-text">
              • Secret variables and auth credentials are stored in the platform
              keychain/keystore.
            </text>
            <text className="banner-text">{`• History keeps the latest ${HISTORY_LIMIT} requests without response bodies or credentials.`}</text>
            <text className="banner-text">
              • TLS certificates are always verified.
            </text>
          </view>

          <text className="section-label">DATA</text>
          <view className="row">
            <Button
              label="Delete all local data"
              variant="danger"
              onTap={() => setConfirmReset(true)}
            />
          </view>

          <text className="section-label">ABOUT</text>
          <text className="muted">Pocket Postman 1.0.0 · Built with Lynx</text>
        </view>
      </scroll-view>
      {confirmReset ? (
        <ConfirmModal
          title="Delete all data?"
          message="Collections, requests, environments, secrets, history and settings will be permanently deleted."
          confirmLabel="Delete everything"
          danger
          onCancel={() => setConfirmReset(false)}
          onConfirm={clearAllData}
        />
      ) : null}
    </view>
  );
}
