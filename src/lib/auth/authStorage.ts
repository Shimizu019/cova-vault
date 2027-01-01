import { getStorage } from '../storage/storage';

const storage = getStorage();

export const VAULT_JOURNAL_KEY = 'cova:password-change';
export const VAULT_SALT_KEY = 'cova:vault-salt';
export const MASTER_VERIFIER_KEY = 'cova:master-password-hash';
export const LEGACY_FIRST_RUN_KEY = 'cova:master-password-initialized';

async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Returns true if the user has already set a real master password
 *  (i.e. they have used CHANGEME and chosen a new one in Settings). */
export function isInitialized(): boolean {
  return storage.getItem(MASTER_VERIFIER_KEY) !== null;
}

/** Returns true if the user has not yet set a real master password.
 *  In that state, the only accepted value is `CHANGEME`. */
export function isFirstTime(): boolean {
  return !isInitialized();
}

const FIRST_TIME_PASSWORD = 'CHANGEME';

const VERIFIER_PREFIX = 'pbkdf2-sha256:600000:';

function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

// This salt is independent of the vault's encryption salt. The verifier
// must never be the encryption key, even when the password is identical.
async function passwordVerifier(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bytes = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, material, 256
  );
  return VERIFIER_PREFIX + btoa(String.fromCharCode(...salt)) + ':' +
    btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

export function createVerifier(password: string) {
  return passwordVerifier(password, crypto.getRandomValues(new Uint8Array(16)));
}

export async function verify(candidate: string): Promise<boolean> {
  if (!candidate) return false;
  const stored = storage.getItem(MASTER_VERIFIER_KEY);
  if (stored === null) return candidate === FIRST_TIME_PASSWORD && !storage.getItem(LEGACY_FIRST_RUN_KEY);
  if (/^[0-9a-f]{64}$/.test(stored)) {
    // Upgrade a legacy verifier only after a successful password check.
    if (!equal(await sha256(candidate), stored)) return false;
    const upgraded = await createVerifier(candidate);
    if (storage.getItem(MASTER_VERIFIER_KEY) !== stored) return false;
    await storage.setItem(MASTER_VERIFIER_KEY, upgraded);
    return true;
  }
  if (!stored.startsWith(VERIFIER_PREFIX)) return false;
  const encoded = stored.slice(VERIFIER_PREFIX.length).split(':')[0];
  if (!/^[A-Za-z0-9+/]{22}==$/.test(encoded)) return false;
  const salt = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const result = await passwordVerifier(candidate, salt);
  return storage.getItem(MASTER_VERIFIER_KEY) === stored && equal(result, stored);
}

export function validateNewPassword(password: string): string | null {
  if (password !== password.trim()) return 'Remove spaces at the start or end.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password === FIRST_TIME_PASSWORD) return 'Choose a password different from the setup password.';
  return null;
}

/** Forget the master password. Used by the "Forgot password?" flow.
 *  After clearing, the next unlock must use `CHANGEME` (first-run
 *  state is restored). */
export async function clearMasterPassword(): Promise<void> {
  await storage.removeItem(MASTER_VERIFIER_KEY);
  await storage.removeItem(LEGACY_FIRST_RUN_KEY);
}

/** Settings deletion keeps the verifier but removes the vault salt. Invalidate
 * other tabs even when idle locking is disabled. Ignore first-time salt creation. */
export function onMasterPasswordChange(callback: (isFirstTimeNow: boolean) => void): () => void {
  const handler = (e: StorageEvent) => {
    if (e.key === MASTER_VERIFIER_KEY || e.key === null ||
        (e.key === VAULT_SALT_KEY && e.oldValue !== null) ||
        (e.key === VAULT_JOURNAL_KEY && e.newValue)) {
      callback(isFirstTime());
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

export const __test__ = { FIRST_TIME_PASSWORD, sha256 };
