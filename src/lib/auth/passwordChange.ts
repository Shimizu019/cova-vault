import { createVerifier, validateNewPassword } from './authStorage';
import { clearVaultPin } from './vaultPin';
import { bufferToBase64, deriveKey, encryptData } from '../crypto/vaultCrypto';
import { decryptPayload, setVaultKey, unlockMethod } from '../crypto/vaultStorage';
import { replaceVaultRecords } from '../storage/vaultTransaction';

export async function changeMasterPassword(password: string) {
  if (validateNewPassword(password) || unlockMethod() !== 'password') {
    throw new Error('Password change unavailable.');
  }
  await replaceVaultRecords(async records => {
    const verifier = await createVerifier(password);
    const next = await deriveKey(password);
    const encrypted = new Map<string, string>();
    for (const [key, current] of Object.entries(records)) {
      if (current === null) continue;
      const { nonce, ciphertext } = await encryptData(next.key, await decryptPayload(current));
      encrypted.set(key, JSON.stringify({ iv: nonce, data: ciphertext }));
    }
    return {
      encrypted,
      passwordChange: { verifier, salt: bufferToBase64(new Uint8Array(next.salt).buffer) },
      beforeWrite: clearVaultPin,
    };
  });
  setVaultKey(null);
}
