import { Download, Trash2, ChevronDown, LockKeyhole, Copy, Check, History, Eraser } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { useCredentialStore, useSettingsStore, useNoteStore, useUIStore, useActivityStore } from '@store';
import { setVaultKey } from '@lib/crypto/vaultStorage';
import { resetVaultPersistence } from '@lib/storage/vaultPersistence';
import { exportEncryptedBackup } from '@lib/crypto/backup';
import { clearVaultPin } from '@lib/auth/vaultPin';
import { clearWidgetSnapshot } from '@lib/export/widgetSnapshot';
import { flushEncryptedPersistence, pendingStoreWrite } from '@lib/crypto/encryptedStorage';
import { purgeVaultData } from '@lib/crypto/vaultStorage';
import { Capacitor } from '@capacitor/core';
import { getBackupData } from '@lib/crypto/backupData';
import { recordBackup, isBackupCancelled, backupEntryPlace, clearedBackupHistory } from '@lib/crypto/backupLocation';
import { useMemo, useState, type ReactNode } from 'react';
import { formatDateTime, formatRelativeTime } from '@lib/utils';
import { SmartBackupSearch } from './SmartBackupSearch';
import { saveFolders } from '@lib/storage/backupSearch';
import type { BackupHistoryEntry } from '@lib/types';

export function DataSection({ header }: { header: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [exporting, setExporting] = useState(false);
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
    if (exporting) return;
    setExporting(true);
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
    } finally {
      setExporting(false);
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

  const handleClearHistory = async () => {
    if (!confirm('Clear backup history, including saved filenames and locations? Your backup files will stay on the device.')) return;
    updateSettings(clearedBackupHistory);
    const next = useSettingsStore.getState().settings;
    try {
      const write = pendingStoreWrite('cova-settings-store');
      if (!write) throw new Error('Settings unavailable.');
      await write;
      addToast('Backup history cleared', 'info');
    } catch {
      if (useSettingsStore.getState().settings === next) useSettingsStore.setState({ settings });
      addToast('Could not clear backup history. Check available storage and try again.', 'error');
    }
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
        await flushEncryptedPersistence();
        await saveFolders([]);
        await clearWidgetSnapshot();
        await clearVaultPin();
        await purgeVaultData();
      } catch {
        addToast('Could not finish clearing the vault. Restart the app before continuing.', 'error');
        return;
      }
      // Re-arm the persistence gates: with the vault key gone every store write
      // is blocked anyway, and the reload below will require a fresh hydration.
      setVaultKey(null);
      resetVaultPersistence();
      window.location.reload();
    }
  };

  return (
    <SmartBackupSearch header={header}>
      <div className="bk-page mb-4" id="backup">
        <section className="bk-card bk-history">
          <button className="bk-row" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <History size={19} /><span>Backup history</span><ChevronDown size={18} className={expanded ? 'bk-open' : ''} />
          </button>
          {latest ? (
            <div className="bk-last">
              <small>Last saved · {formatDateTime(latest.createdAt)}</small>
              <span><LockKeyhole size={16} />{latest.filename}</span>
            </div>
          ) : <div className="bk-last"><small>No backups in your history yet.</small></div>}
          {expanded && (
            <>
              {history.map(entry => (
                <div key={entry.id} className="bk-entry">
                  <div>
                    {entry !== latest && <span>{entry.filename}</span>}
                    <p>{backupEntryPlace(entry)}</p>
                    <small>{formatDateTime(entry.createdAt)} · {formatRelativeTime(entry.createdAt)}</small>
                    {entry.location && <p>{entry.location}</p>}
                  </div>
                  <button aria-label={'Copy location for ' + entry.filename} onClick={() => void handleCopyLocation(entry)}>
                    {copiedId === entry.id ? <Check size={18} /> : <Copy size={18} />}
                  </button>
                </div>
              ))}
              {latest || settings.lastBackupFilename ? (
                <button className="bk-clear" onClick={handleClearHistory}><Eraser size={16} /> Clear backup history</button>
              ) : <p className="pb-4">Create a backup to record its location here.</p>}
            </>
          )}
        </section>
        <button className="bk-secondary mt-4" disabled={exporting} onClick={() => void handleExport()}>
          <Download size={18} />{exporting ? 'Creating backup…' : 'Create encrypted backup'}
        </button>
        <p className="mt-4">Your live vault stays in {isNative ? 'app storage' : 'this browser'}.</p>
        <small>{credentials.length} credentials · {notes.length} notes</small>
      </div>

      <div id="clear-activities" className="card overflow-hidden border-cova-danger/50">
        <div className="px-5 py-4 border-b border-cova-border/50 flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-cova-danger" />
          <h2 className="text-sm font-semibold text-cova-danger">Danger Zone</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-cova-text">Clear All Activities</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Remove all activity log entries</p>
            </div>
            <Button variant="danger" onClick={handleClearActivities}>Clear Activities</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-cova-text">Delete All Data</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Permanently remove all vault data</p>
            </div>
            <Button variant="danger" onClick={handleDeleteAll}>Delete All Data</Button>
          </div>
        </div>
      </div>
    </SmartBackupSearch>
  );
}
