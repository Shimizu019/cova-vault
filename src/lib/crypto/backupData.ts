import {
  useActivityStore,
  useCredentialStore,
  useNoteStore,
  useSavingsStore,
  useSettingsStore,
  useTaskStore,
  useWalletStore,
} from '@store';
import { clearedBackupHistory } from './backupLocation';

/** Build a consistent snapshot of every user-facing vault store for export. */
export function getBackupData() {
  return {
    credentials: useCredentialStore.getState().credentials,
    folders: useCredentialStore.getState().folders,
    notes: useNoteStore.getState().notes,
    noteFolders: useNoteStore.getState().folders,
    tasks: useTaskStore.getState().tasks,
    reminders: useTaskStore.getState().reminders,
    taskFolders: useTaskStore.getState().folders,
    wallet: {
      wallets: useWalletStore.getState().wallets,
      records: useWalletStore.getState().records,
      startingBalance: useWalletStore.getState().startingBalance,
      budgets: useWalletStore.getState().budgets,
    },
    savings: useSavingsStore.getState().goals,
    activities: useActivityStore.getState().activities,
    settings: { ...useSettingsStore.getState().settings, ...clearedBackupHistory },
    user: useSettingsStore.getState().user,
  };
}
