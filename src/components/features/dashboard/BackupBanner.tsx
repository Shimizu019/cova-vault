import { useState } from 'react';
import { Cloud, Download } from 'lucide-react';
import { useSettingsStore, useUIStore } from '@store';
import { formatDate } from '@lib/utils';
import { exportEncryptedBackup } from '@lib/crypto/backup';
import { getBackupData } from '@lib/crypto/backupData';
import { recordBackup, isBackupCancelled, describeBackupLocation } from '@lib/crypto/backupLocation';
import { Capacitor } from '@capacitor/core';

export function BackupBanner() {
  const { settings } = useSettingsStore();
  const { addToast } = useUIStore();
  const [isBackingUp, setIsBackingUp] = useState(false);
  // Earlier builds cleared the list but retained the last export fields.
  const hasBackup = settings.backupHistory?.length !== 0 && !!settings.lastBackupAt;

  const latestPlace =
    settings.lastBackupPlace ??
    (settings.lastBackupLocation && settings.lastBackupFilename
      ? describeBackupLocation(settings.lastBackupLocation, settings.lastBackupFilename)
      : '');

  const handleBackup = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    try {
      const result = await exportEncryptedBackup(getBackupData());
      const place = recordBackup(result);
      addToast(
        Capacitor.isNativePlatform()
          ? `Encrypted backup saved · ${place}`
          : 'Encrypted backup downloaded',
        'success',
      );
    } catch (error) {
      if (isBackupCancelled(error)) {
        addToast('Backup cancelled', 'info');
      } else {
        addToast('Backup failed. Make sure the vault is unlocked and storage is available.', 'error');
      }
    } finally {
      setIsBackingUp(false);
    }
  };

  return (
    <div
      className="rounded-2xl p-4 sm:p-5 grid grid-cols-[auto_minmax(0,1fr)] sm:flex items-center gap-3 sm:gap-4 border border-cova-primary/30"
      style={{ background: 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)' }}
      role="banner"
      aria-label="Backup status"
    >
      <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center flex-shrink-0">
        <Cloud className="w-6 h-6 text-white" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="text-base font-semibold text-white">
          {hasBackup ? 'Backup Available' : 'No Backup yet'}
        </h3>
        <p className="text-sm text-white/90 mt-0.5 [overflow-wrap:anywhere]">
          {hasBackup && settings.lastBackupAt
            ? `Last exported ${formatDate(settings.lastBackupAt)}${latestPlace ? ` · ${latestPlace}` : ''}${settings.lastBackupFilename ? ` · ${settings.lastBackupFilename}` : ''}`
            : 'Save an encrypted copy of your vault in a location you choose.'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleBackup()}
        disabled={isBackingUp}
        className="col-span-2 min-h-12 sm:min-h-10 px-4 py-2 rounded-lg bg-white text-cova-primary font-semibold text-sm hover:bg-white/90 transition-colors flex-shrink-0 disabled:opacity-60"
      >
        <Download className="w-4 h-4 inline mr-1" aria-hidden="true" />
        {isBackingUp ? 'Creating…' : 'Backup Now'}
      </button>
    </div>
  );
}
