import { MASTER_VERIFIER_KEY, VAULT_JOURNAL_KEY as JOURNAL } from '../auth/authStorage';
import { flushEncryptedPersistence } from '../crypto/encryptedStorage';
import { getVaultKey, PERSISTED_STORE_KEYS, VAULT_SALT_KEY } from '../crypto/vaultStorage';
import { getStorage } from './storage';

export { JOURNAL };
const storage = getStorage();

type Records = Record<string, string | null>;

// Password changes commit with the new verifier. Imports keep the existing
// verifier and commit by removing the journal after the last write.
async function recover() {
  const raw = storage.getItem(JOURNAL);
  if (raw === null) return;
  const { verifier, salt, records } = JSON.parse(raw);
  if ((verifier !== null && typeof verifier !== 'string') || typeof salt !== 'string' ||
      !records || typeof records !== 'object') throw new Error('Invalid recovery data.');
  if (verifier === null || storage.getItem(MASTER_VERIFIER_KEY) !== verifier) {
    for (const key of PERSISTED_STORE_KEYS) {
      if (records[key] === null) await storage.removeItem(key);
      else if (typeof records[key] === 'string') await storage.setItem(key, records[key]);
    }
    await storage.setItem(VAULT_SALT_KEY, salt);
  }
  await storage.removeItem(JOURNAL);
}

function exclusive(action: () => Promise<void>) {
  return navigator.locks ? navigator.locks.request(JOURNAL, action) : action();
}

export function recoverVaultTransaction() {
  return exclusive(recover);
}

interface Replacement {
  encrypted: Map<string, string>;
  passwordChange?: { verifier: string; salt: string };
  beforeWrite: () => Promise<void>;
}

export function replaceVaultRecords(prepare: (records: Records) => Promise<Replacement>) {
  const session = getVaultKey();
  const previousVerifier = storage.getItem(MASTER_VERIFIER_KEY);
  return exclusive(async () => {
    const salt = storage.getItem(VAULT_SALT_KEY);
    if (!session || !salt || storage.getItem(JOURNAL) !== null) {
      throw new Error('Vault update unavailable.');
    }
    await flushEncryptedPersistence();
    const records = Object.fromEntries(PERSISTED_STORE_KEYS.map(key => [key, storage.getItem(key)]));
    const { encrypted, passwordChange, beforeWrite } = await prepare(records);
    await flushEncryptedPersistence();
    if (getVaultKey() !== session || storage.getItem(VAULT_SALT_KEY) !== salt ||
        storage.getItem(MASTER_VERIFIER_KEY) !== previousVerifier ||
        PERSISTED_STORE_KEYS.some(key => storage.getItem(key) !== records[key])) {
      throw new Error('Vault changed during update.');
    }

    // Keep only ciphertext in the rollback copy. If it won't fit, abort
    // before touching the existing stores or PIN.
    const verifier = passwordChange?.verifier ?? null;
    await storage.setItem(JOURNAL, JSON.stringify({ verifier, salt, records }));
    try {
      await beforeWrite();
      for (const [key, value] of encrypted) await storage.setItem(key, value);
      if (passwordChange) {
        await storage.setItem(VAULT_SALT_KEY, passwordChange.salt);
        await storage.setItem(MASTER_VERIFIER_KEY, passwordChange.verifier);
      } else {
        await storage.removeItem(JOURNAL);
      }
    } finally {
      await recover();
    }
  });
}
