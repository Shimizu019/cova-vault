import { Capacitor, registerPlugin } from '@capacitor/core';
import { isInitialized, verify } from './authStorage';
import { base64ToBuffer, bufferToBase64, deriveVaultBytes } from '../crypto/vaultCrypto';
import { getVaultKey, unlockMethod } from '../crypto/vaultStorage';
import { getStorage } from '../storage/storage';
import { browserPinStatus, clearBrowserPin, saveBrowserPin, unlockBrowserPin } from './browserPin';

export const MIN_PIN_LENGTH = 4;
export class MasterPasswordRequired extends Error {}
const ATTEMPTS = 5;
const PIN_ITERATIONS = 600_000;
export const devicePin = Capacitor.getPlatform() === 'android';

export interface PinStatus {
  length: number;
  remaining: number;
  preferPin: boolean;
}

export interface Enrollment extends PinStatus {
  vault: string;
  salt: string;
  wrapped: string;
}

const nativePin = registerPlugin<{
  enroll(record: Enrollment): Promise<void>;
  status(options: { vault: string }): Promise<Partial<Enrollment>>;
  unlock(options: { vault: string; salt: string; pinKey: string }): Promise<{ key: string }>;
  clear(): Promise<void>;
}>('VaultPin');

function vaultId() {
  return isInitialized() ? getStorage().getItem('cova:vault-salt') : null;
}

async function enrollment() {
  const vault = vaultId();
  if (!vault) return null;
  const record = devicePin ? await nativePin.status({ vault }) : await browserPinStatus(vault);
  if (!record?.salt) return null;
  const { length, remaining, preferPin, salt } = record;
  if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < MIN_PIN_LENGTH ||
      typeof remaining !== 'number' || !Number.isInteger(remaining) || remaining < 0 ||
      remaining > ATTEMPTS || typeof preferPin !== 'boolean' || base64ToBuffer(salt).length !== 16) {
    throw new Error('PIN unavailable');
  }
  return { vault, salt, length, remaining, preferPin };
}

export async function getPinStatus(): Promise<PinStatus | null> {
  const record = await enrollment();
  if (!record) return null;
  return { length: record.length, remaining: record.remaining, preferPin: record.preferPin };
}

async function pinBytes(pin: string, salt: string) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']
  );
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: PIN_ITERATIONS, salt: new Uint8Array(base64ToBuffer(salt)),
  }, material, 256));
}

export async function clearVaultPin() {
  if (devicePin) await nativePin.clear();
  else if (vaultId()) await clearBrowserPin();
}

export async function configurePin(password: string, pin: string | null, preferPin: boolean) {
  const vault = vaultId();
  const session = getVaultKey();
  if (unlockMethod() !== 'password' || !vault || !session || !(await verify(password))) {
    throw new MasterPasswordRequired();
  }
  const stillUnlocked = () => vaultId() === vault && session === getVaultKey() && unlockMethod() === 'password';
  if (!stillUnlocked()) throw new MasterPasswordRequired();
  if (pin === null) {
    await clearVaultPin();
    return;
  }
  if (!/^\d+$/.test(pin) || pin.length < MIN_PIN_LENGTH) {
    throw new Error('Use at least four digits.');
  }

  const salt = bufferToBase64(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await pinBytes(pin, salt);
  try {
    const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt']);
    const raw = await deriveVaultBytes(password, new Uint8Array(base64ToBuffer(vault)));
    try {
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw);
      const wrapped = bufferToBase64(new Uint8Array([...iv, ...new Uint8Array(ciphertext)]).buffer);
      if (!stillUnlocked()) throw new Error('Session ended.');
      const record = { vault, salt, wrapped, length: pin.length, preferPin, remaining: ATTEMPTS };
      if (devicePin) await nativePin.enroll(record);
      else await saveBrowserPin(record, stillUnlocked);
    } finally {
      raw.fill(0);
    }
  } finally {
    bytes.fill(0);
  }
}

export async function unlockWithPin(pin: string): Promise<CryptoKey> {
  const record = await enrollment();
  if (!record || !record.remaining || pin.length !== record.length || !/^\d+$/.test(pin)) {
    throw new Error('PIN unavailable');
  }
  const { salt, vault } = record;
  const bytes = await pinBytes(pin, salt);
  try {
    if (!devicePin) {
      const key = await unlockBrowserPin(vault, salt, bytes, ATTEMPTS);
      if (vault !== vaultId()) throw new Error('Vault changed');
      return key;
    }
    const result = await nativePin.unlock({ vault, salt, pinKey: bufferToBase64(bytes.buffer) });
    const raw = new Uint8Array(base64ToBuffer(result.key));
    try {
      if (vault !== vaultId() || raw.length !== 32) throw new Error('Vault changed');
      return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    } finally {
      raw.fill(0);
    }
  } finally {
    bytes.fill(0);
  }
}
