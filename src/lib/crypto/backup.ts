import { Capacitor, registerPlugin } from '@capacitor/core';
import { encryptPayload, decryptPayload } from './vaultStorage';

interface BackupPickerPlugin {
  save(options: { filename: string; contents: string }): Promise<{ uri: string; filename?: string }>;
}

const BackupPicker = registerPlugin<BackupPickerPlugin>('BackupPicker');

export async function exportEncryptedBackup(
  data: unknown
): Promise<{ filename: string; location: string }> {
  const plaintext = JSON.stringify(data);
  const encrypted = await encryptPayload(plaintext);
  const payload = {
    version: 1,
    encrypted: true,
    data: encrypted,
    timestamp: new Date().toISOString(),
  };
  const json = JSON.stringify(payload, null, 2);
  const filename = `cova-backup-${new Date().toISOString().split('T')[0]}.json`;

  if (Capacitor.isNativePlatform()) {
    const result = await BackupPicker.save({ filename, contents: json });
    return { filename: result.filename ?? filename, location: result.uri };
  }

  const blob = new Blob([json], { type: 'application/json' });
  const pickerWindow = window as Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<{ name: string; createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;
  };

  if (pickerWindow.showSaveFilePicker) {
    const handle = await pickerWindow.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: 'Encrypted Cova backup', accept: { 'application/json': ['.json'] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { filename: handle.name || filename, location: 'Chosen location (browser does not expose the folder path)' };
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { filename, location: 'Browser default downloads folder (exact path is not available to the app)' };
}

export async function importEncryptedBackup(file: File): Promise<unknown> {
  const text = await file.text();
  const payload = JSON.parse(text);
  
  if (!payload.encrypted || !payload.data) {
    throw new Error('Invalid backup format');
  }

  const decrypted = await decryptPayload(payload.data);
  return JSON.parse(decrypted);
}
