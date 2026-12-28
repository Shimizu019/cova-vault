import { useState } from 'react';
import { Plus, Wallet as WalletIcon, Landmark, Smartphone, Trash2, TrendingDown } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { AddButton } from '@components/ui/AddButton';
import { useQuickAdd } from '@hooks/useQuickAdd';
import { Input } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { ConfirmDialog } from '@components/ui/ConfirmDialog';
import { EmptyState } from '@components/ui/Card';
import { useWalletStore, useUIStore } from '@store';
import { formatPHP } from '@lib/utils';

export function Wallet() {
  const {
    wallets,
    addWallet,
    addWalletExpense,
    deleteWallet,
    getWalletBalance,
  } = useWalletStore();
  const { addToast } = useUIStore();

  const [isWalletOpen, setIsWalletOpen] = useState(useQuickAdd());
  const [walletName, setWalletName] = useState('');
  const [walletType, setWalletType] = useState<'cash' | 'digital' | 'bank' | 'other'>('cash');
  const [walletAmount, setWalletAmount] = useState('');

  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expWalletId, setExpWalletId] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0]);
  const [expTime, setExpTime] = useState(new Date().toTimeString().slice(0, 5));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const doWallet = () => {
    const name = walletName.trim();
    if (!name) {
      addToast('Enter wallet name', 'error');
      return;
    }
    const amount = walletAmount ? parseFloat(walletAmount) : 0;
    if (isNaN(amount) || amount < 0) {
      addToast('Enter valid starting amount', 'error');
      return;
    }
    addWallet(name, walletType, amount);
    setWalletName('');
    setWalletAmount('');
    setIsWalletOpen(false);
    addToast('Wallet added', 'success');
  };

  const doDeleteWallet = (id: string) => {
    if (wallets.length <= 1) {
      addToast('Cannot delete the last wallet', 'error');
      return;
    }
    setConfirmDeleteId(id);
  };

  const confirmDeleteWallet = () => {
    if (!confirmDeleteId) return;
    deleteWallet(confirmDeleteId);
    addToast('Wallet deleted', 'success');
  };

  const openExpense = (walletId: string) => {
    setExpWalletId(walletId);
    setExpAmount('');
    setExpDesc('');
    setExpDate(new Date().toISOString().split('T')[0]);
    setExpTime(new Date().toTimeString().slice(0, 5));
    setIsExpenseOpen(true);
  };

  const doExpense = () => {
    const amount = parseFloat(expAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      addToast('Enter a valid amount', 'error');
      return;
    }
    try {
      // Wallet-only expense: updates this wallet's amount and is never synced
      // to Wallet Tracker.
      addWalletExpense({
        walletId: expWalletId,
        amount,
        description: expDesc,
        date: expDate,
        time: expTime,
      });
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not record expense', 'error');
      return;
    }
    setIsExpenseOpen(false);
    addToast('Wallet balance updated', 'success');
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cova-text"><span className="text-gradient">Wallet</span></h1>
          <p className="text-sm text-cova-textMuted mt-1">Manage your wallets.</p>
        </div>
        <AddButton label="Add Wallet" onClick={() => setIsWalletOpen(true)} className="min-h-12" />
      </div>

      {wallets.length === 0 ? (
        <EmptyState
          icon={<WalletIcon className="w-10 h-10 text-cova-textMuted" />}
          title="No wallets yet"
          description="Add your first wallet to start managing your money."
          action={
            <Button variant="primary" onClick={() => setIsWalletOpen(true)} className="hidden md:inline-flex min-h-11">
              <Plus className="w-4 h-4" /> Add Wallet
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {wallets.map((wallet) => {
            const balance = getWalletBalance(wallet.id);
            const WalletTypeIcon = wallet.type === 'bank' ? Landmark : wallet.type === 'digital' ? Smartphone : WalletIcon;
            return (
              <div key={wallet.id} className="flex items-center justify-between gap-3 p-3 bg-cova-surface rounded border border-cova-border">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-cova-surfaceHover border border-cova-border text-cova-textSecondary">
                    <WalletTypeIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-cova-text truncate">{wallet.name}</p>
                    <p className="text-xs text-cova-textMuted capitalize">{wallet.type}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className={`text-sm sm:text-base font-bold whitespace-nowrap tabular-nums mr-1 ${balance >= 0 ? 'text-cova-text' : 'text-cova-danger'}`}>
                    {formatPHP(balance)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openExpense(wallet.id)}
                    className="min-h-11 min-w-11"
                    aria-label={`Record wallet expense for ${wallet.name}`}
                    title="Record wallet expense"
                  >
                    <TrendingDown className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => doDeleteWallet(wallet.id)}
                    className="min-h-11 min-w-11"
                    aria-label={`Delete wallet ${wallet.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        title="Add Wallet"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsWalletOpen(false)} className="flex-1 sm:flex-none min-h-12">Cancel</Button>
            <Button variant="primary" onClick={doWallet} className="flex-1 sm:flex-none min-h-12">Add Wallet</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="wallet-name">Wallet Name</label>
            <Input
              id="wallet-name"
              data-initial-focus
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              placeholder="e.g. GCash, Maya, Cash"
              maxLength={40}
              className="text-base py-3"
            />
          </div>
          <div>
            <label className="label" htmlFor="wallet-type">Type</label>
            <select id="wallet-type" value={walletType} onChange={(e) => setWalletType(e.target.value as typeof walletType)} className="input w-full text-base py-3">
              <option value="cash">Cash</option>
              <option value="digital">Digital Wallet</option>
              <option value="bank">Bank</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="wallet-amount">Starting Amount (₱, optional)</label>
            <Input
              id="wallet-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={walletAmount}
              onChange={(e) => setWalletAmount(e.target.value)}
              placeholder="0.00"
              className="text-base py-3"
            />
          </div>
          <p className="text-xs text-cova-textMuted">You can switch between wallets from the wallet bar at the top.</p>
        </div>
      </Modal>

      <Modal
        isOpen={isExpenseOpen}
        onClose={() => setIsExpenseOpen(false)}
        title="Record Wallet Expense"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsExpenseOpen(false)} className="flex-1 sm:flex-none min-h-12">Cancel</Button>
            <Button variant="primary" onClick={doExpense} className="flex-1 sm:flex-none min-h-12">Save Expense</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="wallet-expense-amount">Amount</label>
            <div className="relative">
              <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-semibold text-cova-textMuted pointer-events-none">₱</span>
              <Input
                id="wallet-expense-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="0.00"
                className="text-lg font-semibold tabular-nums pl-8 py-3"
                autoFocus
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="wallet-expense-desc">Description (optional)</label>
            <Input
              id="wallet-expense-desc"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="e.g. Game top-up, groceries..."
              maxLength={80}
              className="text-base py-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="wallet-expense-date">Date</label>
              <Input id="wallet-expense-date" type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="text-base py-3" />
            </div>
            <div>
              <label className="label" htmlFor="wallet-expense-time">Time</label>
              <Input id="wallet-expense-time" type="time" value={expTime} onChange={(e) => setExpTime(e.target.value)} className="text-base py-3" />
            </div>
          </div>
          <p className="text-xs text-cova-textMuted">This updates the wallet's amount only. It is not added to Wallet Tracker.</p>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={confirmDeleteWallet}
        title="Delete wallet?"
        message="Delete this wallet? All its transactions will be removed."
        confirmLabel="Delete"
      />
    </div>
  );
}
