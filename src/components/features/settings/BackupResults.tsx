import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileLock2, Folder, FolderSearch, TriangleAlert } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import type { BackupFile } from '@lib/crypto/backup';
import { openMatch, type BackupMatch, type ScanResults } from '@lib/storage/backupSearch';

interface Props {
  results: ScanResults;
  request: string;
  onLocations?: () => void;
  onReview: (backup: BackupFile) => void;
}

function FileTitle({ file }: { file: BackupMatch }) {
  const modified = file.modified > 0
    ? new Date(file.modified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : 'Unknown date';
  const size = file.size >= 1024 * 1024
    ? (file.size / (1024 * 1024)).toFixed(1) + ' MB'
    : Math.ceil(file.size / 1024) + ' KB';
  return (
    <div className="bk-file-title">
      <span className="bk-file-symbol"><FileLock2 size={21} /></span>
      <div>
        <b>{file.name}</b>
        <small>{modified}{file.size >= 0 && ' · ' + size}</small>
      </div>
    </div>
  );
}

export function BackupResults({ results, request, onLocations, onReview }: Props) {
  const [oldestFirst, setOldestFirst] = useState(false);
  const [selected, setSelected] = useState<BackupMatch>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const files = useMemo(() => [...results.files].sort((a, b) =>
    oldestFirst ? a.modified - b.modified : b.modified - a.modified), [results.files, oldestFirst]);

  async function review() {
    if (busy || !selected) return;
    setBusy(true);
    setError('');
    try {
      const backup = await openMatch(request, selected);
      setSelected(undefined);
      onReview(backup);
    } catch {
      setError('This file changed or cannot be read. Search again or choose the file manually.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Search results">
      {(results.unavailable > 0 || results.skipped > 0 || results.limited) && (
        <div className="bk-warning" role="status">
          <TriangleAlert size={20} />
          <div>
            <b>Some locations or files were skipped</b>
            {results.unavailable > 0 && <p>{results.unavailable} {results.unavailable === 1 ? 'folder was' : 'folders were'} unavailable. Check folder access and try again.</p>}
            {results.skipped > 0 && <p>{results.skipped} {results.skipped === 1 ? 'file was' : 'files were'} unreadable or over 16 MB. You can choose a file manually.</p>}
            {results.limited && <p>Search limit reached. {onLocations
              ? 'Select fewer folders to see more results.'
              : 'Choose a file manually if your backup is missing.'}</p>}
          </div>
        </div>
      )}
      {files.length === 0 ? (
        <div className="bk-no-files">
          <FolderSearch size={36} />
          <h2>No backups found</h2>
          <p>{onLocations ? 'Try another folder or select an encrypted Cova JSON file below.'
            : 'You can still choose an encrypted Cova JSON file below.'}</p>
          {onLocations && <button className="bk-link" onClick={onLocations}>Change folders</button>}
        </div>
      ) : (
        <>
          <div className="bk-result-head">
            <h2>{files.length} {files.length === 1 ? 'backup' : 'backups'} found</h2>
            <label className="bk-sort">
              {oldestFirst ? 'Oldest first' : 'Newest first'} <ChevronDown size={15} />
              <select aria-label="Sort backups" value={oldestFirst ? 'oldest' : 'newest'}
                onChange={event => setOldestFirst(event.target.value === 'oldest')}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </label>
          </div>
          <ul className="bk-files">
            {files.map(file => (
              <li key={file.id}>
                <button className="bk-result" onClick={() => { setError(''); setSelected(file); }}>
                  <div>
                    <FileTitle file={file} />
                    <span className="bk-path"><Folder size={15} />{file.folder}</span>
                  </div>
                  <ChevronRight size={18} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {selected && (
        <Modal isOpen overlayClassName="bk-modal" title="Backup details" size="sm" onClose={() => !busy && setSelected(undefined)}>
          <div className="bk-dialog">
            <FileTitle file={selected} />
            <dl className="bk-details">
              <div><dt><Folder size={16} />Folder location</dt><dd>{selected.folder}</dd></div>
              <div><dt>Format</dt><dd>Encrypted Cova JSON · v{selected.version}</dd></div>
            </dl>
            <p className="bk-hint">Review the restore before changing anything in your vault.</p>
            {error && <p role="alert">{error}</p>}
            <div className="bk-dialog-actions">
              <button className="bk-secondary" disabled={busy} onClick={() => setSelected(undefined)}>Cancel</button>
              <button className="bk-primary" disabled={busy} onClick={() => void review()}>
                {busy ? 'Reading file…' : 'Review restore'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
