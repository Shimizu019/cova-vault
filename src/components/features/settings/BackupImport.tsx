import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { Input, Label } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { decryptBackup, type BackupFile } from '@lib/crypto/backup';
import { restoreBackup, restoreFreshBackup } from '@lib/crypto/restoreBackup';

interface Props {
  backup: BackupFile;
  setup?: boolean;
  onClose: () => void;
}

export function BackupImport({ backup, setup, onClose }: Props) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  if (setup && !backup.salt) {
    return (
      <Modal isOpen title="Original vault required" size="sm" overlayClassName="bk-modal" onClose={onClose}>
        <div className="bk-dialog">
          <p>This version 1 backup needs the original vault. Open that installation and export a new backup, or choose a version 2 file.</p>
          <button className="bk-secondary" onClick={onClose}>Back to selection</button>
        </div>
      </Modal>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setError('');
    const password = new FormData(event.currentTarget).get('password');
    const original = typeof password === 'string' ? password : '';
    if (setup) {
      try {
        await restoreFreshBackup(backup, original);
        navigate('/lock', { replace: true, state: { restored: true } });
      } catch {
        setError('Could not restore. Check the original password, backup file and available storage.');
        setBusy(false);
      }
      return;
    }
    let data: unknown;
    try {
      data = await decryptBackup(backup, original);
    } catch {
      setError(backup.salt
        ? 'Could not open this backup. Check the original password and file.'
        : 'This older backup needs the original vault and its original password. Keep that installation intact.');
      setBusy(false);
      return;
    }
    try {
      await restoreBackup(data, !backup.salt);
      // Lock closes the write gates and resets in-memory stores after navigation.
      navigate('/lock', { replace: true, state: { restored: true } });
    } catch {
      setError('Restore failed. Check the file and available storage. Restart Cova before trying again.');
      setBusy(false);
    }
  }

  return (
    <Modal isOpen title="Review restore" size="sm" overlayClassName="bk-modal" onClose={() => !busy && onClose()}>
      <form onSubmit={submit} className="bk-dialog">
        <b>{backup.name}</b>
        {setup ? (
          <p>Use the master password from this backup to restore and unlock your vault. You can set a new PIN after unlocking.</p>
        ) : <div className="bk-warning">
          <TriangleAlert size={20} />
          <div>
            <b>This will replace your vault records and profile.</b>
            <p>Save a copy of your current vault first. Restoring turns off the home screen widget and locks Cova.
              Your current master password and PIN stay the same.</p>
          </div>
        </div>}
        {(setup || backup.needsPassword) && (
          <div>
            <Label htmlFor="backup-password">Master password when this backup was created</Label>
            <Input id="backup-password" name="password" type="password" autoComplete="off"
              required disabled={busy} data-initial-focus />
          </div>
        )}
        <label className="bk-consent">
          <input type="checkbox" required checked={confirmed} disabled={busy}
            onChange={event => setConfirmed(event.target.checked)} />
          {setup ? 'Restore this backup on this device.' : 'I understand what this restore will replace.'}
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="bk-dialog-actions">
          <button type="button" className="bk-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="bk-primary" disabled={busy || !confirmed}>
            {busy ? 'Restoring…' : setup ? 'Restore vault' : 'Restore and lock'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
