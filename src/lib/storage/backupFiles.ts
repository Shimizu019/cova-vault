import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import type { BackupStorageLocation } from '@lib/types';

export function backupDirectory(location: BackupStorageLocation | undefined): Directory {
  switch (location) {
    case 'app':
      return Directory.Data;
    case 'documents':
      return Directory.Documents;
    case 'sdcard':
      return Directory.ExternalStorage;
    default:
      return Directory.Documents;
  }
}

export function backupDirectoryLabel(location: BackupStorageLocation | undefined): string {
  switch (location) {
    case 'app':
      return 'App storage (private)';
    case 'documents':
      return 'Device storage — Documents';
    case 'sdcard':
      return 'SD card / external storage';
    default:
      return 'Device storage — Documents';
  }
}

export async function writeBackupFile(
  filename: string,
  contents: string,
  location: BackupStorageLocation | undefined
): Promise<{ path: string; uri?: string }> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Web platform: use browser download instead');
  }
  const directory = backupDirectory(location);
  const result = await Filesystem.writeFile({
    path: filename,
    data: contents,
    directory,
    encoding: 'utf8' as never,
  });
  return { path: filename, uri: result.uri };
}

export async function listBackupFiles(
  location: BackupStorageLocation | undefined
): Promise<string[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    const result = await Filesystem.readdir({ path: '', directory: backupDirectory(location) });
    return result.files
      .map((f) => (typeof f === 'string' ? f : f.name))
      .filter((name) => /^cova-backup-.*\.json$/.test(name));
  } catch {
    return [];
  }
}
