import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from '@lynx-js/react';

import { newDraft } from '../features/request/request.draft.js';
import type { RequestDraft } from '../features/request/request.types.js';
import {
  SETTING_KEYS,
  setSetting,
} from '../features/settings/settings.repository.js';
import { errorMessage } from '../utils/format.js';
import type { TabId } from './navigation.js';

export type Theme = 'dark' | 'light';

export interface Toast {
  message: string;
  tone: 'info' | 'error';
}

interface AppStateValue {
  tab: TabId;
  setTab: (tab: TabId) => void;
  draft: RequestDraft;
  setDraft: (update: (draft: RequestDraft) => RequestDraft) => void;
  /** Loads a request into the editor and switches to the Request tab. */
  openDraft: (draft: RequestDraft) => void;
  activeEnvironmentId: string | null;
  setActiveEnvironment: (id: string | null) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toast: Toast | null;
  notify: (message: string, tone?: Toast['tone']) => void;
  notifyError: (error: unknown) => void;
  /** Incremented after writes so list screens reload. */
  dataVersion: number;
  bumpData: () => void;
}

const AppStateContext = createContext<AppStateValue | null>(null);

export interface InitialAppState {
  activeEnvironmentId: string | null;
  theme: Theme;
}

export function AppStateProvider({
  initial,
  children,
}: {
  initial: InitialAppState;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<TabId>('request');
  const [draft, setDraftState] = useState<RequestDraft>(newDraft);
  const [activeEnvironmentId, setActiveEnvironmentId] = useState(
    initial.activeEnvironmentId,
  );
  const [theme, setThemeState] = useState<Theme>(initial.theme);
  const [toast, setToast] = useState<Toast | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback(
    (message: string, tone: Toast['tone'] = 'info') => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setToast({ message, tone });
      toastTimer.current = setTimeout(() => setToast(null), 3000);
    },
    [],
  );

  const notifyError = useCallback(
    (error: unknown) => notify(errorMessage(error), 'error'),
    [notify],
  );

  const persist = useCallback(
    (key: Parameters<typeof setSetting>[0], value: string | null) => {
      setSetting(key, value).catch(notifyError);
    },
    [notifyError],
  );

  const value = useMemo<AppStateValue>(
    () => ({
      tab,
      setTab,
      draft,
      setDraft: (update) => setDraftState(update),
      openDraft: (next) => {
        setDraftState(next);
        setTab('request');
      },
      activeEnvironmentId,
      setActiveEnvironment: (id) => {
        setActiveEnvironmentId(id);
        persist(SETTING_KEYS.activeEnvironmentId, id);
      },
      theme,
      setTheme: (next) => {
        setThemeState(next);
        persist(SETTING_KEYS.theme, next);
      },
      toast,
      notify,
      notifyError,
      dataVersion,
      bumpData: () => setDataVersion((v) => v + 1),
    }),
    [
      tab,
      draft,
      activeEnvironmentId,
      theme,
      toast,
      notify,
      notifyError,
      dataVersion,
      persist,
    ],
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateValue {
  const value = useContext(AppStateContext);
  if (!value)
    throw new Error('useAppState must be used inside AppStateProvider');
  return value;
}
