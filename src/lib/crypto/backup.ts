import { Capacitor, registerPlugin } from '@capacitor/core';
import { isInitialized } from '../auth/authStorage';
import { getStorage } from '../storage/storage';
import { withFilePicker } from '../storage/filePicker';
import { base64ToBuffer, deriveKey } from './vaultCrypto';
import { encryptPayload, decryptPayload, getVaultKey, VAULT_SALT_KEY } from './vaultStorage';

interface BackupPickerPlugin {
  save(options: { filename: string; contents: string }): Promise<{ uri: string; filename?: string }>;
}

const BackupPicker = registerPlugin<BackupPickerPlugin>('BackupPicker');

export async function exportEncryptedBackup(
  data: unknown
): Promise<{ filename: string; location: string }> {
  const session = getVaultKey();
  const salt = getStorage().getItem(VAULT_SALT_KEY);
  if (!session || !salt || !isInitialized()) throw new Error('Unlock the vault first.');
  const plaintext = JSON.stringify(data);
  const encrypted = await encryptPayload(plaintext);
  if (getVaultKey() !== session) throw new Error('Vault session changed.');
  const payload = {
    version: 2,
    salt,
    encrypted: true,
    data: encrypted,
    timestamp: new Date().toISOString(),
  };
  const json = JSON.stringify(payload, null, 2);
  const filename = `cova-backup-${new Date().toISOString().split('T')[0]}.json`;

  if (Capacitor.isNativePlatform()) {
    const result = await withFilePicker(() => BackupPicker.save({ filename, contents: json }));
    return { filename: result.filename ?? filename, location: result.uri };
  }

  const blob = new Blob([json], { type: 'application/json' });
  const pickerWindow = window as Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<{ name: string; createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;
  };

  const pick = pickerWindow.showSaveFilePicker?.bind(pickerWindow);
  if (pick) {
    const handle = await withFilePicker(() => pick({
      suggestedName: filename,
      types: [{ description: 'Encrypted Cova backup', accept: { 'application/json': ['.json'] } }],
    }));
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

export interface BackupFile {
  name: string;
  data: string;
  salt?: string;
  needsPassword: boolean;
}

export async function readBackup(file: File): Promise<BackupFile> {
  return parseBackup(await file.text(), file.name);
}

export function parseBackup(contents: string, name: string): BackupFile {
  const payload = JSON.parse(contents);
  if (!payload || payload.encrypted !== true || typeof payload.data !== 'string' ||
      (payload.version !== 1 && payload.version !== 2)) {
    throw new Error('Invalid backup format.');
  }
  const sealed = JSON.parse(payload.data);
  if (!sealed || typeof sealed.iv !== 'string' || !sealed.iv || typeof sealed.data !== 'string' || !sealed.data) {
    throw new Error('Invalid encrypted payload.');
  }
  const salt = payload.version === 2 ? payload.salt : undefined;
  if (payload.version === 2 && (typeof salt !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(salt))) {
    throw new Error('Invalid backup salt.');
  }
  return {
    name,
    data: payload.data,
    salt,
    needsPassword: salt !== undefined && salt !== getStorage().getItem(VAULT_SALT_KEY),
  };
}

export async function decryptBackup(file: BackupFile, password: string): Promise<unknown> {
  const session = getVaultKey();
  if (!session || !isInitialized()) throw new Error('Unlock the vault first.');
  let key = session;
  if (file.salt && file.needsPassword) {
    if (!password) throw new Error('Missing backup password.');
    key = (await deriveKey(password, base64ToBuffer(file.salt))).key;
  }
  const plaintext = await decryptPayload(file.data, key);
  if (session !== getVaultKey()) throw new Error('Vault session changed.');
  return JSON.parse(plaintext);
}
