import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, LayoutGrid, Loader2, LockKeyhole } from 'lucide-react';
import { APP_NAME } from '@lib/appName';
import { useSettingsStore } from '@store';
import { isFirstTime, verify, clearMasterPassword, onMasterPasswordChange, VAULT_JOURNAL_KEY } from '@lib/auth/authStorage';
import { clearVaultPin, getPinStatus, unlockWithPin, type PinStatus } from '@lib/auth/vaultPin';
import { completeUnlock, deriveKey, setVaultKey, getOrCreateVaultSalt, purgeVaultData } from '@lib/crypto/vaultStorage';
import { saveFolders } from '@lib/storage/backupSearch';
import { flushStorage, getStorage } from '@lib/storage/storage';
import { hydrateAllStores, resetVaultPersistence } from '@lib/storage/vaultPersistence';
import { flushEncryptedPersistence } from '@lib/crypto/encryptedStorage';
import { clearWidgetSnapshot, startWidgetSync } from '@lib/export/widgetSnapshot';
import { isOnboardingComplete, getOnboardingNotificationOutcome } from '@lib/startup/onboardingState';
import { PasswordLock } from '@features/lock/PasswordLock';
import { UnlockEntry } from '@features/lock/UnlockEntry';
import logo from '@/assets/image/CovaLogo.png';
import '@features/lock/lock.css';

const methods = [
  { name: 'PIN', icon: LayoutGrid },
  { name: 'Password', icon: KeyRound },
] as const;
const lockedMessage = 'PIN locked. Use your master password, then set a new PIN in Security.';

function closeSession() {
  setVaultKey(null);
  resetVaultPersistence();
}

