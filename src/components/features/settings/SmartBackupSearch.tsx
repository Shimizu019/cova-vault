import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FileInput, FolderOpen, RotateCw, Search, ShieldCheck } from 'lucide-react';
import { readBackup, type BackupFile } from '@lib/crypto/backup';
import { beginFilePicker } from '@lib/storage/filePicker';
import {
  androidSearch, chooseBackupLocation, pickAndroidFolder, saveFolders, savedFolders, searchFolders,
  type ScanProgress, type ScanResults, type SearchFolder,
} from '@lib/storage/backupSearch';
import { generateId } from '@lib/utils';
import { BackupImport } from './BackupImport';
import { BackupResults } from './BackupResults';
import { SearchLocations } from './SearchLocations';
import './backupSearch.css';

interface Props {
  header?: ReactNode;
  children?: ReactNode;
  setup?: boolean;
}

// The system picker may return a selection before its WebView is visible again.
async function waitForPickerReturn(signal: AbortSignal) {
  if (!document.hidden || signal.aborted) return;
  await new Promise<void>(resolve => {
    function finish() {
      if (document.hidden && !signal.aborted) return;
      document.removeEventListener('visibilitychange', finish);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    document.addEventListener('visibilitychange', finish);
    signal.addEventListener('abort', finish);
  });
}

function SearchIllustration({ moving }: { moving: boolean }) {
  return (
    <svg viewBox="0 0 90 76" className={'bk-symbol' + (moving ? ' bk-moving' : '')} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bk-folder" x1="0" y1="0" x2=".86" y2="1">
          <stop stopColor="#b49afc" /><stop offset="1" stopColor="#7443de" />
        </linearGradient>
      </defs>
      <path d="M10 55V18Q10 11 17 11H32Q35 11 37 13L43 19H64Q71 19 71 26V56Z" fill="#6036b7" stroke="#9e7bf9" strokeWidth="1.5" />
      <rect x="18" y="23" width="46" height="32" rx="4" fill="#e5d9ff" transform="rotate(-7 40 39)" />
      <path d="M11 34Q10 28 17 28H69Q76 28 75 35L70 56Q69 62 62 62H22Q16 62 15 56Z" fill="url(#bk-folder)" stroke="#b99cfe" strokeWidth="1.4" />
      <path d="M23 39H36" stroke="#ede7ff" strokeWidth="3" strokeLinecap="round" />
      <g className="bk-lens" strokeLinecap="round">
        <path d="M72 58L83 69" stroke="#5732af" strokeWidth="9" />
        <circle cx="61" cy="48" r="16.5" fill="#42228b" fillOpacity=".92" stroke="#ece6ff" strokeWidth="4" />
        <path d="M53 47Q54 41 60 40" stroke="#c8acff" strokeWidth="3" />
        <path d="M73 60L82 69" stroke="#eee6ff" strokeWidth="5" />
      </g>
    </svg>
  );
}

export function SmartBackupSearch({ header, children, setup = false }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [checking, setChecking] = useState(androidSearch);
  const [picking, setPicking] = useState(false);
  const [folders, setFolders] = useState<SearchFolder[]>([]);
  const [editing, setEditing] = useState(false);
  const [progress, setProgress] = useState<ScanProgress>();
  const [found, setFound] = useState<{ request: string; results: ScanResults; signal: AbortSignal }>();
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [backup, setBackup] = useState<BackupFile>();
  const scan = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const finishPicker = useRef<(() => void) | null>(null);
  const showResults = found && location.state?.backupResults === found.request;
  const primary = folders.find(folder => folder.primary);
  const busy = picking || reading || checking;
  const accessCheck = useRef<Promise<SearchFolder[]> | null>(null);

  useEffect(() => {
    function dismissResults() {
      scan.current?.abort();
      setFound(undefined);
      setProgress(undefined);
      setEditing(false);
      setBackup(undefined);
      setError('');
    }
    window.addEventListener('popstate', dismissResults);
    async function checkAccess() {
      if (!androidSearch) return;
      const check = savedFolders();
      accessCheck.current = check;
      try {
        const items = await check;
        if (check !== accessCheck.current) return;
        setFolders(items);
      } catch {
        if (check !== accessCheck.current) return;
        dismissResults();
        setFolders([]);
        setError('Could not check folder access. Choose a file manually or select the folder again.');
      } finally {
        if (check === accessCheck.current) {
          accessCheck.current = null;
          setChecking(false);
        }
      }
    }
    function onVisibility() {
      if (!document.hidden && androidSearch) void checkAccess();
    }
    void checkAccess();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      accessCheck.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('popstate', dismissResults);
      scan.current?.abort();
      finishPicker.current?.();
    };
  }, []);

  useEffect(() => {
    if (showResults) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest('.mobile-content, .bk-recovery')?.scrollTo(0, 0);
    }
  }, [showResults]);

  function stop() {
    scan.current?.abort();
    setProgress(undefined);
    setStopped(true);
  }

  async function search(locations = folders) {
    if (progress || reading || !locations.length) return;
    if (document.hidden) {
      setStopped(true);
      return;
    }
    scan.current?.abort();
    const controller = new AbortController();
    scan.current = controller;
    const request = generateId();
    function stopIfHidden() {
      if (document.hidden && !controller.signal.aborted) stop();
    }
    document.addEventListener('visibilitychange', stopIfHidden);
    setProgress({ path: locations[0].path, checked: 0 });
    setStopped(false);
    setError('');
    setFound(undefined);
    try {
      const results = await searchFolders(locations, request, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      setFound({ results, request, signal: controller.signal });
      // Only a temporary ID enters browser history, never filenames or document grants.
      navigate(setup ? '/restore' : '/settings#data', { replace: !!location.state?.backupResults, state: { backupResults: request } });
    } catch (reason) {
      if (controller.signal.aborted) return;
      const code = reason && typeof reason === 'object' && 'code' in reason ? reason.code : undefined;
      if (code === 'CANCELLED') setStopped(true);
      else setError('Could not search the selected folders. Check access or choose a file manually.');
    } finally {
      document.removeEventListener('visibilitychange', stopIfHidden);
      if (!controller.signal.aborted) setProgress(undefined);
    }
  }

  async function selectFolder(forExport: boolean) {
    if (busy || progress) return;
    setPicking(true);
    setError('');
    setStopped(false);
    const current = new AbortController();
    scan.current?.abort();
    scan.current = current;
    try {
      if (forExport) {
        await chooseBackupLocation();
      } else {
        const picked = await pickAndroidFolder();
        if (current.signal.aborted) return;
        await saveFolders([...folders.filter(folder => folder.id !== picked.id), picked]);
      }
      const items = await savedFolders();
      if (current.signal.aborted) return;
      accessCheck.current = null;
      setFolders(items);
      // Only the explicit “Choose folder and search” action starts a scan.
      if (!forExport) {
        await waitForPickerReturn(current.signal);
        if (!current.signal.aborted) await search(items);
      }
    } catch (reason) {
      if (current.signal.aborted || (reason && typeof reason === 'object' && 'code' in reason && reason.code === 'CANCELLED')) return;
      setError(forExport ? 'Choose a folder where Cova can save backups.' : 'Choose a readable folder or a single backup file.');
    } finally {
      setPicking(false);
    }
  }

  async function choose(file?: File) {
    finishPicker.current?.();
    if (!file) return;
    setReading(true);
    setError('');
    try {
      setBackup(await readBackup(file));
    } catch {
      setError('Choose a valid encrypted Cova backup file.');
    } finally {
      setReading(false);
    }
  }

  const manual = (
    <button className="bk-row" disabled={reading || picking} onClick={() => {
      if (!input.current) return;
      finishPicker.current = beginFilePicker();
      input.current.oncancel = finishPicker.current;
      input.current.click();
    }}>
      <FileInput size={19} /><span>{reading ? 'Checking file…' : 'Choose a file manually'}</span><ChevronRight size={17} />
    </button>
  );
  const count = folders.length;
  const folderCount = count + (count === 1 ? ' folder' : ' folders');
  const scanned = found?.results.scanned ?? 0;
  const locationSummary = (
    <>
      <FolderOpen size={21} />
      <span>Search locations
        <small>{scanned} {scanned === 1 ? 'folder' : 'folders'} searched</small>
      </span>
    </>
  );

  return (
    <>
      {!showResults && header}
      <div className="bk-page" id="data">
        {setup && !showResults && (
          <div className="bk-back">
            <button aria-label="Back to vault setup" onClick={() => navigate('/lock', { replace: true })}><ArrowLeft size={21} /></button>
            <h1>Find existing backup</h1>
          </div>
        )}
        <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Encrypted backup file"
          onChange={event => {
            void choose(event.target.files?.[0]);
            event.target.value = '';
          }} />
        {showResults && found ? (
          <>
            <div className="bk-back">
              <button aria-label={setup ? 'Back to backup selection' : 'Back to Backup & Export'} onClick={() => navigate(-1)}><ArrowLeft size={21} /></button>
              <h1 ref={heading} tabIndex={-1}>Smart Backup Search</h1>
            </div>
            <div className="bk-card bk-find bk-compact">
              <button className="bk-row" onClick={() => setEditing(true)}>
                {locationSummary}
                <ChevronRight size={17} />
              </button>
              <button className="bk-rescan" aria-label="Search again" disabled={reading} onClick={() => void search()}><RotateCw size={19} /></button>
            </div>
            <BackupResults results={found.results} request={found.request}
              onLocations={() => setEditing(true)}
              onReview={file => {
                if (!found.signal.aborted && !document.hidden) setBackup(file);
              }} />
            <div className="bk-card bk-direct">{manual}</div>
          </>
        ) : (
          <>
            <section className="bk-card bk-find" aria-label="Smart Backup Search">
              <div className="bk-intro">
                <div>
                  <h2>Smart Backup Search</h2>
                  <p role="status">{progress ? 'Checking folders and subfolders…'
                    : checking ? 'Checking saved folders…'
                    : setup ? 'Select the folder containing your encrypted backup. You’ll need the original master password.'
                    : 'Search only the folders you choose and their subfolders.'}</p>
                </div>
                <SearchIllustration moving={!!progress} />
              </div>
              {progress ? (
                <div className="bk-progress">
                  <div><span>{progress.path}</span><b>{progress.checked} checked</b></div>
                  <progress aria-label="Searching folders" />
                  <button className="bk-secondary" onClick={stop}>Stop search</button>
                </div>
              ) : (
                <>
                  <button className="bk-primary bk-start" disabled={busy}
                    onClick={() => {
                      if (count) void search();
                      else if (androidSearch) void selectFolder(false);
                      else setEditing(true);
                    }}>
                    {count ? <Search size={19} /> : <FolderOpen size={19} />}
                    {count ? 'Search for backups' : androidSearch ? 'Choose folder and search' : 'Choose folders'}
                  </button>
                  {count > 0 && (
                    <button className="bk-row" disabled={busy} onClick={() => setEditing(true)}>
                      <FolderOpen size={20} /><span>Search locations</span><small>{folderCount}</small><ChevronRight size={17} />
                    </button>
                  )}
                  {manual}
                </>
              )}
            </section>
            {stopped && <p role="status" className="bk-paused">Search stopped. Your vault is unchanged.</p>}
            <p className="bk-privacy"><ShieldCheck size={17} />Search stays on this device. You confirm each restore.</p>
            {androidSearch && !setup && !progress && (
              <section className="bk-card bk-find bk-destination" aria-label="Backup location">
                <h2>Backup location</h2>
                <p>{primary ? primary.path : 'Choose a folder for new backups, such as Documents / Cova Backups. You can also save one file at a time.'}</p>
                <button className="bk-row" disabled={busy} onClick={() => void selectFolder(true)}>
                  <FolderOpen size={19} /><span>{primary ? 'Change location' : 'Choose location'}</span><ChevronRight size={17} />
                </button>
              </section>
            )}
          </>
        )}
        {error && <p className="bk-paused" role="alert">{error}</p>}
        {editing && (
          <SearchLocations folders={folders} onClose={() => setEditing(false)} onReconcile={items => {
            scan.current?.abort();
            setFound(undefined);
            setFolders(items);
          }} onSave={items => {
            accessCheck.current = null;
            setEditing(false);
            setFolders(items);
            setError('');
            setStopped(false);
            scan.current?.abort();
            setFound(undefined);
            if (location.state?.backupResults) navigate(-1);
          }} />
        )}
        {backup && <BackupImport backup={backup} setup={setup} onClose={() => setBackup(undefined)} />}
      </div>
      {!showResults && !progress && children}
    </>
  );
}
