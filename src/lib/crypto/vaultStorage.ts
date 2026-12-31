import { MASTER_VERIFIER_KEY, VAULT_JOURNAL_KEY, VAULT_SALT_KEY } from '../auth/authStorage';
import { getStorage } from '../storage/storage';

const storage = getStorage();

const DEBUG = false;

function log(...args: unknown[]) {
  if (DEBUG) console.log('[vaultStorage]', ...args);
}

function logError(...args: unknown[]) {
  if (DEBUG) console.error('[vaultStorage]', ...args);
}

type Listener = () => void;

interface VaultStorageEngine {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  subscribe: (key: string, listener: Listener) => () => void;
}

// Restores keep the salt and verifier. The revision identifies the set of
// records loaded at unlock, even before another tab receives its storage event.
export const VAULT_REVISION_KEY = 'cova:vault-revision';
type VaultSession = { salt: string | null; revision: string | null };
let vaultKey: CryptoKey | null = null;
let sessionState: VaultSession | null = null;
let sessionMethod: 'pin' | 'password' | null = null;

export function completeUnlock(method: 'pin' | 'password') {
  if (!vaultKey) throw new Error('Vault is locked');
  sessionMethod = method;
}

export function unlockMethod() {
  return sessionMethod;
}

export { VAULT_SALT_KEY };

export function setVaultKey(key: CryptoKey | null) {
  log('setVaultKey', key ? 'SET' : 'CLEARED');
  sessionMethod = null;
  sessionState = key ? {
    salt: storage.getItem(VAULT_SALT_KEY),
    revision: storage.getItem(VAULT_REVISION_KEY),
  } : null;
  vaultKey = key;
}

export function assertCurrentVault(session = sessionState) {
  if (!session?.salt || storage.getItem(VAULT_SALT_KEY) !== session.salt ||
      storage.getItem(VAULT_REVISION_KEY) !== session.revision ||
      storage.getItem(VAULT_JOURNAL_KEY) !== null) {
    throw new Error('Vault changed. Unlock it again.');
  }
}

export function getVaultKey(): CryptoKey | null {
  return vaultKey;
}

export function isVaultUnlocked(): boolean {
  return vaultKey !== null;
}

export const PERSISTED_STORE_KEYS = [
  'cova-credential-store',
  'cova-note-store',
  'cova-task-store',
  'cova-wallet-store',
  'cova-savings-store',
  'cova-activity-store',
  'cova-settings-store',
];

export async function getOrCreateVaultSalt(): Promise<Uint8Array> {
  log('getOrCreateVaultSalt: reading...');
  const existing = await storage.getItem(VAULT_SALT_KEY);
  if (existing !== null) {
    log('getOrCreateVaultSalt: found existing');
    const decoded = atob(existing);
    if (decoded.length !== 16) throw new Error('Vault salt is invalid.');
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      bytes[i] = decoded.charCodeAt(i);
    }
    return bytes;
  }

  if (PERSISTED_STORE_KEYS.some(key => storage.getItem(key) !== null)) {
    throw new Error('Cannot replace a missing salt for an existing vault.');
  }
  log('getOrCreateVaultSalt: generating new salt');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await storage.setItem(VAULT_SALT_KEY, btoa(String.fromCharCode(...salt)));
  log('getOrCreateVaultSalt: new salt saved');
  return salt;
}

export async function setVaultSalt(salt: Uint8Array): Promise<void> {
  log('setVaultSalt: saving');
  await storage.setItem(VAULT_SALT_KEY, btoa(String.fromCharCode(...salt)));
  log('setVaultSalt: saved');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encryptPayload(plaintext: string): Promise<string> {
  if (!vaultKey) {
    throw new Error('Vault is locked');
  }

  log('encryptPayload: encrypting', `${plaintext.length} chars`);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    vaultKey,
    encoded
  );

  const payload = {
    iv: arrayBufferToBase64(iv.buffer as ArrayBuffer),
    data: arrayBufferToBase64(ciphertext),
  };

  const result = JSON.stringify(payload);
  log('encryptPayload: done', `${result.length} chars`);
  return result;
}

/** The blob shape written by encryptPayload(). */
interface EncryptedPayload {
  iv: string;
  data: string;
}

function isEncryptedPayload(value: unknown): value is EncryptedPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.iv === 'string' && typeof candidate.data === 'string';
}

/**
 * Decrypt a blob produced by encryptPayload().
 *
 * CRITICAL: this THROWS on failure and must never return its input.
 *
 * The previous implementation ended with `catch { return encrypted }`. That
 * "safe fallback" is what hid the persistence bug for several releases: callers
 * received ciphertext (or, in the broken rehydrate path, an un-decrypted Zustand
 * persist envelope), treated it as plaintext, and silently fell back to an empty
 * store — which the persist middleware then wrote back over the real data.
 *
 * Callers that want a non-throwing read must catch explicitly (see
 * vaultStorage.getItem, which returns null, and readStoreEnvelope below).
 */