export function Lock() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const requirePassword = state?.requirePassword === true;
  const restored = state?.restored === true;
  const [firstTime, setFirstTime] = useState(isFirstTime);
  const [status, setStatus] = useState<PinStatus | null>(null);
  const [pin, setPin] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const active = useRef(false);
  const vaultRevision = useRef(0);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    // The sidebar and browser history can also take us directly to /lock.
    closeSession();
    async function prepare() {
      await flushEncryptedPersistence();
      await flushStorage();
      const current = await getPinStatus();
      if (cancelled) return;
      setStatus(current);
      setPin(Boolean(current?.remaining && current.preferPin && !requirePassword));
      if (current?.remaining === 0) setError(lockedMessage);
    }
    prepare().catch(() => {
      if (!cancelled) setError('PIN unavailable. Use your master password.');
    }).finally(() => {
      if (!cancelled) setBusy(false);
    });
    const unsubscribe = onMasterPasswordChange((initial) => {
      vaultRevision.current++;
      closeSession();
      setFirstTime(initial);
      setStatus(null);
      setPin(false);
      edit('');
    });
    return () => {
      active.current = false;
      cancelled = true;
      unsubscribe();
    };
  }, [requirePassword]);

  function edit(next: string) {
    setError('');
    setValue(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const revision = vaultRevision.current;
    const entered = pin ? value : value.trim();
    if (pin && entered.length !== status?.length) return setError('Enter all PIN digits.');
    if (!entered) return setError('Enter your master password.');
    setBusy(true);
    setError('');
    try {
      let key: CryptoKey;
      if (pin) {
        try {
          key = await unlockWithPin(entered);
        } catch {
          setValue('');
          const latest = await getPinStatus().catch(() => null);
          setStatus(latest);
          if (!latest?.remaining) {
            setPin(false);
            setError(latest ? lockedMessage : 'PIN unavailable. Use your master password.');
          } else {
            setError(`PIN not accepted. ${latest.remaining} ${latest.remaining === 1 ? 'attempt' : 'attempts'} left.`);
          }
          return;
        }
      } else {
        if (!(await verify(entered))) return setError('Incorrect master password.');
        key = (await deriveKey(entered, await getOrCreateVaultSalt())).key;
      }
      if (!active.current) return;
      if (revision !== vaultRevision.current) return setError('Vault changed. Unlock again.');
      if (getStorage().getItem(VAULT_JOURNAL_KEY) !== null) {
        setError('Vault update pending. Restart Cova before unlocking.');
        return;
      }
      setVaultKey(key);
      // Do not publish a session or write settings before hydration completes.
      const results = await hydrateAllStores();
      if (!active.current || revision !== vaultRevision.current) {
        closeSession();
        return;
      }
      if (results.some((item) => item.status === 'failed')) {
        closeSession();
        setError('Some vault data could not be read. Restart Cova and try again. Keep your app data intact.');
        return;
      }
      useSettingsStore.getState().updateSettings({
        lastUnlockedAt: new Date().toISOString(),
        onboardingComplete: isOnboardingComplete(),
        notificationsRequested: getOnboardingNotificationOutcome() === 'granted',
        storageRequested: true,
      });
      completeUnlock(pin ? 'pin' : 'password');
      startWidgetSync();
      navigate(firstTime || requirePassword ? '/settings#security' : '/dashboard', { replace: true });
    } catch {
      closeSession();
      setError('Could not open the vault. Restart Cova and try again.');
    } finally {
      if (active.current) setBusy(false);
    }
  }

  async function reset() {
    if (busy || !window.confirm(
      'Reset vault? This permanently deletes all encrypted data on this device, including credentials, notes, wallets and the PIN. This cannot be undone.'
    )) return;
    setBusy(true);
    try {
      await saveFolders([]);
      await clearWidgetSnapshot();
      await clearVaultPin();
      await purgeVaultData();
      await clearMasterPassword();
      await flushStorage();
      // Discard in-memory records from the previous vault after an explicit reset.
      window.location.replace('/lock');
    } catch {
      setError('Reset did not finish. Restart Cova and try again.');
      setBusy(false);
    }
  }

  function switchMethod(usePin: boolean) {
    if (busy || usePin === pin) return;
    edit('');
    setPin(usePin);
  }

  if (!pin || !status?.remaining || requirePassword) {
    return (
      <PasswordLock
        password={value}
        firstTime={firstTime}
        isSubmitting={busy}
        restored={restored}
        visibleError={error}
        handlePasswordChange={edit}
        handleSubmit={submit}
        handleForgotPassword={reset}
        onUsePin={status?.remaining && !requirePassword ? () => switchMethod(true) : undefined}
      />
    );
  }

  return (
    <main className="vault-lock">
      <div className="lock-body">
        <header>
          <h1><img src={logo} alt={APP_NAME} /></h1>
          <p>Coded for privacy. Your credentials remain encrypted, local, and fully under your control.</p>
        </header>
        {restored && <p role="status" className="text-sm text-cova-success">Backup restored. Unlock to continue.</p>}
        <section className="cova-corner-brackets" aria-label="Vault access">
          <span className="cova-cb-bl" aria-hidden="true" />
          <span className="cova-cb-br" aria-hidden="true" />
          <form aria-label="Unlock vault" onSubmit={submit}>
            <fieldset disabled={busy} className="min-w-0">
              <div className="method-picker cova-mono" role="group" aria-label="Unlock method">
                {methods.map(({ name, icon: Icon }) => (
                  <button
                    type="button"
                    key={name}
                    aria-pressed={name === 'PIN'}
                    onClick={() => switchMethod(name === 'PIN')}
                  >
                    <Icon size={16} aria-hidden="true" />{name}
                  </button>
                ))}
              </div>
              <UnlockEntry pinLength={status.length} value={value} invalid={!!error} onChange={edit} />
              <p role="alert" id="unlock-status">{error}</p>
              <button type="submit" className="unlock-button cova-mono" aria-busy={busy}>
                {busy && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}
                Unlock vault
              </button>
            </fieldset>
          </form>
        </section>
      </div>
      <footer className="cova-mono">
        <LockKeyhole size={14} aria-hidden="true" />
        <span>Vault locked</span>
        {import.meta.env.DEV && <Link to="/diagnostics" aria-disabled={busy} onClick={(event) => { if (busy) event.preventDefault(); }}>
          Diagnostics
        </Link>}
      </footer>
    </main>
  );
}
