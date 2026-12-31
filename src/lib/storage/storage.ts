import { Preferences } from '@capacitor/preferences';
import { Capacitor, registerPlugin } from '@capacitor/core';

const isNativePlatform = Capacitor.isNativePlatform();
const isNative = Capacitor.isPluginAvailable('Preferences') && isNativePlatform;

const DEBUG = false;

function log(...args: unknown[]) {
  if (DEBUG) console.log('[storage]', ...args);
}

function logError(...args: unknown[]) {
  if (DEBUG) console.error('[storage]', ...args);
}

type Changes = Record<string, string | null>;
const androidStorage = Capacitor.getPlatform() === 'android'
  ? registerPlugin<{ commit(options: { changes: Changes }): Promise<void> }>('VaultStorage')
  : null;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  /** Only present when the entire batch can be committed atomically. */
  commit?(changes: Changes): Promise<void>;
}

interface NativeStorageLike extends StorageLike {
  cacheItem(key: string, value: string): void;
}

let nativeAdapterFlush: () => Promise<void> = async () => undefined;

function createLocalStorageAdapter(): StorageLike {
  return {
    getItem: (key) => {
      const val = localStorage.getItem(key);
      log('getItem(localStorage)', key, val ? `${val.length} chars` : 'null');
      return val;
    },
    setItem: async (key, value) => {
      log('setItem(localStorage)', key, `${value.length} chars`);
      localStorage.setItem(key, value);
    },
    removeItem: async (key) => {
      log('removeItem(localStorage)', key);
      localStorage.removeItem(key);
    },
  };
}

function createNativeAdapter(): NativeStorageLike {
  const cache = new Map<string, string>();
  const inFlight = new Set<Promise<void>>();

  const track = (write: Promise<void>) => {
    inFlight.add(write);
    const settled = () => inFlight.delete(write);
    void write.then(settled, settled);
    return write;
  };

  // Publish values to the synchronous read cache only after the device accepts them.
  const commit = androidStorage && ((changes: Changes) => track(
    androidStorage.commit({ changes }).then(() => {
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) cache.delete(key);
        else cache.set(key, value);
      }
    })
  ));
  const adapter: NativeStorageLike = {
    cacheItem: (key, value) => {
      cache.set(key, value);
    },
    getItem: (key) => {
      if (cache.has(key)) {
        const val = cache.get(key)!;
        log('getItem(native:cache)', key, `${val.length} chars`);
        return val;
      }
      // Synchronous fallback: read from cache only
      // Native reads happen during initStorage()
      log('getItem(native:cache)', key, 'miss, returning null');
      return null;
    },
    commit: commit ?? undefined,
    setItem: (key, value) => commit
      ? commit({ [key]: value })
      : track(Preferences.set({ key, value }).then(() => { cache.set(key, value); })),
    removeItem: (key) => commit
      ? commit({ [key]: null })
      : track(Preferences.remove({ key }).then(() => { cache.delete(key); })),
  };

  nativeAdapterFlush = async () => {
    while (inFlight.size > 0) {
      await Promise.allSettled([...inFlight]);
    }
  };
  return adapter;
}

const nativeAdapter = createNativeAdapter();

export function getStorage(): StorageLike {
  const adapter = isNative ? nativeAdapter : createLocalStorageAdapter();
  log('getStorage()', isNative ? 'native' : 'web');
  return adapter;
}

export async function initStorage(): Promise<void> {
  if ((isNativePlatform && !isNative) || (androidStorage && !Capacitor.isPluginAvailable('VaultStorage'))) {
    throw new Error('Vault storage is unavailable on this device.');
  }
  if (!isNative) {
    log('initStorage: web platform, skipping');
    return;
  }

  log('initStorage: starting...');
  try {
    const result = await Preferences.keys();
    log('initStorage: found keys', result.keys.length, result.keys);
    for (const key of result.keys) {
      const item = await Preferences.get({ key });
      if (item.value !== null) {
        // Hydration populates the synchronous cache without scheduling a rewrite.
        (nativeAdapter as NativeStorageLike).cacheItem(key, item.value);
        log('initStorage: cached', key, `${item.value.length} chars`);
      }
    }
    log('initStorage: complete');
  } catch (err) {
    logError('initStorage failed', err);
    throw new Error('Could not read vault storage. Please retry.');
  }
}

export async function flushStorage(): Promise<void> {
  if (!isNative) return;
  log('flushStorage: waiting for pending native writes');
  await nativeAdapterFlush();
  log('flushStorage: complete');
}

export { isNative };
