import { useEffect } from 'react';
import { isPickingFile } from '@lib/storage/filePicker';
import { useNavigate } from 'react-router-dom';
import { setVaultKey } from '@lib/crypto/vaultStorage';
import { onMasterPasswordChange } from '@lib/auth/authStorage';
import { useSettingsStore } from '@store';
import { resetVaultPersistence } from '@lib/storage/vaultPersistence';

const MIN_TIMEOUT = 60 * 1000;
const BACKGROUND_TIMEOUT = 1000;

export function useAutoLock() {
  const navigate = useNavigate();
  const { autoLock, autoLockTimeout } = useSettingsStore(state => state.settings);

  useEffect(() => {
    const lock = () => {
      setVaultKey(null);
      resetVaultPersistence();
      navigate('/lock', { replace: true });
    };

    // Invalidate stale sessions even if the user disabled idle locking.
    const unsubscribe = onMasterPasswordChange(lock);
    if (!autoLock) return unsubscribe;

    const timeout = Math.max(autoLockTimeout, MIN_TIMEOUT);
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;
    let timer: ReturnType<typeof setTimeout>;
    let deadline = Date.now() + timeout;

    const schedule = () => {
      clearTimeout(timer);
      const remaining = deadline - Date.now();
      if (remaining <= 0) lock();
      else timer = setTimeout(lock, remaining);
    };
    const background = () => {
      if (isPickingFile()) return;
      deadline = Math.min(deadline, Date.now() + BACKGROUND_TIMEOUT);
      schedule();
    };
    const resume = () => {
      // Android can suspend the timer. Check elapsed time before accepting input.
      if (Date.now() >= deadline) return lock();
      if (document.hidden) return;
      deadline = Date.now() + timeout;
      schedule();
    };
    const visibility = () => document.hidden ? background() : resume();

    visibility();
    for (const event of events) window.addEventListener(event, resume, { passive: true });
    window.addEventListener('blur', background);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      unsubscribe();
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, resume);
      window.removeEventListener('blur', background);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [navigate, autoLock, autoLockTimeout]);
}
