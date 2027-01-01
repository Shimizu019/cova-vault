// Run: node scripts/persistence-regression.mjs
// Real stores + encryption; only the Capacitor bridge is mocked. Not an Android test.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(join(root, '.persistence-test-'));
const bridge = `
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const file = process.env.PERSISTENCE_FILE;
const read = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
let folders = [];
export const Capacitor = { isNativePlatform: () => true, isPluginAvailable: () => true, getPlatform: () => 'android' };
export const registerPlugin = (name) => ({
  async chooseLocation() {
    const folder = { id: 'content://primary', path: 'Documents / Cova Backups', primary: true };
    folders = [folder];
    return folder;
  },
  async locations() { return { folders }; },
  async saveLocations({ ids }) { folders = folders.filter(item => ids.includes(item.id)); },
  async addListener() {
    globalThis.searchListeners++;
    return { async remove() { globalThis.searchListeners--; } };
  },
  async search(options) {
    globalThis.searchCalls.push(options);
    return { files: [], scanned: options.ids.length, unavailable: 0, skipped: 0, limited: false };
  },
  async commit({ changes }) {
    if (globalThis.failCommit) throw new Error('Simulated device write failure');
    const data = read();
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete data[key];
      else data[key] = value;
    }
    const serialized = JSON.stringify(data);
    if (serialized.length > (globalThis.storageLimit ?? Infinity)) throw new Error('Simulated full storage');
    writeFileSync(file, serialized);
    // The native disk write can finish before its result reaches the WebView.
    if (Object.keys(changes).length > 1) await globalThis.duringBatch?.();
  },
  async save({ contents }) { return { uri: contents }; },
  async clear() {
    if (name === 'VaultPin') globalThis.pinClears++;
  },
  async clearSnapshot() { return undefined; },
});
export const Preferences = {
  async keys() { return { keys: Object.keys(read()) }; },
  async get({ key }) { return { value: read()[key] ?? null }; },
  async set({ key, value }) { const data = read(); data[key] = value; writeFileSync(file, JSON.stringify(data)); },
  async remove({ key }) { const data = read(); delete data[key]; writeFileSync(file, JSON.stringify(data)); }
};
`;
const worker = `
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
// Any accidental web fallback must fail, not silently pass against another mock.
Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('Unexpected localStorage fallback'); } });
const storage = await import('@lib/storage/storage');
await storage.initStorage();
const stores = await import('@store');
const crypto = await import('@lib/crypto/vaultStorage');
const persistence = await import('@lib/storage/vaultPersistence');
const { flushEncryptedPersistence } = await import('@lib/crypto/encryptedStorage');
const selected = [stores.useCredentialStore, stores.useNoteStore, stores.useWalletStore, stores.useSavingsStore, stores.useTaskStore];
const snapshot = () => JSON.parse(JSON.stringify(selected.map(s => s.getState())));
const mode = process.argv[2];
assert.equal(stores.useCredentialStore.getState().credentials.length, 0, 'fresh process must start with empty memory');
if (mode === 'recover') {
  const { LEGACY_FIRST_RUN_KEY, MASTER_VERIFIER_KEY, VAULT_JOURNAL_KEY, verify } = await import('@lib/auth/authStorage');
  const { parseBackup } = await import('@lib/crypto/backup');
  const { canRestoreFresh, restoreFreshBackup } = await import('@lib/crypto/restoreBackup');
  const portable = parseBackup(readFileSync(process.env.BACKUP_FILE, 'utf8'), 'fixture.json');
  const adapter = storage.getStorage();
  const password = 'synthetic-regression-password';
  await adapter.setItem('cova:onboarding-complete', '1');
  assert.equal(canRestoreFresh(), true);
  for (const marker of [
    MASTER_VERIFIER_KEY, LEGACY_FIRST_RUN_KEY, VAULT_JOURNAL_KEY,
    crypto.VAULT_SALT_KEY, crypto.VAULT_REVISION_KEY, ...crypto.PERSISTED_STORE_KEYS,
  ]) {
    await adapter.setItem(marker, 'existing');
    assert.equal(canRestoreFresh(), false);
    await assert.rejects(restoreFreshBackup(portable, password));
    assert.equal(adapter.getItem(marker), 'existing');
    await adapter.removeItem(marker);
  }
  const empty = readFileSync(process.env.PERSISTENCE_FILE, 'utf8');
  await assert.rejects(restoreFreshBackup({ ...portable, salt: undefined }, password));
  await assert.rejects(restoreFreshBackup(portable, 'incorrect-password'));
  globalThis.failCommit = true;
  await assert.rejects(restoreFreshBackup(portable, password), /Simulated device write failure/);
  globalThis.failCommit = false;
  assert.equal(readFileSync(process.env.PERSISTENCE_FILE, 'utf8'), empty);
  assert.equal(crypto.getVaultKey(), null);
  assert.equal(canRestoreFresh(), true);
  const concurrent = await Promise.allSettled([
    restoreFreshBackup(portable, password), restoreFreshBackup(portable, password),
  ]);
  assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(canRestoreFresh(), false);
  assert.equal(crypto.getVaultKey(), null);
  assert.equal(await verify(password), true);
  assert.notEqual(adapter.getItem(crypto.VAULT_SALT_KEY), portable.salt);
  assert.doesNotMatch(readFileSync(process.env.PERSISTENCE_FILE, 'utf8'), /test-credential|synthetic-regression-password/);
  console.log('PASS: fresh recovery requires an empty installation and the original password, then commits once and stays locked');
}
const reading = ['read', 'recover', 'reopen'].includes(mode);
const before = reading ? readFileSync(process.env.PERSISTENCE_FILE, 'utf8') : null;
const salt = await crypto.getOrCreateVaultSalt();
const { key } = await crypto.deriveKey('synthetic-regression-password', salt);
crypto.setVaultKey(key);
const results = await persistence.hydrateAllStores();
assert.ok(results.every(r => r.status !== 'failed'), 'hydration must succeed');
if (mode === 'widgets') {
  process.env.TZ = 'Asia/Manila';
  const { getWidgetSnapshot, defaultWidgetView } = await import('@lib/export/widgetSnapshot');
  const { updateSettings } = stores.useSettingsStore.getState();
  const wallet = stores.useWalletStore.getState();
  const tasks = stores.useTaskStore.getState();
  const now = new Date(2026, 11, 30, 12);
  const date = '2026-12-30';
  assert.equal(defaultWidgetView({ widgetEnabled: true }), 'overview');
  assert.equal(defaultWidgetView({ widgetEnabled: false }), 'wallet');
  assert.equal(getWidgetSnapshot([], now), null);
  assert.deepEqual(getWidgetSnapshot([5], now).wallet.cards, []);
  const bank = wallet.addWallet('Everyday', 'bank', 15630.71, 'graphite');
  const digital = wallet.addWallet('Travel', 'digital', 1600, 'indigo');
  wallet.transferMoney(bank.id, digital.id, 100, 'private transfer');
  wallet.addTrackerExpense({ walletId: bank.id, date, time: '10:00', category: 'Other', amount: 52.45, description: 'private expense' });
  tasks.addTask({ title: 'Appointment', description: 'private details', status: 'todo', priority: 'medium',
    dueDate: '2026-12-31', startTime: '10:00', endTime: '11:00' });
  tasks.addTask({ title: 'Complete', status: 'done', priority: 'medium', dueDate: '2026-12-31' });
  await tasks.saveReminder({ title: 'Anniversary', date: '2026-12-30' });
  updateSettings({ widgetEnabled: true, widgetView: 'wallet', widgetViews: { 6: 'tracker', 7: 'tasks', 8: 'schedule', 9: 'calendar' } });
  const cards = getWidgetSnapshot([5, 6], now);
  assert.equal(getWidgetSnapshot([], now), null, 'No widget data after the final instance is removed');
  assert.deepEqual(cards.wallet.cards.map(c => [c.name, c.amount, c.color]), [
    ['Everyday', '₱15,530.71', 'graphite'], ['Travel', '₱1,700.00', 'indigo'],
  ]);
  assert.equal(cards.tracker.day, '₱52.45');
  assert.equal(cards.tracker.month, '₱52.45');
  assert.doesNotMatch(JSON.stringify(cards), /private|Appointment|Anniversary|savingsLabel/);
  const agenda = getWidgetSnapshot([7, 8], now);
  assert.deepEqual(agenda.tasks.rows, [{ title: 'Appointment', date: '2026-12-31' }]);
  assert.deepEqual(agenda.schedule.rows.map(r => r.title), ['Anniversary', 'Appointment']);
  const month = getWidgetSnapshot([9], now);
  assert.deepEqual(month.calendar.dates.sort(), ['2026-12-30', '2026-12-31']);
  assert.doesNotMatch(JSON.stringify(month), /private|Everyday|Travel|Appointment|Anniversary|₱/);
  wallet.addTrackerExpense({ walletId: bank.id, date: '2027-01-01', time: '01:00',
    category: 'Food', amount: 15.25, description: 'January expense' });
  // 2 AM in Manila on January 1 is still December 31 in UTC.
  const january = getWidgetSnapshot([6, 9], new Date('2026-12-31T18:00:00Z'));
  assert.equal(january.today, '2027-01-01');
  assert.deepEqual(january.tracker, { date: january.today, day: '₱15.25', month: '₱15.25' });
  assert.deepEqual(january.calendar.dates, []);
  console.log('PASS: calendar and tracker use the same local day and month');
  await flushEncryptedPersistence();
  await storage.flushStorage();
  console.log('PASS: widget projections, transfers, per-instance selection and data minimization');
} else if (mode === 'seed') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined });
  const credentials = stores.useCredentialStore.getState();
  const draft = { name: 'test-credential', username: 'synthetic', website: '', password: 'synthetic', tags: [], favorite: true };
  globalThis.failCommit = true;
  await assert.rejects(credentials.addCredential(draft));
  assert.equal(stores.useCredentialStore.getState().credentials.length, 0);
  assert.equal(stores.useActivityStore.getState().activities.length, 0);
  globalThis.failCommit = false;
  const saved = await credentials.addCredential(draft);
  assert.ok(stores.useActivityStore.getState().activities[0]?.id, 'activity saved without randomUUID');
  await flushEncryptedPersistence();
  globalThis.failCommit = true;
  await assert.rejects(credentials.updateCredential(saved.id, { name: 'failed edit' }));
  assert.equal(credentials.getCredentialById(saved.id).name, draft.name);
  globalThis.failCommit = false;
  console.log('PASS: failed create and edit roll back, retry saves once');
  stores.useNoteStore.getState().addNote({ title: 'test-note', content: 'synthetic body', favorite: true });
  stores.useWalletStore.getState().setStartingBalance(1234);
  stores.useSavingsStore.getState().addGoal({ id: 'test-goal', name: 'test-savings', target: 5000, current: 100, createdAt: new Date().toISOString() });
  stores.useTaskStore.getState().addTask({ title: 'test-task', priority: 'high', status: 'todo', dueDate: '2026-09-17' });
  const live = snapshot();
  assert.equal(live[0].credentials.length, 1);
  assert.equal(live[1].notes.length, 1);
  assert.equal(live[2].startingBalance, 1234);
  assert.equal(live[3].goals.length, 1);
  assert.equal(live[4].tasks.length, 1);
  await flushEncryptedPersistence();
  await storage.flushStorage();
  writeFileSync(process.env.EXPECTED_FILE, JSON.stringify(live));
  const disk = JSON.parse(readFileSync(process.env.PERSISTENCE_FILE, 'utf8'));
  for (const name of ['credential', 'note', 'wallet', 'savings', 'task']) {
    const blob = JSON.parse(disk['cova-' + name + '-store']);
    assert.ok(blob.iv && blob.data, 'saved blob must be encrypted');
  }
  console.log('PASS: all five stores saved encrypted data');
} else {
  assert.deepEqual(snapshot(), JSON.parse(readFileSync(process.env.EXPECTED_FILE, 'utf8')), 'exact records must survive a fresh process');
  await flushEncryptedPersistence();
  await storage.flushStorage();
  assert.equal(readFileSync(process.env.PERSISTENCE_FILE, 'utf8'), before, 'hydration must not rewrite saved blobs');
  console.log('PASS: ' + mode + ' restored all five stores exactly without rewriting blobs');
}
// Verify the real export/import path with a new salt and password. Mock only
// the native file picker, PIN removal and widget cleanup at the bridge.
if (mode === 'read') {
  const { MASTER_VERIFIER_KEY, verify, createVerifier } = await import('@lib/auth/authStorage');
  const { changeMasterPassword } = await import('@lib/auth/passwordChange');
  const { exportEncryptedBackup, readBackup, decryptBackup } = await import('@lib/crypto/backup');
  const { getBackupData } = await import('@lib/crypto/backupData');
  const { restoreBackup } = await import('@lib/crypto/restoreBackup');
  const { JOURNAL, recoverVaultTransaction } = await import('@lib/storage/vaultTransaction');
  const adapter = storage.getStorage();
  const password = 'synthetic-regression-password';
  const replacement = 'new-regression-password';
  await adapter.setItem(MASTER_VERIFIER_KEY, await createVerifier(password));
  crypto.completeUnlock('password');
  globalThis.window = globalThis.document = new EventTarget();
  stores.useSettingsStore.getState().updateSettings({
    lastBackupFilename: 'private-history.json', lastBackupLocation: 'private-history-path',
    backupHistory: [{ filename: 'private-history.json', location: 'private-history-path' }],
  });
  assert.doesNotMatch(JSON.stringify(getBackupData().settings), /private-history/);
  const result = await exportEncryptedBackup(getBackupData());
  writeFileSync(process.env.BACKUP_FILE, result.location);
  const file = new File([result.location], 'fixture.json');
  assert.ok(!result.location.includes('test-credential'));
  const local = await readBackup(file);
  assert.equal(local.needsPassword, false);
  assert.equal((await decryptBackup(local, '')).credentials[0].name, 'test-credential');
  // The search and manual restore paths share the encrypted backup reader.
  // A file name alone must never qualify an unrelated JSON file for restore.
  const envelope = JSON.parse(result.location);
  const candidate = value => new File([JSON.stringify(value)], 'renamed.JSON');
  const legacy = await readBackup(candidate({ version: 1, encrypted: true, data: envelope.data }));
  assert.equal(legacy.salt, undefined);
  assert.equal((await decryptBackup(legacy, '')).credentials[0].name, 'test-credential');
  await assert.rejects(readBackup(candidate({ ...envelope, data: '{}' })));
  await assert.rejects(readBackup(candidate({ ...envelope, data: JSON.stringify({ iv: '', data: '' }) })));
  await assert.rejects(readBackup(candidate({ ...envelope, salt: 'invalid' })));
  await assert.rejects(readBackup(candidate({ ...envelope, encrypted: false })));
  await assert.rejects(readBackup(candidate({ ...envelope, version: 3 })));
  console.log('PASS: encrypted backup detection and malformed file rejection');
  const { browserFolder, searchBrowserFiles, searchFolders, chooseBackupLocation, savedFolders,
    saveFolders, openMatch } = await import('@lib/storage/backupSearch');
  const selections = [];
  for (let i = 0; i < 2; i++) {
    const copy = new File([file], 'same.json');
    Object.defineProperty(copy, 'webkitRelativePath', { value: 'Backups/December/same.json' });
    selections.push(browserFolder([copy], selections));
  }
  assert.notEqual(selections[0].id, selections[1].id);
  // Android 12 can ship with WebView 91, before throwIfAborted and reason.
  function legacyController() {
    const controller = new AbortController();
    Object.defineProperties(controller.signal, { throwIfAborted: { value: undefined }, reason: { value: undefined } });
    return controller;
  }
  globalThis.searchCalls = [];
  globalThis.searchListeners = 0;
  const cancelled = legacyController();
  cancelled.abort();
  await assert.rejects(searchFolders(selections, 'cancelled', cancelled.signal, () => {}), { name: 'AbortError' });
  await assert.rejects(searchBrowserFiles(selections, cancelled.signal, () => {}), { name: 'AbortError' });
  const scan = legacyController();
  const native = await searchFolders(selections, 'scan', scan.signal, () => {});
  assert.equal(native.scanned, 2);
  assert.deepEqual(globalThis.searchCalls, [{ request: 'scan', ids: selections.map(folder => folder.id) }]);
  assert.equal(globalThis.searchListeners, 0);
  console.log('PASS: folder search and cancellation on older WebViews');
  globalThis.searchCalls = [];
  await assert.rejects(searchFolders(await savedFolders(), 'empty', scan.signal, () => {}), /Choose a folder/);
  const selectedFolder = await chooseBackupLocation();
  assert.equal(selectedFolder.primary, true);
  assert.deepEqual(await savedFolders(), [selectedFolder]);
  assert.deepEqual(globalThis.searchCalls, [], 'choosing a backup location does not start a scan');
  await searchFolders(await savedFolders(), 'one-tap', scan.signal, () => {});
  await saveFolders([]);
  assert.deepEqual(await savedFolders(), []);
  assert.deepEqual(globalThis.searchCalls, [{ request: 'one-tap', ids: [selectedFolder.id] }]);
  assert.equal(globalThis.searchListeners, 0);
  console.log('PASS: one-tap search is restricted to the saved backup folder');
  const matches = await searchBrowserFiles(selections, scan.signal, () => {});
  assert.equal(matches.scanned, 2);
  assert.deepEqual(matches.files.map(match => match.folder), ['Backups / December', 'Backups (2) / December']);
  for (const [index, match] of matches.files.entries()) {
    assert.equal(match.file, selections[index].files[0]);
    assert.equal((await openMatch('test-search', match)).data, local.data);
  }
  console.log('PASS: same-name browser folders keep independent files, labels and search counts');
  const originalBlob = adapter.getItem('cova-credential-store');
  globalThis.pinClears = 0;
  await assert.rejects(changeMasterPassword(replacement, ''));
  await assert.rejects(changeMasterPassword(replacement, 'wrong'));
  assert.equal(adapter.getItem('cova-credential-store'), originalBlob);
  globalThis.failCommit = true;
  await assert.rejects(changeMasterPassword(replacement, password));
  globalThis.failCommit = false;
  assert.equal(await verify(password), true);
  assert.equal(adapter.getItem('cova-credential-store'), originalBlob);
  assert.equal(adapter.getItem(JOURNAL), null);
  assert.equal(globalThis.pinClears, 0, 'failed password changes keep the current PIN');
  let checkedOverlap = false;
  globalThis.duringBatch = async () => {
    assert.equal(globalThis.pinClears, 0, 'wait for the device to accept the password change');
    await assert.rejects(crypto.vaultStorage.setItem('cova-credential-store', 'stale'));
    checkedOverlap = true;
  };
  await changeMasterPassword(replacement, password);
  assert.equal(globalThis.pinClears, 1);
  assert.ok(checkedOverlap, 'checked a save while the password change was committing');
  console.log('PASS: password change requires current password and a successful commit');
  assert.equal(await verify(password), false);
  assert.equal(await verify(replacement), true);
  const newSalt = await crypto.getOrCreateVaultSalt();
  assert.notDeepEqual(newSalt, salt);
  const newKey = (await crypto.deriveKey(replacement, newSalt)).key;
  crypto.setVaultKey(newKey);
  const portable = await readBackup(file);
  assert.equal(portable.needsPassword, true);
  await assert.rejects(decryptBackup(portable, 'wrong'));
  const data = await decryptBackup(portable, password);
  const backupKey = 'cova-credential-store';
  const good = adapter.getItem(backupKey);
  await assert.rejects(restoreBackup({ ...data, notes: null }, false));
  assert.equal(adapter.getItem(backupKey), good);
  // Simulate an interrupted legacy restore at quota. Shrink notes before
  // growing credentials, or even a restart cannot finish the rollback.
  const noteKey = 'cova-note-store';
  const notes = adapter.getItem(noteKey);
  await adapter.setItem(JOURNAL, JSON.stringify({
    verifier: null, salt: adapter.getItem(crypto.VAULT_SALT_KEY), records: { [backupKey]: good, [noteKey]: notes },
  }));
  await adapter.setItem(backupKey, 'incomplete');
  await adapter.setItem(noteKey, notes + good);
  globalThis.storageLimit = readFileSync(process.env.PERSISTENCE_FILE, 'utf8').length;
  await recoverVaultTransaction();
  delete globalThis.storageLimit;
  assert.equal(adapter.getItem(backupKey), good);
  assert.equal(adapter.getItem(noteKey), notes);
  const revision = adapter.getItem(crypto.VAULT_REVISION_KEY);
  // Run both failed and successful restores without crypto.randomUUID.
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined });
  globalThis.failCommit = true;
  await assert.rejects(restoreBackup(data, false));
  globalThis.failCommit = false;
  assert.equal(adapter.getItem(backupKey), good);
  assert.equal(adapter.getItem(crypto.VAULT_REVISION_KEY), revision);
  checkedOverlap = false;
  globalThis.pinClears = 0;
  // A second module instance has its own unlock state but shares the storage
  // adapter, like two tabs. Pause its first save until the restore finishes.
  const otherTab = await import(import.meta.resolve('@lib/crypto/vaultStorage') + '?other-tab');
  otherTab.setVaultKey(newKey);
  const delayed = Promise.withResolvers();
  const subtle = globalThis.crypto.subtle;
  const encrypt = subtle.encrypt;
  subtle.encrypt = async (...args) => {
    const result = await encrypt.apply(subtle, args);
    await delayed.promise;
    return result;
  };
  const pendingSave = otherTab.vaultStorage.setItem(backupKey, 'stale');
  subtle.encrypt = encrypt;
  await restoreBackup(data, false);
  const restored = adapter.getItem(backupKey);
  // Newly started operations must fail even before the other tab locks.
  await assert.rejects(otherTab.vaultStorage.setItem(backupKey, 'stale'));
  await assert.rejects(otherTab.vaultStorage.removeItem(backupKey));
  otherTab.setVaultKey(null);
  delayed.resolve();
  await assert.rejects(pendingSave, /Vault changed/);
  assert.equal(adapter.getItem(backupKey), restored);
  assert.ok(checkedOverlap, 'checked a save while restore was committing');
  delete globalThis.duringBatch;
  assert.equal(globalThis.pinClears, 0, 'restores preserve the PIN');
  const restoredRevision = adapter.getItem(crypto.VAULT_REVISION_KEY);
  assert.ok(restoredRevision && restoredRevision !== revision);
  console.log('PASS: saves cannot overwrite a password change or restore in progress');
  assert.equal(crypto.getVaultKey(), null);
  assert.equal(adapter.getItem(JOURNAL), null);
  crypto.setVaultKey(newKey);
  assert.equal((await crypto.readStoreEnvelope(backupKey)).state.credentials[0].name, 'test-credential');
  assert.equal(await verify(replacement), true);
  console.log('PASS: password rotation, portable backup, invalid import and interrupted restore');
  // A crash after the final write but before journal cleanup must keep the restore.
  await adapter.setItem(JOURNAL, JSON.stringify({
    verifier: null, revision: restoredRevision, salt: adapter.getItem(crypto.VAULT_SALT_KEY),
    records: { [backupKey]: good },
  }));
  await recoverVaultTransaction();
  assert.equal(adapter.getItem(JOURNAL), null);
  assert.equal(adapter.getItem(backupKey), restored);
  await crypto.vaultStorage.setItem(backupKey, await crypto.decryptPayload(restored));
  assert.equal((await crypto.readStoreEnvelope(backupKey)).state.credentials[0].name, 'test-credential');
  console.log('PASS: restore survives interrupted cleanup and blocks old sessions until unlock');
  await crypto.purgeVaultData();
  assert.equal(adapter.getItem(crypto.VAULT_REVISION_KEY), null);
  await assert.rejects(crypto.vaultStorage.setItem(backupKey, 'stale'));
  assert.equal(adapter.getItem(backupKey), null);
  console.log('PASS: stale sessions cannot recreate deleted records');
}
`;
try {
  const entry = join(temp, 'entry.mjs');
  writeFileSync(entry, worker);
  const hooks = join(temp, 'hooks.mjs');
  const bridgeFile = join(temp, 'bridge.mjs');
  writeFileSync(bridgeFile, bridge);
  writeFileSync(hooks, `
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = ${JSON.stringify(root)};
const bridge = ${JSON.stringify(bridgeFile)};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (['@capacitor/core', '@capacitor/preferences'].includes(specifier)) {
      return { url: pathToFileURL(bridge).href, shortCircuit: true };
    }
    let path;
    if (specifier === '@store') path = join(root, 'src/lib/store/index.ts');
    else if (specifier.startsWith('@lib/')) path = join(root, 'src/lib', specifier.slice(5));
    else if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      path = fileURLToPath(new URL(specifier, context.parentURL));
    }
    if (path) {
      for (const candidate of [path, path + '.ts', join(path, 'index.ts')]) {
        if (existsSync(candidate) && statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && fileURLToPath(url).endsWith('.ts')) {
      return { format: 'module', source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };
    }
    return nextLoad(url, context);
  }
});
`);
  for (const phase of ['seed', 'read', 'recover', 'reopen', 'widgets']) {
    const file = phase === 'recover' || phase === 'reopen' ? 'restored.json'
      : phase === 'widgets' ? 'widgets.json' : 'storage.json';
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(hooks).href, entry, phase], {
      cwd: root, encoding: 'utf8', env: {
        ...process.env, PERSISTENCE_FILE: join(temp, file),
        EXPECTED_FILE: join(temp, 'expected.json'), BACKUP_FILE: join(temp, 'portable.json'),
      }
    });
    if (result.status !== 0) throw Error(result.stderr || result.error?.message || result.stdout);
    console.log(result.stdout.split('\n').filter(line => line.startsWith('PASS:')).join('\n'));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
