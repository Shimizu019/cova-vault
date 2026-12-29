import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { Input, Label } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { decryptBackup, readBackup, type BackupFile } from '@lib/crypto/backup';
import { restoreBackup } from '@lib/crypto/restoreBackup';
import { beginFilePicker } from '@lib/storage/filePicker';
import { useUIStore } from '@store';

export function BackupImport() {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const finishPicker = useRef<(() => void) | null>(null);
  const [backup, setBackup] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function choose(file?: File) {
    finishPicker.current?.();
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setBackup(await readBackup(file));
    } catch {
      useUIStore.getState().addToast('Choose a valid encrypted Cova backup file.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!backup || busy) return;
    setBusy(true);
    setError('');
    const password = new FormData(event.currentTarget).get('password');
    let data: unknown;
    try {
      data = await decryptBackup(backup, typeof password === 'string' ? password : '');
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
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Encrypted backup file"
        onChange={event => {
          void choose(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <Button variant="secondary" disabled={busy} onClick={() => {
        finishPicker.current?.();
        finishPicker.current = beginFilePicker();
        if (input.current) input.current.oncancel = finishPicker.current;
        input.current?.click();
      }}>
        <Upload className="w-4 h-4" /> Import
      </Button>
      <Modal isOpen={!!backup} title="Restore backup" size="sm" onClose={() => !busy && setBackup(null)}>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-cova-text break-all">{backup?.name}</p>
          <p className="text-sm text-cova-textSecondary">
            This replaces your vault records and profile, turns off the home screen widget and locks Cova.
            Your current master password and PIN stay the same. Save a copy of your current vault first.
          </p>
          {backup?.needsPassword && (
            <div>
              <Label htmlFor="backup-password">Master password when this backup was created</Label>
              <Input id="backup-password" name="password" type="password" autoComplete="off"
                required disabled={busy} data-initial-focus />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-cova-danger">{error}</p>}
          <div className="flex flex-wrap-reverse justify-end gap-2">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setBackup(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Restoring…' : 'Restore and lock'}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