export async function decryptPayload(encrypted: string, key = vaultKey): Promise<string> {
  if (!key) {
    throw new Error('Vault is locked');
  }

  log('decryptPayload: decrypting', `${encrypted.length} chars`);

  let parsed: unknown;
  try {
    parsed = JSON.parse(encrypted);
  } catch {
    throw new Error('decryptPayload: stored value is not a JSON payload');
  }

  if (!isEncryptedPayload(parsed)) {
    throw new Error('decryptPayload: stored value is missing "iv"/"data" (not an encrypted blob)');
  }

  const iv = base64ToBuffer(parsed.iv);
  const data = base64ToBuffer(parsed.data);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    data.buffer as ArrayBuffer
  );
  const result = new TextDecoder().decode(decrypted);
  log('decryptPayload: success', `${result.length} chars`);
  return result;
}

/** The envelope written by Zustand's persist middleware. */
export interface PersistEnvelope<T = Record<string, unknown>> {
  state: T;
  version?: number;
}

/**
 * Read + decrypt + unwrap one persisted store blob from native storage.
 *
 * Returns the INNER state object (what the store's `partialize()` produced) and
 * never the `{ state, version }` envelope. Throws if the blob is missing, cannot
 * be decrypted, or is not a persist envelope — the caller decides how to report
 * that, and no caller may silently substitute default data.
 */
export async function readStoreEnvelope(key: string): Promise<PersistEnvelope | null> {
  const raw = storage.getItem(key);
  if (!raw) return null;

  const plaintext = await decryptPayload(raw);

  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext);
  } catch {
    throw new Error(`readStoreEnvelope: ${key} did not decrypt to valid JSON`);
  }

  const envelope = parsed as PersistEnvelope;
  if (!envelope || typeof envelope !== 'object' || !envelope.state || typeof envelope.state !== 'object') {
    throw new Error(`readStoreEnvelope: ${key} has no "state" object — blob is not a persist envelope`);
  }

  return envelope;
}

// Serialize deletion with the final write in every tab. Encryption may finish
// after the originating tab has gone into the background.
function withWriteLock(write: () => Promise<void>) {
  return navigator.locks ? navigator.locks.request(VAULT_SALT_KEY, write) : write();
}

// Android's read cache still describes the old vault while a native batch is
// in flight. Reject new saves immediately, including restores that keep the salt.
let replacingRecords = false;

function checkWritable() {
  if (replacingRecords) throw new Error('Vault update in progress.');
}

export async function withVaultReplacement(write: () => Promise<void>) {
  checkWritable();
  replacingRecords = true;
  try {
    await withWriteLock(write);
  } finally {
    replacingRecords = false;
  }
}

async function writeStore(key: string, value: string | null) {
  checkWritable();
  const session = sessionState;
  const verifier = storage.getItem(MASTER_VERIFIER_KEY);
  const encrypted = value === null ? null : await encryptPayload(value);
  await withWriteLock(async () => {
    checkWritable();
    // A pending save may finish after lock, but only against its original data.
    assertCurrentVault(session);
    if (storage.getItem(MASTER_VERIFIER_KEY) !== verifier) {
      throw new Error('Vault changed during save.');
    }
    if (encrypted === null) await storage.removeItem(key);
    else await storage.setItem(key, encrypted);
  });
}

export const vaultStorage: VaultStorageEngine = {
  async getItem(key) {
    log('getItem', key, 'vaultKey:', vaultKey ? 'SET' : 'NULL');
    if (!vaultKey) {
      log('getItem', key, 'vault locked, returning null');
      return null;
    }
    const raw = storage.getItem(key);
    if (!raw) {
      log('getItem', key, 'no data in storage');
      return null;
    }
    log('getItem', key, 'found encrypted data', `${raw.length} chars`);
    try {
      return await decryptPayload(raw);
    } catch (err) {
      logError('getItem decrypt failed', key, err);
      return null;
    }
  },

  setItem: writeStore,
  removeItem: key => writeStore(key, null),

  subscribe(key, listener) {
    log('subscribe', key);
    const handler = () => listener();
    window.addEventListener('storage', (e) => {
      if (e.key === key) listener();
    });
    return () => window.removeEventListener('storage', handler);
  },
};

export function purgeVaultData() {
  const session = sessionState;
  const keys = [...PERSISTED_STORE_KEYS, 'cova-ui-store', VAULT_REVISION_KEY, VAULT_SALT_KEY];
  const purge = () => withVaultReplacement(async () => {
    if (session) assertCurrentVault(session);
    if (storage.getItem(VAULT_JOURNAL_KEY) !== null) throw new Error('Vault update pending.');
    if (storage.commit) {
      await storage.commit(Object.fromEntries(keys.map(key => [key, null])));
      return;
    }
    // Remove the salt last to keep any remaining records readable on failure.
    for (const key of keys) await storage.removeItem(key);
  });
  return navigator.locks ? navigator.locks.request(VAULT_JOURNAL_KEY, purge) : purge();
}

export { deriveKey } from './vaultCrypto';

