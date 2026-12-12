export type TabId = 'chat' | 'tasks' | 'settings';

export const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'tasks', label: 'Vazifalar', icon: '✅' },
  { id: 'settings', label: 'Sozlamalar', icon: '⚙️' },
];
