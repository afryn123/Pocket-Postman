export type TabId =
  | 'request'
  | 'collections'
  | 'environments'
  | 'history'
  | 'settings';

export const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'request', label: 'Request', icon: '⚡' },
  { id: 'collections', label: 'Collections', icon: '▤' },
  { id: 'environments', label: 'Envs', icon: '◎' },
  { id: 'history', label: 'History', icon: '↺' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];
