import { Database, Download, Upload, Trash2, FolderOpen, FolderCheck, Copy, Check, History, Eraser } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { useCredentialStore, useSettingsStore, useNoteStore, useUIStore, useActivityStore, useTaskStore, useWalletStore, normalizeWalletState, useSavingsStore } from '@store';
import { setVaultKey } from '@lib/crypto/vaultStorage';
import { resetVaultPersistence } from '@lib/storage/vaultPersistence';
import { exportEncryptedBackup, importEncryptedBackup } from '@lib/crypto/backup';
import { clearVaultPin } from '@lib/auth/vaultPin';
import { purgeVaultData } from '@lib/crypto/vaultStorage';
import { Capacitor } from '@capacitor/core';
import { getBackupData } from '@lib/crypto/backupData';
import { recordBackup, isBackupCancelled, backupEntryPlace } from '@lib/crypto/backupLocation';
import { useMemo, useState } from 'react';
import { formatDateTime, formatRelativeTime } from '@lib/utils';
import { isReminderList, hasTimeRange } from '@lib/calendar';
import type { BackupHistoryEntry, Task } from '@lib/types';

export function DataSection() {
  const { credentials } = useCredentialStore();
  const { notes } = useNoteStore();
  const { settings, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();
  const isNative = Capacitor.isNativePlatform();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Show every recorded backup (newest first). Older installs only have the
  // single last-backup fields, so seed one entry from those until history fills.
  const history = useMemo<BackupHistoryEntry[]>(() => {
    // An explicit array (even empty, after "Clear") is authoritative; only
    // seed from the legacy last-backup fields when history was never set.
    if (settings.backupHistory !== undefined) return settings.backupHistory;
    if (settings.lastBackupAt && settings.lastBackupFilename) {
      return [
        {
          id: 'legacy-last-backup',
          filename: settings.lastBackupFilename,
          location: settings.lastBackupLocation ?? '',
          place: settings.lastBackupPlace ?? '',
          createdAt: settings.lastBackupAt,
        },
      ];
    }
    return [];
  }, [settings.backupHistory, settings.lastBackupAt, settings.lastBackupFilename, settings.lastBackupLocation, settings.lastBackupPlace]);

  const latest = history[0];

  const handleExport = async () => {
    try {
      const result = await exportEncryptedBackup(getBackupData());
      const place = recordBackup(result);
      addToast(
        isNative ? `Encrypted backup saved · ${place}` : 'Encrypted backup exported',
        'success'
      );
    } catch (error) {
      if (isBackupCancelled(error)) {
        addToast('Backup cancelled', 'info');
      } else {
        addToast('Backup export failed. Make sure the vault is unlocked and storage is available.', 'error');
      }
    }
  };

  const handleCopyLocation = async (entry: BackupHistoryEntry) => {
    const text = `${entry.filename} — ${backupEntryPlace(entry)}`;
    try {
      await navigator.clipboard.writeText(entry.location ? `${text}\n${entry.location}` : text);
      setCopiedId(entry.id);
      addToast('Backup location copied', 'success');
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      addToast('Could not copy. Clipboard is not available here.', 'error');
    }
  };

  const handleClearHistory = () => {
    if (confirm('Clear the backup history shown here? This only removes the list in Settings — it does not delete any backup files.')) {
      updateSettings({ backupHistory: [] });
      addToast('Backup history cleared', 'info');
    }
  };

  const handleImport = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const data = await importEncryptedBackup(file) as {
          credentials?: any[];
          folders?: any[];
          notes?: any[];
          noteFolders?: any[];
          tasks?: Task[];
          reminders?: unknown;
          taskFolders?: any[];
          wallet?: { wallets?: any[]; records?: any[]; startingBalance?: number; budgets?: any[] };
          savings?: any[];
          activities?: any[];
          settings?: any;
          user?: any;
        };

        const { reminders, tasks } = data;
        if (reminders !== undefined && !isReminderList(reminders)) throw new Error('Invalid calendar reminders');
        if (tasks !== undefined && (!Array.isArray(tasks) || tasks.some((task) =>
          !task || typeof task.title !== 'string' || typeof task.id !== 'string' ||
          (task.dueDate != null && typeof task.dueDate !== 'string') ||
          ((task.startTime != null || task.endTime != null) && (!task.dueDate || !hasTimeRange(task)))
        ))) throw new Error('Invalid scheduled tasks');

        if (data.credentials) useCredentialStore.setState({ credentials: data.credentials });
        if (data.folders) useCredentialStore.setState({ folders: data.folders });
        if (data.notes) useNoteStore.setState({ notes: data.notes });
        if (data.noteFolders) useNoteStore.setState({ folders: data.noteFolders });
        // Apply the whole task snapshot in one encrypted write. Older backups omit reminders.
        if (tasks || data.taskFolders || reminders) {
          await useTaskStore.setState({
            ...(tasks && { tasks }),
            ...(data.taskFolders && { folders: data.taskFolders }),
            ...(reminders !== undefined && { reminders }),
          });
        }
        if (data.wallet) {
          useWalletStore.setState(normalizeWalletState(data.wallet));
        }
        if (data.savings) useSavingsStore.setState({ goals: data.savings });
        if (data.activities) useActivityStore.setState({ activities: data.activities });
        if (data.settings) useSettingsStore.setState({ settings: data.settings });
        if (data.user) useSettingsStore.setState({ user: data.user });
        
        addToast('Encrypted backup imported successfully', 'success');
      } catch {
        addToast('Failed to import backup. Make sure it was exported from this vault and the vault is unlocked.', 'error');
      }
    };
    input.click();
  };

  const handleClearActivities = () => {
    if (confirm('Clear all activity logs? This cannot be undone.')) {
      const { clearActivities } = useActivityStore.getState();
      clearActivities();
      addToast('All activities cleared', 'info');
    }
  };

  const handleDeleteAll = async () => {
    if (confirm('Delete ALL data? This cannot be undone.')) {
      try {
        await clearVaultPin();
        setVaultKey(null);
        await purgeVaultData();
      } catch {
        addToast('Could not finish clearing the vault. Restart the app before continuing.', 'error');
        return;
      }
      // Re-arm the persistence gates: with the vault key gone every store write
      // is blocked anyway, and the reload below will require a fresh hydration.
      resetVaultPersistence();
      useCredentialStore.getState().credentials = [];
      useCredentialStore.getState().folders = [];
      useNoteStore.getState().notes = [];
      useNoteStore.getState().folders = [];
      useTaskStore.getState().tasks = [];
      useTaskStore.getState().reminders = [];
      useTaskStore.getState().folders = [];
      useWalletStore.getState().records = [];
      useWalletStore.getState().wallets = [];
      useWalletStore.getState().budgets = [];
      useWalletStore.getState().startingBalance = 0;
      useSavingsStore.getState().goals = [];
      useActivityStore.getState().activities = [];
      useSettingsStore.getState().user = {
        id: 'user-1',
        name: 'Cova User',
        displayName: 'Cova User',
        email: 'user@cova.app',
        avatarInitial: 'CU',
        createdAt: new Date().toISOString(),
      };
      window.location.reload();
    }
  };

  return (
    <>
      <div id="backup" className="card mb-4 overflow-hidden">
        <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
          <Database className="w-4 h-4 text-cova-textMuted" />
          <h2 className="text-sm font-semibold text-cova-text">Data</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Create Encrypted Backup</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Save a protected copy of your vault and choose where it goes</p>
            </div>
            <Button variant="secondary" onClick={handleExport}><Download className="w-4 h-4" /> Create Backup</Button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Import Data</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Restore from a Cova backup file</p>
            </div>
            <Button variant="secondary" onClick={handleImport}><Upload className="w-4 h-4" /> Import</Button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Storage Usage</p>
              <p className="text-xs text-cova-textMuted mt-0.5">{credentials.length} credentials · {notes.length} notes</p>
            </div>
            <span className="text-xs text-cova-textMuted">{isNative ? 'App storage (Preferences)' : 'Browser localStorage'}</span>
          </div>
          <div className="rounded-xl border border-cova-border bg-cova-surfaceHover/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-cova-text flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-cova-textMuted" /> Backup location
              </p>
              <div className="flex items-center gap-1">
                {latest && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopyLocation(latest)}
                    aria-label={copiedId === latest.id ? 'Copied' : 'Copy latest backup location'}
                    title="Copy backup location"
                  >
                    {copiedId === latest.id ? <Check className="w-3.5 h-3.5 text-cova-success" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === latest.id ? 'Copied' : 'Copy'}
                  </Button>
                )}
                {history.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={handleClearHistory} aria-label="Clear backup history">
                    <Eraser className="w-3.5 h-3.5" /> Clear
                  </Button>
                )}
              </div>
            </div>
            {latest ? (
              <div className="flex items-start gap-3">
                <FolderCheck className="w-5 h-5 mt-0.5 text-cova-success flex-shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm text-cova-text break-all">{latest.filename}</p>
                  <p className="text-sm text-cova-textMuted">
                    Saved to <span className="text-cova-text font-medium">{backupEntryPlace(latest)}</span>
                  </p>
                  <p className="text-xs text-cova-textMuted mt-0.5">
                    {formatDateTime(latest.createdAt)} · {formatRelativeTime(latest.createdAt)}
                  </p>
                  {latest.location && (
                    <p className="text-[11px] text-cova-textMuted break-all mt-1">{latest.location}</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-cova-textMuted">
                No backup has been created yet. Backups are encrypted, and you choose a save location each time.
              </p>
            )}
            <p className="text-xs text-cova-textMuted">
              Backups are encrypted. Your live vault stays in app storage.
            </p>
          </div>

          {history.length > 1 && (
            <div>
              <p className="text-sm font-medium text-cova-text flex items-center gap-2 mb-2">
                <History className="w-4 h-4 text-cova-textMuted" /> Backup history
                <span className="text-xs font-normal text-cova-textMuted">({history.length} saved backups)</span>
              </p>
              <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start gap-3 rounded-lg border border-cova-border px-3 py-2.5"
                  >
                    <FolderOpen className="w-4 h-4 mt-0.5 text-cova-textMuted flex-shrink-0" aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-cova-text break-all">{entry.filename}</p>
                      <p className="text-xs text-cova-textMuted">
                        {backupEntryPlace(entry)} · {formatDateTime(entry.createdAt)} ({formatRelativeTime(entry.createdAt)})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyLocation(entry)}
                      className="p-1.5 rounded-md text-cova-textMuted hover:bg-cova-surfaceHover hover:text-cova-text transition-colors flex-shrink-0"
                      aria-label={copiedId === entry.id ? 'Copied' : 'Copy backup location'}
                      title="Copy backup location"
                    >
                      {copiedId === entry.id ? <Check className="w-4 h-4 text-cova-success" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div id="clear-activities" className="card overflow-hidden border-cova-danger/50">
        <div className="px-5 py-4 border-b border-cova-border/50 flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-cova-danger" />
          <h2 className="text-sm font-semibold text-cova-danger">Danger Zone</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Clear All Activities</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Remove all activity log entries</p>
            </div>
            <Button variant="danger" onClick={handleClearActivities}>Clear Activities</Button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Delete All Data</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Permanently remove all vault data</p>
            </div>
            <Button variant="danger" onClick={handleDeleteAll}>Delete All Data</Button>
          </div>
        </div>
      </div>
    </>
  );
}
