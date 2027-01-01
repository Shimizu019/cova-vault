import { useSettingsStore } from '@store';
import { generateId } from '@lib/utils';
import type { AppSettings, BackupHistoryEntry } from '@lib/types';

const MAX_HISTORY = 20;

/** Export locations belong to the device that created the file. */
export const clearedBackupHistory: Partial<AppSettings> = {
  backupHistory: [],
  backupEnabled: false,
  lastBackupAt: undefined,
  lastBackupLocation: undefined,
  lastBackupFilename: undefined,
  lastBackupPlace: undefined,
};

/** Well-known top-level folders on Android shared storage. */
const KNOWN_FOLDERS: Record<string, string> = {
  Download: 'Downloads',
  Downloads: 'Downloads',
  Documents: 'Documents',
  DCIM: 'DCIM',
  Pictures: 'Pictures',
  Music: 'Music',
  Movies: 'Movies',
  '3D Objects': '3D Objects',
};

/**
 * Turn the raw save destination into a place a user can recognize.
 * Android's Storage Access Framework returns URIs like
 * `content://com.android.externalstorage.documents/document/primary%3ADownload%2Fcova-backup-2026-01-01.json`
 * where `primary` = internal storage and a UUID = SD card. Unknown URIs fall
 * back to the file name being saved in the folder the user picked.
 */
export function describeBackupLocation(location: string, filename: string): string {
  if (!location) return 'Chosen folder';
  if (!location.startsWith('content://')) return location;

  let decoded = location;
  try {
    decoded = decodeURIComponent(location);
  } catch {
    // keep the raw URI; the fallbacks below still work on the encoded form
  }

  const docMatch = decoded.match(/document\/(.+)$/);
  const docId = docMatch?.[1] ?? '';
  const colonIdx = docId.indexOf(':');
  // Only external-storage document URIs encode a readable volume:
  // "primary" = internal storage, a hex UUID (e.g. 1A2B-3C4D) = SD card.
  // Other providers (media, downloads) encode media IDs, so fall through
  // to the generic "picked folder" label instead of showing nonsense.
  const volume = colonIdx > 0 ? docId.slice(0, colonIdx) : '';
  const isStorageVolume = volume === 'primary' || /^[0-9A-F]{4}(-[0-9A-F]{4})+$/i.test(volume);
  if (colonIdx > 0 && isStorageVolume) {
    const volume = docId.slice(0, colonIdx);
    const path = docId.slice(colonIdx + 1);
    const segments = path.split('/').filter(Boolean);
    // The URI points at the created file, so drop the file segment and keep
    // only the folder path the user picked (handles picker renames too).
    const last = segments[segments.length - 1];
    if (segments.length > 0 && (last === filename || /\.json$/i.test(last))) {
      segments.pop();
    }
    const folder = segments[0] ? (KNOWN_FOLDERS[segments[0]] ?? segments[0]) : '';
    const rest = segments.slice(1).join('/');
    const where = folder ? (rest ? `${folder} / ${rest}` : folder) : 'Storage root';
    return volume === 'primary' ? `Internal storage · ${where}` : `SD card · ${where}`;
  }

  if (docId) return 'Picked folder (file saved there)';
  return `Picked folder · ${filename}`;
}

/** Derive the friendly place for a history entry, from its filename if needed. */
export function backupEntryPlace(entry: Pick<BackupHistoryEntry, 'location' | 'place' | 'filename'>): string {
  return entry.place || describeBackupLocation(entry.location, entry.filename);
}

/**
 * Record a successful backup in settings (last-backup fields + history list).
 * Returns the friendly place name so callers can show it in a toast.
 */
export function recordBackup(result: { filename: string; location: string }): string {
  const place = describeBackupLocation(result.location, result.filename);
  const createdAt = new Date().toISOString();
  const entry: BackupHistoryEntry = {
    id: generateId(),
    filename: result.filename,
    location: result.location,
    place,
    createdAt,
  };
  const { settings, updateSettings } = useSettingsStore.getState();
  const existing = settings.backupHistory ?? [];
  // Seed from the previous single-backup fields only if history was never
  // populated (undefined). An explicit empty array means the user cleared
  // the history, so don't resurrect the old entry.
  const seeded: BackupHistoryEntry[] =
    settings.backupHistory === undefined && settings.lastBackupAt && settings.lastBackupFilename
      ? [
          {
            id: generateId(),
            filename: settings.lastBackupFilename,
            location: settings.lastBackupLocation ?? '',
            place:
              settings.lastBackupPlace ??
              describeBackupLocation(settings.lastBackupLocation ?? '', settings.lastBackupFilename),
            createdAt: settings.lastBackupAt,
          },
        ]
      : existing;
  updateSettings({
    backupEnabled: true,
    lastBackupAt: createdAt,
    lastBackupLocation: result.location,
    lastBackupFilename: result.filename,
    lastBackupPlace: place,
    backupHistory: [entry, ...seeded].slice(0, MAX_HISTORY),
  });
  return place;
}

export function backupFailureMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'LOCATION_UNAVAILABLE') {
    return 'Cannot save here. Check free space or change the folder in Backup & Export.';
  }
  return 'Backup export failed. Make sure the vault is unlocked and storage is available.';
}

/** True when an export was cancelled by the user in the system file picker. */
export function isBackupCancelled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /cancel/i.test(message);
}
