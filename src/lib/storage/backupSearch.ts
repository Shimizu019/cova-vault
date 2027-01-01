import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { withFilePicker } from './filePicker';
import { parseBackup } from '../crypto/backup';
import { generateId } from '../utils';

export interface SearchFolder {
  id: string;
  path: string;
  /** Only the explicitly selected Android export folder has write access. */
  primary?: boolean;
  // Browser file handles are scoped to this settings page.
  files?: File[];
}

export interface BackupMatch {
  id: string;
  name: string;
  folder: string;
  modified: number;
  size: number;
  version: 1 | 2;
  file?: File;
}

export interface ScanProgress {
  path: string;
  checked: number;
}

export interface ScanResults {
  files: BackupMatch[];
  scanned: number;
  unavailable: number;
  skipped: number;
  limited: boolean;
}

interface BackupSearchPlugin {
  chooseLocation(): Promise<SearchFolder>;
  locations(): Promise<{ folders: SearchFolder[] }>;
  pick(): Promise<SearchFolder>;
  saveLocations(options: { ids: string[] }): Promise<void>;
  search(options: { request: string; ids: string[] }): Promise<ScanResults>;
  addListener(event: 'progress', listener: (event: ScanProgress & { request: string }) => void): Promise<PluginListenerHandle>;
  stop(options: { request: string }): Promise<void>;
  open(options: { request: string; id: string }): Promise<{ contents: string }>;
}

const native = registerPlugin<BackupSearchPlugin>('BackupSearch');
export const androidSearch = Capacitor.getPlatform() === 'android';

export function chooseBackupLocation() {
  return withFilePicker(() => native.chooseLocation());
}

export async function savedFolders() {
  return androidSearch ? (await native.locations()).folders : [];
}

export function pickAndroidFolder() {
  return withFilePicker(() => native.pick());
}

// Browsers expose relative paths only. Two selections with the same name
// may be different directories, even if the filenames also match.
export function browserFolder(files: File[], existing: SearchFolder[]): SearchFolder {
  const name = files[0].webkitRelativePath.split('/')[0] || 'Selected folder';
  const labels = new Set(existing.map(folder => folder.path));
  let path = name;
  for (let i = 2; labels.has(path); i++) path = `${name} (${i})`;
  return { id: generateId(), path, files };
}

export async function saveFolders(folders: SearchFolder[]) {
  if (androidSearch) await native.saveLocations({ ids: folders.map(folder => folder.id) });
}

export async function openMatch(request: string, match: BackupMatch) {
  const contents = match.file
    ? await match.file.text()
    : (await native.open({ request, id: match.id })).contents;
  const backup = parseBackup(contents, match.name);
  if ((backup.salt ? 2 : 1) !== match.version) throw new Error('Backup changed. Search again.');
  return backup;
}

// Older Android WebViews support AbortSignal but lack throwIfAborted and reason.
function checkCancelled(signal: AbortSignal) {
  if (signal.aborted) throw signal.reason ?? new DOMException('Search stopped.', 'AbortError');
}

export async function searchFolders(
  folders: SearchFolder[], request: string, signal: AbortSignal, report: (status: ScanProgress) => void
): Promise<ScanResults> {
  checkCancelled(signal);
  if (!folders.length) throw new Error('Choose a folder to search.');
  if (!androidSearch) return searchBrowserFiles(folders, signal, report);
  const listener = await native.addListener('progress', event => {
    if (event.request === request && !signal.aborted) report(event);
  });
  try {
    checkCancelled(signal);
    // Keep the native match IDs alive only until the results are dismissed.
    signal.addEventListener('abort', () => void native.stop({ request }), { once: true });
    return await native.search({ request, ids: folders.map(folder => folder.id) });
  } finally {
    await listener.remove();
  }
}

// Match the Android limits. Manual import is still available for larger backups.
const MAX_FILES = 50_000;
const MAX_MATCHES = 500;
const MAX_BYTES = 16 * 1024 * 1024;

export async function searchBrowserFiles(folders: SearchFolder[], signal: AbortSignal, report: (status: ScanProgress) => void) {
  const results: ScanResults = { files: [], scanned: 0, unavailable: 0, skipped: 0, limited: false };
  let checked = 0;
  let lastUpdate = 0;
  for (const root of folders) {
    const visited = new Set<string>();
    for (const file of root.files ?? []) {
      checkCancelled(signal);
      if (checked >= MAX_FILES || results.files.length >= MAX_MATCHES) {
        results.limited = true;
        break;
      }
      const subfolder = file.webkitRelativePath.split('/').slice(1, -1).join('/');
      const folder = subfolder ? root.path + ' / ' + subfolder.replaceAll('/', ' / ') : root.path;
      visited.add(subfolder);
      checked++;
      if (performance.now() - lastUpdate > 100) {
        report({ checked, path: folder });
        lastUpdate = performance.now();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (!/\.json$/i.test(file.name)) continue;
      if (file.size > MAX_BYTES) {
        results.skipped++;
        continue;
      }
      let contents: string;
      try {
        contents = await file.text();
      } catch {
        results.skipped++;
        continue;
      }
      try {
        const backup = parseBackup(contents, file.name);
        results.files.push({
          id: String(checked), name: file.name, folder, modified: file.lastModified,
          size: file.size, version: backup.salt ? 2 : 1, file,
        });
      } catch {
        // Unrelated JSON files are expected in a shared folder.
        continue;
      }
    }
    results.scanned += visited.size;
    if (results.limited) break;
  }
  return results;
}
