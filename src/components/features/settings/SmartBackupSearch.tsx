import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FileInput, FolderOpen, RotateCw, Search, ShieldCheck } from 'lucide-react';
import { readBackup, type BackupFile } from '@lib/crypto/backup';
import { beginFilePicker } from '@lib/storage/filePicker';
import { savedFolders, searchFolders, type ScanProgress, type ScanResults, type SearchFolder } from '@lib/storage/backupSearch';
import { generateId } from '@lib/utils';
import { BackupImport } from './BackupImport';
import { BackupResults } from './BackupResults';
import { SearchLocations } from './SearchLocations';
import './backupSearch.css';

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

export function SmartBackupSearch({ header, children }: { header: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [folders, setFolders] = useState<SearchFolder[]>();
  const [editing, setEditing] = useState(false);
  const [progress, setProgress] = useState<ScanProgress>();
  const [found, setFound] = useState<{ request: string; results: ScanResults }>();
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [backup, setBackup] = useState<BackupFile>();
  const scan = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const finishPicker = useRef<(() => void) | null>(null);
  const showResults = found && location.state?.backupResults === found.request;

  useEffect(() => {
    let active = true;
    function dismissResults() {
      scan.current?.abort();
      setFound(undefined);
      setProgress(undefined);
      setEditing(false);
      setBackup(undefined);
      setError('');
    }
    window.addEventListener('popstate', dismissResults);
    savedFolders().then(items => {
      if (active) setFolders(items);
    }).catch(() => {
      if (active) {
        setFolders([]);
        setError('Could not load saved locations. Select folders again or choose a file manually.');
      }
    });
    return () => {
      active = false;
      window.removeEventListener('popstate', dismissResults);
      scan.current?.abort();
      finishPicker.current?.();
    };
  }, []);

  useEffect(() => {
    if (showResults) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest('.mobile-content')?.scrollTo(0, 0);
    }
  }, [showResults]);

  function stop() {
    scan.current?.abort();
    setProgress(undefined);
    setStopped(true);
  }

  async function search() {
    if (!folders?.length || progress) return;
    scan.current?.abort();
    const controller = new AbortController();
    scan.current = controller;
    const request = generateId();
    setProgress({ path: folders[0].path, checked: 0 });
    setStopped(false);
    setError('');
    setFound(undefined);
    try {
      const results = await searchFolders(folders, request, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      setFound({ results, request });
      // Only a temporary ID enters browser history, never filenames or document grants.
      navigate('/settings#data', { replace: !!location.state?.backupResults, state: { backupResults: request } });
    } catch {
      if (!controller.signal.aborted) setError('Could not search these folders. Check access or choose a file manually.');
    } finally {
      if (!controller.signal.aborted) setProgress(undefined);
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
    <button className="bk-row" disabled={reading} onClick={() => {
      if (!input.current) return;
      finishPicker.current = beginFilePicker();
      input.current.oncancel = finishPicker.current;
      input.current.click();
    }}>
      <FileInput size={19} /><span>{reading ? 'Checking file…' : 'Choose a file manually'}</span><ChevronRight size={17} />
    </button>
  );
  const count = folders?.length ?? 0;
  const folderCount = count + (count === 1 ? ' folder' : ' folders');

  return (
    <>
      {!showResults && header}
      <div className="bk-page" id="data">
        <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Encrypted backup file"
          onChange={event => {
            void choose(event.target.files?.[0]);
            event.target.value = '';
          }} />
        {showResults && found ? (
          <>
            <div className="bk-back">
              <button aria-label="Back to Backup & Export" onClick={() => navigate(-1)}><ArrowLeft size={21} /></button>
              <h1 ref={heading} tabIndex={-1}>Smart Backup Search</h1>
            </div>
            <div className="bk-card bk-find bk-compact">
              <button className="bk-row" onClick={() => setEditing(true)}>
                <FolderOpen size={21} />
                <span>Search locations<small>
                  {found.results.scanned} {found.results.scanned === 1 ? 'folder' : 'folders'} searched
                </small></span>
                <ChevronRight size={17} />
              </button>
              <button className="bk-rescan" aria-label="Search again" onClick={() => void search()}><RotateCw size={19} /></button>
            </div>
            <BackupResults results={found.results} request={found.request} onLocations={() => setEditing(true)} onReview={setBackup} />
            <div className="bk-card bk-direct">{manual}</div>
          </>
        ) : (
          <>
            <section className="bk-card bk-find" aria-label="Smart Backup Search">
              <div className="bk-intro">
                <div>
                  <h2>Smart Backup Search</h2>
                  <p>{progress ? 'Checking folders and subfolders…' : 'Find Cova backups in your selected folders and subfolders.'}</p>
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
                  <button className="bk-primary bk-start" disabled={!folders || reading}
                    onClick={() => count ? void search() : setEditing(true)}>
                    <Search size={19} />{!folders ? 'Loading locations…' : count ? 'Search for backups' : 'Choose folders'}
                  </button>
                  <button className="bk-row" disabled={!folders || reading} onClick={() => setEditing(true)}>
                    <FolderOpen size={20} /><span>Search locations</span><small>{folderCount}</small><ChevronRight size={17} />
                  </button>
                  {manual}
                </>
              )}
            </section>
            {stopped && <p role="status" className="bk-paused">Search stopped. Your vault is unchanged.</p>}
            <p className="bk-privacy"><ShieldCheck size={17} />Searching won’t open or restore your vault.</p>
          </>
        )}
        {error && <p className="bk-paused" role="alert">{error}</p>}
        {editing && folders && (
          <SearchLocations folders={folders} onClose={() => setEditing(false)} onReconcile={items => {
            scan.current?.abort();
            setFound(undefined);
            setFolders(items);
          }} onSave={items => {
            setEditing(false);
            setFolders(items);
            setError('');
            setStopped(false);
            scan.current?.abort();
            setFound(undefined);
            if (location.state?.backupResults) navigate(-1);
          }} />
        )}
        {backup && <BackupImport backup={backup} onClose={() => setBackup(undefined)} />}
      </div>
      {!showResults && !progress && children}
    </>
  );
}
