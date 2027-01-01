import { MASTER_VERIFIER_KEY, VAULT_JOURNAL_KEY as JOURNAL } from '../auth/authStorage';
import { flushEncryptedPersistence } from '../crypto/encryptedStorage';
import { randomIdentifier } from '../crypto/vaultCrypto';
import {
  assertCurrentVault, getVaultKey, PERSISTED_STORE_KEYS, VAULT_REVISION_KEY,
  VAULT_SALT_KEY, withVaultReplacement,
} from '../crypto/vaultStorage';
import { getStorage } from './storage';

export { JOURNAL };
const storage = getStorage();

type Records = Record<string, string | null>;

async function rollback(records: Records, salt: string) {
  // Release space first. A restore can shrink one store and grow another,
  // leaving too little quota to put the original large store back first.
  const growing = new Map<string, string>();
  for (const key of [...PERSISTED_STORE_KEYS, VAULT_SALT_KEY]) {
    const previous = key === VAULT_SALT_KEY ? salt : records[key];
    const current = storage.getItem(key);
    if (previous === undefined || previous === current) continue;
    if (previous === null) await storage.removeItem(key);
    else if (current === null || previous.length > current.length) growing.set(key, previous);
    else await storage.setItem(key, previous);
  }
  for (const [key, value] of growing) await storage.setItem(key, value);
}

// The final write is the new verifier (password change) or revision (restore).
// A legacy restore journal has no revision and always needs a rollback.
async function recover() {
  const raw = storage.getItem(JOURNAL);
  if (raw === null) return;
  const { verifier, revision, salt, records } = JSON.parse(raw);
  if ((verifier !== null && typeof verifier !== 'string') || typeof salt !== 'string' ||
      (revision !== undefined && typeof revision !== 'string') ||
      !records || typeof records !== 'object' || Array.isArray(records) ||
      Object.values(records).some(value => value !== null && typeof value !== 'string')) {
    throw new Error('Invalid recovery data.');
  }
  const committed = verifier !== null
    ? storage.getItem(MASTER_VERIFIER_KEY) === verifier
    : revision !== undefined && storage.getItem(VAULT_REVISION_KEY) === revision;
  if (!committed) await rollback(records, salt);
  await storage.removeItem(JOURNAL);
}

function exclusive(action: () => Promise<void>) {
  return navigator.locks ? navigator.locks.request(JOURNAL, action) : action();
}

export function recoverVaultTransaction() {
  return exclusive(async () => {
    if (storage.getItem(JOURNAL) !== null) await withVaultReplacement(recover);
  });
}

type Replacement = {
  encrypted: Map<string, string>;
} & (
  | { passwordChange: { verifier: string; salt: string }; afterCommit: () => Promise<void>; beforeWrite?: never }
  | { passwordChange?: never; beforeWrite: () => Promise<void>; afterCommit?: never }
);

export function replaceVaultRecords(prepare: (records: Records) => Promise<Replacement>) {
  const session = getVaultKey();
  const previousVerifier = storage.getItem(MASTER_VERIFIER_KEY);
  return exclusive(async () => {
    const salt = storage.getItem(VAULT_SALT_KEY);
    if (!session || !salt || getVaultKey() !== session) {
      throw new Error('Vault update unavailable.');
    }
    assertCurrentVault();
    await flushEncryptedPersistence();
    const records = Object.fromEntries(PERSISTED_STORE_KEYS.map(key => [key, storage.getItem(key)]));
    const replacement = await prepare(records);
    await flushEncryptedPersistence();
    await withVaultReplacement(async () => {
      assertCurrentVault();
      if (getVaultKey() !== session || storage.getItem(VAULT_SALT_KEY) !== salt ||
          storage.getItem(MASTER_VERIFIER_KEY) !== previousVerifier ||
          PERSISTED_STORE_KEYS.some(key => storage.getItem(key) !== records[key])) {
        throw new Error('Vault changed during update.');
      }
      await commitReplacement(replacement, session, salt, records);
      if (replacement.passwordChange) {
        // The new salt already invalidates the previous PIN. Cleanup failure
        // must not report a rollback or leave the old session unlocked.
        try {
          await replacement.afterCommit();
        } catch {
          console.warn('Password updated. Could not remove the obsolete PIN.');
        }
      }
    });
  });
}

async function commitReplacement(
  { encrypted, passwordChange, beforeWrite }: Replacement,
  session: CryptoKey,
  salt: string,
  records: Records,
) {
  const markerKey = passwordChange ? MASTER_VERIFIER_KEY : VAULT_REVISION_KEY;
  const markerValue = passwordChange?.verifier ?? randomIdentifier();
  // Android replaces the ciphertext, salt and verifier in one disk commit.
  // Existing journals from previous builds are still recovered on startup.
  if (storage.commit) {
    const changes = Object.fromEntries(encrypted);
    if (passwordChange) changes[VAULT_SALT_KEY] = passwordChange.salt;
    changes[markerKey] = markerValue;
    await beforeWrite?.();
    if (getVaultKey() !== session) throw new Error('Vault session ended.');
    assertCurrentVault();
    await storage.commit(changes);
    return;
  }

  // Keep only ciphertext in the rollback copy. If it won't fit, abort
  // before touching the existing stores or PIN.
  const marker = passwordChange ? { verifier: markerValue } : { verifier: null, revision: markerValue };
  await storage.setItem(JOURNAL, JSON.stringify({ ...marker, salt, records }));
  try {
    await beforeWrite?.();
    if (getVaultKey() !== session) throw new Error('Vault session ended.');
    for (const [key, value] of encrypted) await storage.setItem(key, value);
    if (passwordChange) await storage.setItem(VAULT_SALT_KEY, passwordChange.salt);
    await storage.setItem(markerKey, markerValue);
  } catch (error) {
    await recover();
    throw error;
  }
  try {
    await storage.removeItem(JOURNAL);
  } catch {
    // The commit marker is durable. Startup recovery will retry cleanup.
    console.warn('Vault updated. Recovery journal cleanup pending.');
  }
}
