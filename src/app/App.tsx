import { useEffect, useState } from '@lynx-js/react';
import { Loading } from '../components/Loading.js';
import { initDatabase } from '../database/client.js';
import { CollectionsScreen } from '../features/collections/screens/CollectionsScreen.js';
import { getEnvironment } from '../features/environments/environment.repository.js';
import { EnvironmentsScreen } from '../features/environments/screens/EnvironmentsScreen.js';
import { HistoryScreen } from '../features/history/screens/HistoryScreen.js';
import { RequestScreen } from '../features/request/screens/RequestScreen.js';
import { SettingsScreen } from '../features/settings/screens/SettingsScreen.js';
import {
  getSetting,
  SETTING_KEYS,
} from '../features/settings/settings.repository.js';
import { errorMessage } from '../utils/format.js';
import {
  AppStateProvider,
  type InitialAppState,
  useAppState,
} from './AppState.js';
import { TABS } from './navigation.js';

import '../styles/tokens.css';
import '../styles/global.css';

type Boot =
  | { status: 'loading' }
  | { status: 'ready'; initial: InitialAppState }
  | { status: 'failed'; message: string };

async function boot(): Promise<InitialAppState> {
  await initDatabase();
  const theme =
    (await getSetting(SETTING_KEYS.theme)) === 'light' ? 'light' : 'dark';
  let activeEnvironmentId = await getSetting(SETTING_KEYS.activeEnvironmentId);
  // The active environment may have been deleted.
  if (activeEnvironmentId && !(await getEnvironment(activeEnvironmentId))) {
    activeEnvironmentId = null;
  }
  return { theme, activeEnvironmentId };
}

export function App() {
  const [state, setState] = useState<Boot>({ status: 'loading' });

  useEffect(() => {
    boot()
      .then((initial) => setState({ status: 'ready', initial }))
      .catch((error: unknown) =>
        setState({ status: 'failed', message: errorMessage(error) }),
      );
  }, []);

  if (state.status === 'ready') {
    return (
      <AppStateProvider initial={state.initial}>
        <Shell />
      </AppStateProvider>
    );
  }

  return (
    <view className="app theme-dark">
      {state.status === 'loading' ? (
        <Loading label="Opening database…" />
      ) : (
        <view className="empty">
          <text className="empty-title">Pocket Postman could not start</text>
          <text className="empty-message">{state.message}</text>
        </view>
      )}
    </view>
  );
}

function Shell() {
  const { tab, setTab, theme, toast } = useAppState();

  return (
    <view className={`app theme-${theme}`}>
      {/* The Request screen stays mounted so its response survives tab switches. */}
      <view
        className="screen"
        style={{ display: tab === 'request' ? 'flex' : 'none' }}
      >
        <RequestScreen />
      </view>
      {tab !== 'request' ? (
        <view className="screen">
          {tab === 'collections' && <CollectionsScreen />}
          {tab === 'environments' && <EnvironmentsScreen />}
          {tab === 'history' && <HistoryScreen />}
          {tab === 'settings' && <SettingsScreen />}
        </view>
      ) : null}
      <view className="bottom-nav">
        {TABS.map((item) => (
          <view
            key={item.id}
            className={`nav-item${item.id === tab ? ' nav-active' : ''}`}
            bindtap={() => setTab(item.id)}
          >
            <text className="nav-icon">{item.icon}</text>
            <text className="nav-label">{item.label}</text>
          </view>
        ))}
      </view>
      {toast ? (
        <view
          className={`toast${toast.tone === 'error' ? ' toast-error' : ''}`}
        >
          <text className="banner-text">{toast.message}</text>
        </view>
      ) : null}
    </view>
  );
}
