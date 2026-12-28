import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Input, Label } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { Toggle } from '@components/ui/Toggle';
import { configurePin, devicePin, getPinStatus, MasterPasswordRequired, MIN_PIN_LENGTH, type PinStatus } from '@lib/auth/vaultPin';

type Action = 'edit' | 'remove';

export function PinSettings({ busy, setBusy }: { busy: boolean; setBusy: (busy: boolean) => void }) {
  const [status, setStatus] = useState<PinStatus | null>();
  const [unavailable, setUnavailable] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [preferPin, setPreferPin] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    getPinStatus().then((current) => {
      if (active) setStatus(current);
    }).catch(() => {
      if (active) setUnavailable(true);
    });
    return () => { active = false; };
  }, []);

  function changeAction(next: Action | null) {
    setAction(next);
    setPassword('');
    setPin('');
    setConfirmation('');
    setError('');
    setNotice('');
    setPreferPin(status?.preferPin ?? true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !action) return;
    setError('');
    if (!password.trim()) return setError('Enter your current master password.');
    if (action === 'edit') {
      if (pin.length < MIN_PIN_LENGTH) return setError('Use at least four digits.');
      if (pin !== confirmation) return setError('The PINs do not match.');
    }
    setBusy(true);
    try {
      await configurePin(password.trim(), action === 'remove' ? null : pin, preferPin);
      const current = await getPinStatus();
      if (action === 'remove' ? current : current?.length !== pin.length || current.preferPin !== preferPin) {
        throw new Error('PIN status unavailable');
      }
      setStatus(current);
      setUnavailable(false);
      changeAction(null);
      setNotice(current ? 'PIN saved.' : 'PIN removed. Use your master password to unlock.');
    } catch (reason) {
      setPassword('');
      setError(reason instanceof MasterPasswordRequired
        ? 'Incorrect master password.'
        : 'Could not update PIN unlock. Check local storage access and try again.');
    } finally {
      setBusy(false);
    }
  }

  const title = unavailable ? 'Reset PIN' : status ? 'Change PIN' : 'Add PIN';
  const loading = status === undefined && !unavailable;
  const removing = action === 'remove';
  const close = () => { if (!busy) changeAction(null); };
  let description = devicePin ? 'Off · This device only' : 'Off · This browser only';
  if (loading) description = 'Checking PIN…';
  if (unavailable) description = 'PIN unavailable';
  if (status) {
    description = status.remaining
      ? `${status.length} digits · ${status.preferPin ? 'PIN' : 'Password'} first`
      : 'Locked · Set a new PIN';
  }

  return (
    <div>
      <button
        type="button" aria-label={title} aria-describedby="pin-status" aria-haspopup="dialog"
        className="flex w-full items-center justify-between gap-3 py-4 text-left rounded-lg enabled:hover:text-cova-primary"
        disabled={busy || loading} onClick={() => changeAction('edit')}
      >
        <span>
          <span className="block text-sm font-medium">PIN unlock</span>
          <span id="pin-status" className="mt-1 block text-xs text-cova-textSecondary">
            {description}
          </span>
        </span>
        {!loading && (
          <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
            {title}<ChevronRight size={16} className="text-cova-textSecondary" aria-hidden="true" />
          </span>
        )}
      </button>
      {unavailable && <p role="alert" className="pb-3 text-sm text-cova-danger">
        Check local storage access and reopen Security, or set a new PIN with your master password.
      </p>}
      {notice && <p role="status" className="pb-3 text-sm text-cova-success">{notice}</p>}
      <Modal isOpen={!!action} onClose={close} title={removing ? 'Remove PIN' : title}>
        <form className="space-y-4" onSubmit={save} noValidate aria-label="Manage PIN">
          <p className="text-sm text-cova-textSecondary">
            {removing
              ? 'You’ll need your master password each time you unlock the vault.'
              : devicePin
                ? 'Your PIN works only on this device and stays out of backups.'
                : 'Your PIN stays in this browser after you refresh or reopen Cova. Only set a PIN on a trusted device.'}
          </p>
          <div>
            <Label htmlFor="pin-master" required>Current master password</Label>
            <Input id="pin-master" type="password" required autoComplete="current-password" value={password}
              onChange={(event) => setPassword(event.target.value)} disabled={busy} />
          </div>
          {!removing && (
            <>
              <div>
                <Label htmlFor="pin-new" required>New PIN</Label>
                <Input id="pin-new" type="password" required inputMode="numeric" autoComplete="off" aria-describedby="pin-length"
                  value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} disabled={busy} />
                <p id="pin-length" className="mt-1 text-xs text-cova-textSecondary">Use at least {MIN_PIN_LENGTH} digits. We recommend 6 or more.</p>
              </div>
              <div>
                <Label htmlFor="pin-confirm" required>Confirm PIN</Label>
                <Input id="pin-confirm" type="password" required inputMode="numeric" autoComplete="off"
                  value={confirmation} onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, ''))} disabled={busy} />
              </div>
              <Toggle label="Show PIN first" checked={preferPin} onChange={setPreferPin} disabled={busy}
                description={preferPin ? 'You can switch to your master password.' : 'Choose Use PIN on the password screen.'} />
              <p className="text-xs text-cova-textSecondary">
                After five incorrect attempts, unlock with your master password and set a new PIN.
              </p>
            </>
          )}
          {error && <p role="alert" className="text-sm text-cova-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary min-h-12 flex-1" disabled={busy} onClick={close}>Cancel</button>
            <button type="submit" className={`min-h-12 flex-auto ${removing ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>
              {busy ? 'Saving…' : removing ? 'Confirm removal' : 'Save PIN'}
            </button>
          </div>
          {(status || unavailable) && !removing && (
            <button type="button" className="btn-ghost min-h-12 w-full text-cova-danger"
              disabled={busy} onClick={() => changeAction('remove')}>Remove PIN</button>
          )}
        </form>
      </Modal>
    </div>
  );
}
