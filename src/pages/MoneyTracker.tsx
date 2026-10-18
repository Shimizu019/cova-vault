import { useMemo, useState } from 'react';
import { Wallet as WalletIcon, TrendingDown, Search, Landmark, Smartphone, Trash2 } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { Input } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { ConfirmDialog } from '@components/ui/ConfirmDialog';
import { EmptyState } from '@components/ui/Card';
import { useWalletStore, useUIStore } from '@store';
import { formatPHP, formatDate } from '@lib/utils';

const EXPENSE_CATS = ['Food', 'Transportation', 'School', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Other'];

export function MoneyTracker() {
  const {
    wallets, records,
    addTrackerExpense, deleteRecord,
  } = useWalletStore();
  const { addToast } = useUIStore();

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [dAmt, setDAmt] = useState('');
  const [dWalletId, setDWalletId] = useState(wallets[0]?.id ?? '');
  const [dCat, setDCat] = useState(EXPENSE_CATS[0]);
  const [dNote, setDNote] = useState('');
  const [dDate, setDDate] = useState(new Date().toISOString().split('T')[0]);
  const [dTime, setDTime] = useState(new Date().toTimeString().slice(0, 5));

  const [srch, setSrch] = useState('');
  const [fCat, setFCat] = useState('all');
  const [fWallet, setFWallet] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const month = now.toISOString().slice(0, 7);

  // Wallet Tracker shows only tracker-tagged expenses. Wallet-only spending
  // (source: 'wallet') never appears here, and tracker expenses never touch
  // wallet balances — the features are fully independent.
  const expenseRecords = records.filter((r) => r.type === 'expense' && r.source === 'tracker');

  const todayExp = expenseRecords
    .filter((r) => r.date === today)
    .reduce((sum, r) => sum + r.amount, 0);

  const monthExp = expenseRecords
    .filter((r) => r.date.startsWith(month))
    .reduce((sum, r) => sum + r.amount, 0);

  const byCat = useMemo(() => {
    const map = new Map<string, number>();
    expenseRecords.forEach((r) => {
      map.set(r.category, (map.get(r.category) ?? 0) + r.amount);
    });
    const entries = Array.from(map.entries());
    entries.sort((a, b) => b[1] - a[1]);
    return entries.map(([category, amount]) => ({ category, amount }));
  }, [expenseRecords]);

  const byWallet = useMemo(() => {
    const map = new Map<string, { name: string; amount: number }>();
    expenseRecords.forEach((r) => {
      // Tracker entries without an associated wallet are excluded from the breakdown.
      if (!r.walletId) return;
      const wallet = wallets.find((w) => w.id === r.walletId);
      const entry = map.get(r.walletId) ?? { name: wallet?.name ?? 'Unknown', amount: 0 };
      entry.amount += r.amount;
      map.set(r.walletId, entry);
    });
    const entries = Array.from(map.entries());
    entries.sort((a, b) => b[1].amount - a[1].amount);
    return entries.map(([id, val]) => ({ id, ...val }));
  }, [expenseRecords, wallets]);

  const filtered = useMemo(() => {
    return expenseRecords.filter((r) => {
      if (srch && !r.description.toLowerCase().includes(srch.toLowerCase())) return false;
      if (fCat !== 'all' && r.category !== fCat) return false;
      if (fWallet !== 'all' && r.walletId !== fWallet) return false;
      return true;
    });
  }, [expenseRecords, srch, fCat, fWallet]);

  const doSave = () => {
    const amt = parseFloat(dAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      addToast('Enter a valid amount', 'error');
      return;
    }

    // Tracker expenses are recorded independently: selecting a wallet here is
    // a label only and never deducts from that wallet's balance.
    addTrackerExpense({
      amount: amt,
      category: dCat,
      description: dNote,
      walletId: dWalletId || undefined,
      date: dDate,
      time: dTime,
      note: dNote,
    });
    setIsModalOpen(false);
    resetF();
    addToast('Expense recorded', 'success');
  };

  const doDelete = (id: string) => {
    setConfirmDeleteId(id);
  };

  const confirmDeleteExpense = () => {
    if (!confirmDeleteId) return;
    deleteRecord(confirmDeleteId);
    addToast('Expense deleted', 'success');
  };

  const resetF = () => {
    setDAmt('');
    setDWalletId(wallets[0]?.id ?? '');
    setDCat(EXPENSE_CATS[0]);
    setDNote('');
    setDDate(new Date().toISOString().split('T')[0]);
    setDTime(new Date().toTimeString().slice(0, 5));
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cova-text"><span className="text-gradient">Wallet Tracker</span></h1>
          <p className="text-sm text-cova-textMuted mt-1">Track your spending across wallets. Wallet balances are not affected.</p>
        </div>
        <Button variant="primary" onClick={() => { resetF(); setIsModalOpen(true); }} className="hidden sm:inline-flex justify-center">
          <TrendingDown className="w-4 h-4" /> Record Expense
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="card p-3 sm:p-4 border border-cova-border flex flex-col">
          <p className="text-[11px] sm:text-xs text-cova-textMuted uppercase tracking-wider font-semibold mb-1">Total Spent Today</p>
          <p className="text-xl sm:text-2xl font-bold text-cova-danger truncate tabular-nums mt-auto">-{formatPHP(todayExp)}</p>
        </div>
        <div className="card p-3 sm:p-4 border border-cova-border flex flex-col">
          <p className="text-[11px] sm:text-xs text-cova-textMuted uppercase tracking-wider font-semibold mb-1">Total Spent This Month</p>
          <p className="text-xl sm:text-2xl font-bold text-cova-danger truncate tabular-nums mt-auto">-{formatPHP(monthExp)}</p>
        </div>
        <div className="card p-3 sm:p-4 border border-cova-border col-span-2 sm:col-span-1 flex flex-col">
          <p className="text-[11px] sm:text-xs text-cova-textMuted uppercase tracking-wider font-semibold mb-1">Wallets Tracked</p>
          <p className="text-xl sm:text-2xl font-bold text-cova-text truncate tabular-nums mt-auto">{wallets.length}</p>
        </div>
      </div>

      {/* Full-width primary action on phones, placed right after the summary
          cards so recording an expense is one thumb-reach away. Desktop keeps
          the header button above. */}
      <Button variant="primary" onClick={() => { resetF(); setIsModalOpen(true); }} className="sm:hidden w-full justify-center min-h-12">
        <TrendingDown className="w-4 h-4" /> Record Expense
      </Button>

      <div className="card p-3 sm:p-4 border border-cova-border">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-cova-text">Spending by Category</h3>
          <select value={fCat} onChange={(e) => setFCat(e.target.value)} className="input py-1 text-sm w-44 max-w-full">
            <option value="all">All Categories</option>
            {EXPENSE_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {byCat.length === 0 ? (
          <p className="text-xs text-cova-textMuted text-center py-4">No category spending yet.</p>
        ) : (
          <div className="divide-y divide-cova-border">
            {byCat.map(({ category, amount }) => {
              const pct = monthExp > 0 ? Math.round((amount / monthExp) * 100) : 0;
              return (
                <div key={category} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm text-cova-text truncate min-w-0">{category}</span>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-sm font-medium text-cova-danger whitespace-nowrap tabular-nums">-{formatPHP(amount)}</span>
                    <span className="text-xs text-cova-textMuted tabular-nums w-8 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card p-3 sm:p-4 border border-cova-border">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-cova-text">Spending by Wallet</h3>
          <select value={fWallet} onChange={(e) => setFWallet(e.target.value)} className="input py-1 text-sm w-44 max-w-full">
            <option value="all">All Wallets</option>
            {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        {byWallet.length === 0 ? (
          <p className="text-xs text-cova-textMuted text-center py-4">No wallet spending yet.</p>
        ) : (
          <div className="divide-y divide-cova-border">
            {byWallet.map(({ id, name, amount }) => {
              const WalletTypeIcon = wallets.find((w) => w.id === id)?.type === 'bank' ? Landmark : wallets.find((w) => w.id === id)?.type === 'digital' ? Smartphone : WalletIcon;
              const pct = monthExp > 0 ? Math.round((amount / monthExp) * 100) : 0;
              return (
                <div key={id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <WalletTypeIcon className="w-4 h-4 flex-shrink-0 text-cova-textSecondary" />
                    <span className="text-sm text-cova-text truncate">{name}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-sm font-medium text-cova-danger whitespace-nowrap tabular-nums">-{formatPHP(amount)}</span>
                    <span className="text-xs text-cova-textMuted tabular-nums w-8 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card p-3 sm:p-4 border border-cova-border">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
          <h3 className="text-sm font-semibold text-cova-text">Recent Expenses</h3>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-cova-textMuted" />
            <input
              type="text"
              placeholder="Search expenses..."
              value={srch}
              onChange={(e) => setSrch(e.target.value)}
              className="input pl-8 pr-3 py-2 sm:py-1.5 text-sm w-full"
              aria-label="Search expenses"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<TrendingDown className="w-8 h-8 text-cova-textMuted" />}
            title="No expenses yet"
            description="Record your first expense to start tracking your spending."
            action={
              <Button variant="primary" onClick={() => { resetF(); setIsModalOpen(true); }}>
                Record Expense
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-cova-border">
            {filtered.map((record) => {
              const wallet = record.walletId ? wallets.find((w) => w.id === record.walletId) : undefined;
              const WalletTypeIcon = wallet?.type === 'bank' ? Landmark : wallet?.type === 'digital' ? Smartphone : WalletIcon;
              return (
                <div key={record.id} className="flex items-center justify-between gap-3 py-2.5 group">
                  <div className="flex items-center gap-3 min-w-0">
                    <WalletTypeIcon className="w-4 h-4 flex-shrink-0 text-cova-textSecondary" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-cova-text truncate">{record.description}</p>
                      <p className="text-xs text-cova-textMuted truncate">
                        {record.category}{wallet ? ` • ${wallet.name}` : ''} • {formatDate(record.date)} {record.time}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-sm font-bold text-cova-danger whitespace-nowrap tabular-nums">-{formatPHP(record.amount)}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => { doDelete(record.id); }}
                      className="min-h-11 min-w-11"
                      aria-label="Delete expense"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); resetF(); }}
        title="Record Expense"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setIsModalOpen(false); resetF(); }} className="flex-1 sm:flex-none min-h-12">Cancel</Button>
            <Button variant="primary" onClick={doSave} className="flex-1 sm:flex-none min-h-12">Save Expense</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="expense-amount">Amount Spent</label>
            <div className="relative">
              <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-semibold text-cova-textMuted pointer-events-none">₱</span>
              <Input
                id="expense-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={dAmt}
                onChange={(e) => setDAmt(e.target.value)}
                placeholder="0.00"
                className="text-lg font-semibold tabular-nums pl-8 py-3"
                autoFocus
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="expense-wallet">Wallet Used (optional)</label>
            <select id="expense-wallet" value={dWalletId} onChange={(e) => setDWalletId(e.target.value)} className="input w-full text-base py-3">
              <option value="">None — just tracking</option>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
              ))}
            </select>
            <p className="text-xs text-cova-textMuted mt-1.5">Selecting a wallet is a label only — it never deducts from that wallet.</p>
          </div>
          <div>
            <label className="label" htmlFor="expense-category">Expense Category</label>
            <select id="expense-category" value={dCat} onChange={(e) => setDCat(e.target.value)} className="input w-full text-base py-3">
              {EXPENSE_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="expense-description">Description (optional)</label>
            <Input
              id="expense-description"
              value={dNote}
              onChange={(e) => setDNote(e.target.value)}
              placeholder="e.g. Lunch, groceries, gas..."
              className="text-base py-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="expense-date">Date</label>
              <Input id="expense-date" type="date" value={dDate} onChange={(e) => setDDate(e.target.value)} className="text-base py-3" />
            </div>
            <div>
              <label className="label" htmlFor="expense-time">Time</label>
              <Input id="expense-time" type="time" value={dTime} onChange={(e) => setDTime(e.target.value)} className="text-base py-3" />
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={confirmDeleteExpense}
        title="Delete expense?"
        message="Delete this expense? This cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}