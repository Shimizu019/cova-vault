import { createVerifier, isFirstTime, validateNewPassword, verify } from './authStorage';
import { clearVaultPin, MasterPasswordRequired } from './vaultPin';
import { bufferToBase64, deriveKey, encryptData } from '../crypto/vaultCrypto';
import { decryptPayload, setVaultKey, unlockMethod } from '../crypto/vaultStorage';
import { replaceVaultRecords } from '../storage/vaultTransaction';

export async function changeMasterPassword(password: string, currentPassword: string) {
  if (validateNewPassword(password) || unlockMethod() !== 'password') {
    throw new Error('Password change unavailable.');
  }
  await replaceVaultRecords(async records => {
    // Check inside the vault transaction, before touching the PIN or any records.
    if (!isFirstTime() && (!currentPassword || !(await verify(currentPassword)))) {
      throw new MasterPasswordRequired();
    }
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
      afterCommit: clearVaultPin,
    };
  });
  setVaultKey(null);
}
