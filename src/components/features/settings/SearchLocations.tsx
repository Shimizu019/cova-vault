import { useRef, useState } from 'react';
import { Folder, FolderPlus } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { beginFilePicker } from '@lib/storage/filePicker';
import { androidSearch, browserFolder, pickAndroidFolder, savedFolders, saveFolders, type SearchFolder } from '@lib/storage/backupSearch';

interface Props {
  folders: SearchFolder[];
  onSave: (folders: SearchFolder[]) => void;
  onReconcile: (folders: SearchFolder[]) => void;
  onClose: () => void;
}

export function SearchLocations({ folders, onSave, onReconcile, onClose }: Props) {
  const [options, setOptions] = useState(folders);
  const [selected, setSelected] = useState(() => new Set(folders.map(folder => folder.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const finishPicker = useRef<(() => void) | null>(null);

  function toggle(id: string, enabled: boolean) {
    const next = new Set(selected);
    if (enabled) next.add(id);
    else next.delete(id);
    setSelected(next);
  }

  function include(folder: SearchFolder) {
    setOptions(current => current.some(item => item.id === folder.id) ? current : [...current, folder]);
    toggle(folder.id, true);
  }

  async function pick() {
    setError('');
    if (!androidSearch) {
      const field = input.current;
      if (!field || !('webkitdirectory' in field)) {
        setError('This browser cannot select folders. Choose a file manually instead.');
        return;
      }
      field.webkitdirectory = true;
      finishPicker.current = beginFilePicker();
      field.oncancel = finishPicker.current;
      field.click();
      return;
    }
    setBusy(true);
    try {
      include(await pickAndroidFolder());
    } catch (reason) {
      if (!(reason && typeof reason === 'object' && 'code' in reason && reason.code === 'CANCELLED')) {
        setError('Cova could not access this folder. Choose a different folder or a single file.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    const next = options.filter(item => selected.has(item.id));
    setBusy(true);
    setError('');
    try {
      await saveFolders(next);
      onSave(next);
    } catch {
      try {
        const granted = await savedFolders();
        setOptions(granted);
        setSelected(new Set(granted.map(folder => folder.id)));
        onReconcile(granted);
        setError('Some changes failed. Review the folders that still have access and try again.');
      } catch {
        setOptions([]);
        setSelected(new Set());
        onReconcile([]);
        setError('Could not check folder permissions. Reopen Backup & Export to review access.');
      }
      setBusy(false);
    }
  }

  return (
    <Modal isOpen overlayClassName="bk-modal" title="Search locations" size="sm" onClose={() => !busy && onClose()}>
      <div className="bk-dialog">
        <p>Choose which folders and subfolders to search. {androidSearch
          ? 'Cova remembers these folders on this device. Uncheck a folder and save to remove access.'
          : 'Each selection adds a folder for this visit. To refresh a folder, uncheck the old selection and add it again.'}</p>
        {options.length > 0 && (
          <div className="bk-options">
            {options.map(folder => (
              <label key={folder.id}>
                <Folder size={19} />
                <span>{folder.path}{folder.primary && <small>Backup location · Uncheck to stop saving here</small>}</span>
                <input type="checkbox" checked={selected.has(folder.id)} disabled={busy}
                  onChange={event => toggle(folder.id, event.target.checked)} />
              </label>
            ))}
          </div>
        )}
        <input type="file" multiple hidden ref={input} aria-label="Choose folder" onChange={event => {
          finishPicker.current?.();
          const field = event.currentTarget;
          const files = Array.from(field.files ?? []);
          field.value = '';
          if (!files.length) {
            setError('This folder contains no files. Choose another folder.');
            return;
          }
          include(browserFolder(files, options));
        }} />
        <button className="bk-secondary" disabled={busy} onClick={() => void pick()}>
          <FolderPlus size={19} /> Add folder
        </button>
        {error && <p role="alert">{error}</p>}
        <div className="bk-dialog-actions">
          <button className="bk-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="bk-primary" onClick={() => void save()} disabled={busy || !options.length}>Save locations</button>
        </div>
      </div>
    </Modal>
  );
}
