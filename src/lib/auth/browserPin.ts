import { base64ToBuffer } from '../crypto/vaultCrypto';
import type { Enrollment } from './vaultPin';

type PinMetadata = Omit<Enrollment, 'wrapped'>;
type BrowserPin = PinMetadata & {
  deviceKey: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  sealed: ArrayBuffer;
};

const STORE = 'enrollments';
const CURRENT = 'current';

// One transaction per change. Never await Web Crypto inside an IndexedDB
// transaction, and don't report success until the write has committed.
function withPin<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, value: unknown) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cova-vault-pin', 1);
    request.onblocked = () => {
      // An open request can still succeed after the other tab closes.
      request.onsuccess = () => request.result.close();
      reject(new Error('PIN storage is busy'));
    };
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const transaction = db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        let result: T;
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(transaction.error ?? new Error('PIN storage unavailable'));
        const read = store.get(CURRENT);
        read.onsuccess = () => {
          try {
            result = action(store, read.result);
          } catch (error) {
            transaction.abort();
            reject(error);
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

function isBrowserPin(value: unknown): value is BrowserPin {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.vault === 'string' && typeof row.salt === 'string' &&
    typeof row.length === 'number' && typeof row.preferPin === 'boolean' &&
    typeof row.remaining === 'number' && Number.isInteger(row.remaining) &&
    row.iv instanceof Uint8Array && row.iv.length === 12 &&
    row.sealed instanceof ArrayBuffer && row.sealed.byteLength === 76 &&
    row.deviceKey instanceof CryptoKey && !row.deviceKey.extractable &&
    row.deviceKey.algorithm.name === 'AES-GCM';
}

function binding({ vault, salt, length, preferPin }: PinMetadata) {
  return new TextEncoder().encode(JSON.stringify([vault, salt, length, preferPin]));
}

export async function saveBrowserPin({ wrapped, ...metadata }: Enrollment, stillUnlocked: () => boolean) {
  // Keep the PIN-wrapped key inside a second envelope specific to this browser.
  // Web Crypto keys don't carry the hardware guarantees of Android Keystore.
  const deviceKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: binding(metadata) }, deviceKey, new Uint8Array(base64ToBuffer(wrapped))
  );
  await withPin('readwrite', (store) => {
    if (!stillUnlocked()) throw new Error('Session ended');
    store.put({ ...metadata, deviceKey, iv, sealed } satisfies BrowserPin, CURRENT);
  });
}

export function browserPinStatus(vault: string) {
  return withPin('readonly', (_, value) => {
    if (value === undefined) return null;
    if (!isBrowserPin(value)) throw new Error('PIN unavailable');
    if (value.vault !== vault) return null;
    const { salt, length, remaining, preferPin } = value;
    return { salt, length, remaining, preferPin };
  });
}

export function clearBrowserPin() {
  return withPin('readwrite', (store) => { store.delete(CURRENT); });
}

export async function unlockBrowserPin(
  vault: string, salt: string, bytes: Uint8Array<ArrayBuffer>, attempts: number,
): Promise<CryptoKey> {
  // Reserve a try before checking the PIN, even across reloads and other tabs.
  const record = await withPin('readwrite', (store, value) => {
    if (!isBrowserPin(value) || value.vault !== vault || value.salt !== salt ||
        value.remaining < 1 || value.remaining > attempts) throw new Error('PIN unavailable');
    store.put({ ...value, remaining: value.remaining - 1 }, CURRENT);
    return value;
  });
  const wrapped = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: record.iv, additionalData: binding(record) }, record.deviceKey, record.sealed
  ));
  const pinKey = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['unwrapKey']);
  const key = await crypto.subtle.unwrapKey(
    'raw', wrapped.subarray(12), pinKey, { name: 'AES-GCM', iv: wrapped.subarray(0, 12) },
    'AES-GCM', false, ['encrypt', 'decrypt']
  );

  // A different tab may have removed or changed the PIN during verification.
  await withPin('readwrite', (store, value) => {
    if (!isBrowserPin(value) || value.vault !== vault || value.salt !== salt) throw new Error('PIN changed');
    store.put({ ...value, remaining: attempts }, CURRENT);
  });
  return key;
}
