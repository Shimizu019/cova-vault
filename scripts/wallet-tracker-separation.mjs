// Run: node scripts/wallet-tracker-separation.mjs
// Verifies the Wallet <-> Wallet Tracker separation acceptance table against the
// REAL wallet store (zustand + encrypted persistence); only the Capacitor bridge
// is mocked and all data lives in a temp directory — real app data is never touched.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(join(root, '.separation-test-'));
const bridge = `
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const file = process.env.PERSISTENCE_FILE;
const read = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
export const Capacitor = { isNativePlatform: () => true, isPluginAvailable: () => true, getPlatform: () => 'android' };
export const registerPlugin = () => ({
  async commit({ changes }) {
    const data = read();
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete data[key];
      else data[key] = value;
    }
    writeFileSync(file, JSON.stringify(data));
  }
});
export const Preferences = {
  async keys() { return { keys: Object.keys(read()) }; },
  async get({ key }) { return { value: read()[key] ?? null }; },
  async set({ key, value }) { const data = read(); data[key] = value; writeFileSync(file, JSON.stringify(data)); },
  async remove({ key }) { const data = read(); delete data[key]; writeFileSync(file, JSON.stringify(data)); }
};
`;
// The worker drives the real store through every mandatory acceptance scenario
// (task section 4) and freezes the final state for a second-process round-trip.
const worker = `
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('Unexpected localStorage fallback'); } });
const storage = await import('@lib/storage/storage');
await storage.initStorage();
const stores = await import('@store');
const crypto = await import('@lib/crypto/vaultStorage');
const persistence = await import('@lib/storage/vaultPersistence');
const { flushEncryptedPersistence } = await import('@lib/crypto/encryptedStorage');

const mode = process.argv[2];
const salt = await crypto.getOrCreateVaultSalt();
const { key } = await crypto.deriveKey('separation-test-password', salt);
crypto.setVaultKey(key);
const results = await persistence.hydrateAllStores();
assert.ok(results.every(r => r.status !== 'failed'), 'hydration must succeed');

const wallet = () => stores.useWalletStore.getState();
const trackerTotal = (w) => w.records
  .filter(r => r.type === 'expense' && r.source === 'tracker')
  .reduce((sum, r) => sum + r.amount, 0);
const trackerCount = (w) => w.records.filter(r => r.type === 'expense' && r.source === 'tracker').length;

if (mode === 'seed') {
  const today = new Date().toISOString().slice(0, 10);
  // Row 1: Create GCash with ₱200 → balance starts at ₱200; no expense created.
  const gcash = wallet().addWallet('GCash', 'digital', 200);
  assert.equal(wallet().getWalletBalance(gcash.id), 200, 'row1: GCash starts at 200');
  assert.equal(trackerCount(wallet()), 0, 'row1: no tracker expense created');
  assert.ok(wallet().records.some(r => r.id.startsWith('starting-balance:') && r.walletId === gcash.id), 'row1: starting balance recorded');

  // Row 2: Record a ₱55 game top-up in Wallet only → balance 145; no new tracker expense.
  const wexp = wallet().addWalletExpense({ walletId: gcash.id, amount: 55, description: 'Game top-up', date: today, time: '10:00:00' });
  assert.equal(wallet().getWalletBalance(gcash.id), 145, 'row2: balance becomes 145');
  assert.equal(trackerCount(wallet()), 0, 'row2: no tracker expense created');
  assert.equal(wexp.source, 'wallet', 'row2: wallet expense tagged source=wallet');
  assert.equal(wexp.description, 'Game top-up', 'row2: description preserved');
  assert.equal(wexp.date, today, 'row2: date preserved');
  assert.equal(wallet().getTotalBalance(), 145, 'row2: total balance reflects wallet-only data');
  // Row 3+4: Manually record a ₱500 expense in Wallet Tracker selecting GCash.
  // Balance stays 145; the entry may identify GCash.
  const texp = wallet().addTrackerExpense({ amount: 500, category: 'Other', description: 'In-game top-up', walletId: gcash.id, date: today, time: '11:00:00' });
  assert.equal(wallet().getWalletBalance(gcash.id), 145, 'row3: tracker expense does not deduct wallet');
  assert.equal(wallet().getTotalBalance(), 145, 'row3: total balance excludes tracker expenses');
  assert.equal(trackerTotal(wallet()), 500, 'row3: tracker totals count the 500');
  assert.equal(texp.source, 'tracker', 'row4: tracker entry tagged source=tracker');
  assert.equal(texp.walletId, gcash.id, 'row4: entry identifies GCash');
  assert.equal(wallet().getMonthlyExpense(), 55, 'row3: wallet-side monthly expense excludes tracker entries');
  assert.equal(wallet().getTodaysExpense(), 55, 'row3: wallet-side daily expense excludes tracker entries');
  assert.equal(wallet().getWeeklyExpense(), 55, 'row3: wallet-side weekly expense excludes tracker entries');
  assert.equal(wallet().getSpendingByCategory().reduce((s, c) => s + c.amount, 0), 55, 'row3: category spending is wallet-side only');
  assert.ok(wallet().getWalletTransactions(gcash.id).every(r => r.source !== 'tracker'), 'row3: wallet history excludes tracker entries');

  // Custom description with category Other is preserved on the tracker record.
  assert.equal(texp.category, 'Other', 'Other category preserved');
  assert.equal(texp.description, 'In-game top-up', 'custom description preserved');

  // A tracker entry with no wallet at all must also never touch balances.
  const unlinked = wallet().addTrackerExpense({ amount: 75, category: 'Food', description: 'Lunch', date: today, time: '12:00:00' });
  assert.equal(unlinked.walletId, '', 'unlinked tracker entry has empty walletId');
  assert.equal(wallet().getWalletBalance(gcash.id), 145, 'unlinked tracker entry does not deduct');
  assert.equal(trackerTotal(wallet()), 575, 'unlinked tracker entry counted in tracker totals');

  // Row 5: Delete a Wallet Tracker expense → wallet balance unchanged; only that record deleted.
  const before = wallet().records.length;
  wallet().deleteRecord(texp.id);
  assert.equal(wallet().getWalletBalance(gcash.id), 145, 'row5: balance unchanged after tracker delete');
  assert.equal(trackerTotal(wallet()), 75, 'row5: only the tracker record was deleted');
  assert.equal(wallet().records.length, before - 1, 'row5: exactly one record removed');

  // Row 6: Update a wallet-only amount → only that wallet changes; tracker history stays.
  const maya = wallet().addWallet('Maya', 'digital', 60);
  wallet().setStartingBalanceForWallet(gcash.id, 300);
  assert.equal(wallet().getWalletBalance(gcash.id), 245, 'row6: updated starting amount applied (300 - 55 wallet expense)');
  assert.equal(wallet().getWalletBalance(maya.id), 60, 'row6: other wallet untouched');
  assert.equal(trackerTotal(wallet()), 75, 'row6: tracker history unchanged');

  // Wallet deletion must not erase independent tracker history.
  wallet().deleteWallet(maya.id);
  assert.ok(wallet().records.some(r => r.id === unlinked.id), 'wallet delete keeps tracker records');
  assert.equal(trackerTotal(wallet()), 75, 'wallet delete leaves tracker totals intact');

  // Invalid inputs are rejected at the store level.
  assert.throws(() => wallet().addWalletExpense({ walletId: maya.id, amount: 10, date: today, time: '10:00:00' }), /Wallet not found/);
  assert.throws(() => wallet().addWalletExpense({ walletId: gcash.id, amount: -5, date: today, time: '10:00:00' }), /greater than zero/);
  assert.throws(() => wallet().addTrackerExpense({ amount: 0, category: 'Food', date: today, time: '10:00:00' }), /greater than zero/);

  // Legacy untagged records stay wallet-side so existing balances are preserved.
  const legacyBalance = wallet().getWalletBalance(gcash.id);
  wallet().addRecord({ walletId: gcash.id, date: today, time: '09:00:00', description: 'Legacy expense', category: 'Food', amount: 10, type: 'expense' });
  assert.equal(wallet().getWalletBalance(gcash.id), legacyBalance - 10, 'legacy untagged expense still affects balance');
  assert.equal(trackerCount(wallet()), 1, 'legacy untagged expense does not appear in tracker');

  // Card metadata, exact centavos and both sides of a transfer must persist.
  const { saveWalletChange } = await import('@lib/store/walletStore');
  const { describeTransaction, readPesos, recentFirst, transactionIcon } = await import('../src/components/features/wallet/walletView.ts');
  assert.equal(readPesos('1,500.00'), 1500);
  assert.equal(readPesos('.05'), 0.05);
  for (const amount of ['1.234', '1,23', '-10', '1e6', '1000000000000000']) {
    assert.throws(() => readPesos(amount));
  }
  const travel = await saveWalletChange(s => s.addWallet('Travel', 'bank', readPesos('₱1,000,000.97'), 'espresso'));
  const reserve = await saveWalletChange(s => s.addWallet('Reserve', 'cash', 0));
  await saveWalletChange(s => s.updateWallet(reserve.id, { name: 'Cash', cardColor: 'indigo' }));
  assert.throws(() => wallet().transferMoney(travel.id, travel.id, 1), /different wallets/);
  assert.throws(() => wallet().transferMoney(reserve.id, travel.id, 1), /Insufficient/);
  await saveWalletChange(s => s.transferMoney(travel.id, reserve.id, 27.91));
  assert.equal(wallet().getWalletBalance(travel.id), 999973.06);
  assert.equal(wallet().getWalletBalance(reserve.id), 27.91);
  assert.equal(wallet().getTotalBalance(), 1000235.97);
  assert.equal(wallet().getWalletTransactions(reserve.id).length, 1);
  const transfer = wallet().getWalletTransactions(reserve.id)[0];
  const byId = new Map(wallet().wallets.map(w => [w.id, w]));
  assert.equal(describeTransaction(transfer, byId, reserve.id).amount, '+₱27.91');
  assert.equal(describeTransaction(transfer, byId, travel.id).amount, '−₱27.91');
  assert.equal(describeTransaction(transfer, byId).amount, '₱27.91');

  // Only recent transactions use category icons. History always shows money direction.
  const { ArrowDown, ArrowRightLeft, ArrowUp, BriefcaseBusiness, Car, Coffee, ShoppingBasket } = await import('lucide-react');
  const recentIcon = (type, description, category = 'Other') => transactionIcon({ type, description, category }, true);
  assert.equal(recentIcon('expense', 'SM Supermarket'), ShoppingBasket);
  assert.equal(recentIcon('income', 'Salary'), BriefcaseBusiness);
  assert.equal(transactionIcon(transfer, true), ArrowRightLeft);
  assert.equal(recentIcon('expense', 'Coffee Project'), Coffee);
  assert.equal(recentIcon('expense', 'Grab ride'), Car);
  assert.equal(recentIcon('expense', 'Jeepney fare'), Car);
  assert.equal(recentIcon('expense', 'To work', 'Transportation'), Car);
  assert.equal(recentIcon('expense', 'Card payment'), 'orbit');
  assert.equal(recentIcon('expense', 'GrabFood'), 'orbit');
  assert.equal(recentIcon('income', 'Coffee refund'), 'orbit');
  assert.equal(recentIcon('income', 'Starting Balance', 'Salary'), 'orbit');
  assert.equal(transactionIcon({ type: 'income', description: 'Starting Balance' }, false), ArrowUp);
  assert.equal(transactionIcon({ type: 'expense', description: 'Grab ride' }, false), ArrowDown);

  const earlier = { ...transfer, time: '09:45:10', createdAt: '2026-01-01T09:45:10Z' };
  const later = { ...transfer, time: '09:45', createdAt: '2026-01-01T09:45:30Z' };
  assert.equal([earlier, later].sort(recentFirst)[0], later, 'consistent order with mixed time precision');
  const temporary = await saveWalletChange(s => s.addWallet('Temporary', 'cash', 20));
  await saveWalletChange(s => s.transferMoney(temporary.id, reserve.id, 7.51));
  await saveWalletChange(s => s.transferMoney(reserve.id, temporary.id, 2.12));
  await saveWalletChange(s => s.deleteWallet(temporary.id));
  assert.equal(wallet().getWalletBalance(reserve.id), 33.30, 'deletion keeps the surviving side of both transfers');
  assert.equal(wallet().getTotalBalance(), 1000241.36);
  assert.equal(trackerTotal(wallet()), 75);

  await flushEncryptedPersistence();
  await storage.flushStorage();
  const finalState = JSON.parse(JSON.stringify({
    wallets: wallet().wallets,
    records: wallet().records,
    balances: Object.fromEntries(wallet().wallets.map(w => [w.id, wallet().getWalletBalance(w.id)])),
    total: wallet().getTotalBalance(),
    trackerTotal: trackerTotal(wallet()),
  }));
  writeFileSync(process.env.EXPECTED_FILE, JSON.stringify(finalState));
  console.log('PASS: all separation acceptance scenarios hold in the live store');
} else {
  const expected = JSON.parse(readFileSync(process.env.EXPECTED_FILE, 'utf8'));
  const live = {
    wallets: wallet().wallets,
    records: wallet().records,
    balances: Object.fromEntries(wallet().wallets.map(w => [w.id, wallet().getWalletBalance(w.id)])),
    total: wallet().getTotalBalance(),
    trackerTotal: trackerTotal(wallet()),
  };
  assert.deepEqual(live, expected, 'source tags, records and balances must survive an encrypted round-trip');
  const gcash = live.wallets.find(w => w.name === 'GCash');
  assert.equal(live.balances[gcash.id], 235, 'round-trip: GCash balance restored (300 start - 55 wallet expense - 10 legacy)');
  assert.equal(live.trackerTotal, 75, 'round-trip: tracker total restored');
  assert.equal(live.wallets.find(w => w.name === 'Travel').cardColor, 'espresso');
  assert.equal(live.wallets.find(w => w.name === 'Cash').cardColor, 'indigo');
  assert.equal(live.total, 1000241.36, 'transfers involving a deleted wallet survive reload');
  const { saveWalletChange } = await import('@lib/store/walletStore');
  await saveWalletChange(s => s.deleteWallet(live.wallets.find(w => w.name === 'Travel').id));
  await saveWalletChange(s => s.deleteWallet(gcash.id));
  const restored = stores.normalizeWalletState(wallet());
  assert.equal(restored.startingBalance, 0, 'no legacy opening amount leaks to the next wallet');
  assert.equal(restored.records.some(r => r.id.startsWith('starting-balance:')), false);
  assert.equal(wallet().getTotalBalance(), 33.30);
  console.log('PASS: separation state survives encrypted persistence round-trip');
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
    if (url.startsWith('file:') && url.endsWith('.ts')) {
      return { format: 'module', source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };
    }
    return nextLoad(url, context);
  }
});
`);
  for (const phase of ['seed', 'read']) {
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(hooks).href, entry, phase], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PERSISTENCE_FILE: join(temp, 'storage.json'), EXPECTED_FILE: join(temp, 'expected.json') }
    });
    if (result.status !== 0) throw Error(result.stderr || result.error?.message || result.stdout);
    console.log(result.stdout.split('\n').filter(line => line.startsWith('PASS:')).join('\n'));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
