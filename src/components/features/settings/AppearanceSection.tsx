import { useMemo, useState } from 'react';
import { Palette, FolderOpen, FolderCheck, Copy, Check, Download } from 'lucide-react';
import { Label } from '@components/ui/Input';
import { Button } from '@components/ui/Button';
import { useSettingsStore, useUIStore } from '@store';
import { exportEncryptedBackup } from '@lib/crypto/backup';
import { getBackupData } from '@lib/crypto/backupData';
import { recordBackup, isBackupCancelled, describeBackupLocation, backupEntryPlace } from '@lib/crypto/backupLocation';
import { formatDateTime, formatRelativeTime } from '@lib/utils';
import { Capacitor } from '@capacitor/core';
import type { Theme, AccentColor, FontSize, LayoutDensity, BackupHistoryEntry } from '@lib/types';

const ACCENT_COLORS: { value: AccentColor; label: string; hex: string }[] = [
  { value: 'violet', label: 'Violet', hex: '#7C3AED' },
  { value: 'blue', label: 'Blue', hex: '#3B82F6' },
  { value: 'green', label: 'Green', hex: '#22C55E' },
  { value: 'orange', label: 'Orange', hex: '#F97316' },
  { value: 'pink', label: 'Pink', hex: '#EC4899' },
  { value: 'red', label: 'Red', hex: '#EF4444' },
];

const FONT_SIZES: { value: FontSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

const DENSITIES: { value: LayoutDensity; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'spacious', label: 'Spacious' },
];

export function AppearanceSection() {
  const { settings, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();
  const [copied, setCopied] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  // Latest backup location, from history when available; falls back to the
  // single last-backup fields for data saved before history existed.
  const latestBackup = useMemo<BackupHistoryEntry | null>(() => {
    if (settings.backupHistory && settings.backupHistory.length > 0) {
      return settings.backupHistory[0];
    }
    if (settings.backupHistory !== undefined) return null;
    if (settings.lastBackupAt && settings.lastBackupFilename) {
      return {
        id: 'legacy-last-backup',
        filename: settings.lastBackupFilename,
        location: settings.lastBackupLocation ?? '',
        place:
          settings.lastBackupPlace ??
          describeBackupLocation(settings.lastBackupLocation ?? '', settings.lastBackupFilename),
        createdAt: settings.lastBackupAt,
      };
    }
    return null;
  }, [settings.backupHistory, settings.lastBackupAt, settings.lastBackupFilename, settings.lastBackupLocation, settings.lastBackupPlace]);

  const handleCopyLocation = async () => {
    if (!latestBackup) return;
    const text = `${latestBackup.filename} — ${backupEntryPlace(latestBackup)}`;
    try {
      await navigator.clipboard.writeText(latestBackup.location ? `${text}\n${latestBackup.location}` : text);
      setCopied(true);
      addToast('Backup location copied', 'success');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast('Could not copy. Clipboard is not available here.', 'error');
    }
  };

  const handleCreateBackup = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    try {
      const result = await exportEncryptedBackup(getBackupData());
      const place = recordBackup(result);
      addToast(
        Capacitor.isNativePlatform()
          ? `Encrypted backup saved · ${place}`
          : 'Encrypted backup exported',
        'success'
      );
    } catch (error) {
      if (isBackupCancelled(error)) {
        addToast('Backup cancelled', 'info');
      } else {
        addToast('Backup export failed. Make sure the vault is unlocked and storage is available.', 'error');
      }
    } finally {
      setIsBackingUp(false);
    }
  };

  return (
    <>
    <div id="appearance" className="card mb-4 overflow-hidden">
      <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
        <Palette className="w-4 h-4 text-cova-textMuted" />
        <h2 className="text-sm font-semibold text-cova-text">Appearance</h2>
      </div>
      <div className="p-5 space-y-5">
        <div>
          <Label>Theme</Label>
          <div className="flex gap-2 mt-2">
            {(['dark', 'light'] as Theme[]).map((t) => (
              <button key={t} onClick={() => updateSettings({ theme: t })}
                className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-colors capitalize
                  ${settings.theme === t ? 'border-cova-primary bg-cova-primary/15 text-cova-primary' : 'border-cova-border bg-cova-bg text-cova-textSecondary hover:border-cova-borderStrong'}`}>
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Accent Color</Label>
          <div className="grid grid-cols-3 min-[400px]:grid-cols-6 gap-y-4 gap-x-2 mt-3 sm:flex sm:gap-3">
            {ACCENT_COLORS.map((c) => (
              <button key={c.value} onClick={() => updateSettings({ accentColor: c.value })}
                className="flex flex-col items-center gap-1.5"
                aria-label={`${c.label} accent`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all
                  ${settings.accentColor === c.value ? 'ring-2 ring-offset-2 ring-offset-cova-bg scale-110' : 'hover:scale-105'}`}
                  style={{ backgroundColor: c.hex, boxShadow: settings.accentColor === c.value ? `0 0 0 2px ${c.hex}` : undefined }}>
                  {settings.accentColor === c.value && <span className="text-white text-sm">✓</span>}
                </div>
                <span className="text-xs text-cova-textMuted">{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Font Size</Label>
          <div className="flex gap-2 mt-2">
            {FONT_SIZES.map((s) => (
              <button key={s.value} onClick={() => updateSettings({ fontSize: s.value })}
                className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-colors
                  ${settings.fontSize === s.value ? 'border-cova-primary bg-cova-primary/15 text-cova-primary' : 'border-cova-border bg-cova-bg text-cova-textSecondary hover:border-cova-borderStrong'}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Layout Density</Label>
          <div className="flex flex-wrap gap-2 mt-2">
            {DENSITIES.map((d) => (
              <button key={d.value} onClick={() => updateSettings({ layoutDensity: d.value })}
                className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-colors
                  ${settings.layoutDensity === d.value ? 'border-cova-primary bg-cova-primary/15 text-cova-primary' : 'border-cova-border bg-cova-bg text-cova-textSecondary hover:border-cova-borderStrong'}`}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>

    <div id="backup-location" className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-cova-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-cova-textMuted" />
          <h2 className="text-sm font-semibold text-cova-text">Backup File Location</h2>
        </div>
        {latestBackup && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleCopyLocation()}
            aria-label={copied ? 'Copied' : 'Copy backup location'}
            title="Copy backup location"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-cova-success" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </div>
      <div className="p-5 space-y-4">
        {latestBackup ? (
          <div className="flex items-start gap-3">
            <FolderCheck className="w-5 h-5 mt-0.5 text-cova-success flex-shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm text-cova-text break-all">{latestBackup.filename}</p>
              <p className="text-sm text-cova-textMuted">
                Saved to <span className="text-cova-text font-medium">{backupEntryPlace(latestBackup)}</span>
              </p>
              <p className="text-xs text-cova-textMuted mt-0.5">
                {formatDateTime(latestBackup.createdAt)} · {formatRelativeTime(latestBackup.createdAt)}
              </p>
              {latestBackup.location && (
                <p className="text-[11px] text-cova-textMuted break-all mt-1">{latestBackup.location}</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-cova-textMuted">
            No backup yet. Create one to choose where the file is saved — the location will appear here.
          </p>
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-cova-textMuted">
            Backups are encrypted. Your live vault always stays in app storage.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCreateBackup()}
            disabled={isBackingUp}
          >
            <Download className="w-4 h-4" /> {isBackingUp ? 'Creating…' : 'Create Backup'}
          </Button>
        </div>
      </div>
    </div>
    </>
  );
}