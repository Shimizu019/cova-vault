import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown, ChevronRight, Pencil, Plus, ReceiptText, Trash2, Wallet as WalletIcon, WalletCards as WalletsIcon,
} from 'lucide-react';
import { AddButton } from '@components/ui/AddButton';
import { useQuickAdd } from '@hooks/useQuickAdd';
import { useWalletStore } from '@store';
import { walletBalances } from '@lib/store/walletStore';
import type { Wallet as WalletData, WalletRecord } from '@lib/types';
import { WalletActionIcon } from '@features/wallet/WalletActionIcon';
import { WalletCards } from '@features/wallet/WalletCards';
import { WalletPicker } from '@features/wallet/WalletPicker';
import { DeleteWallet, TransactionForm, WalletDialog, WalletEditor } from '@features/wallet/WalletForms';
import { TransactionHistory, TransactionList } from '@features/wallet/Transactions';
import { actions, recentFirst } from '@features/wallet/walletView';
import '@features/wallet/wallet.css';

type Dialog = 'add' | 'manage' | 'options' | 'edit' | 'delete' | WalletRecord['type'];

export function Wallet({ history = false }: { history?: boolean }) {
  const { state, key } = useLocation();
  return <WalletScreen key={key} history={history} initialId={state?.widgetWalletId ?? ''} />;
}

function WalletScreen({ history, initialId }: { history: boolean; initialId: string }) {
  const navigate = useNavigate();
  const wallets = useWalletStore(s => s.wallets);
  const records = useWalletStore(s => s.records);
  const [selected, setSelected] = useState(initialId);
  const [hidden, setHidden] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(useQuickAdd() ? 'add' : null);
  const byId = useMemo(() => new Map(wallets.map(wallet => [wallet.id, wallet])), [wallets]);
  const balances = useMemo(() => walletBalances(wallets, records), [wallets, records]);
  const transactions = useMemo(() => records.filter(record => record.source !== 'tracker').sort(recentFirst), [records]);
  const current = byId.get(selected) ?? wallets[0];
  const close = () => setDialog(null);
  const add = () => setDialog('add');

  function openHistory() {
    close();
    navigate('/wallet/transactions', { state: { fromWallet: true } });
  }

  if (history) return <TransactionHistory records={transactions} wallets={byId} walletId={current?.id} hidden={hidden} />;

  const recent = current ? transactions.filter(record =>
    record.walletId === current.id || record.destinationWalletId === current.id
  ).slice(0, 5) : [];

  return (
    <div className="wallet-screen">
      <div className="wallet-intro">
        <h1>Wallet</h1>
        {current && (
          <button className="wallet-link text-cova-textSecondary" type="button" onClick={() => setDialog('manage')}>
            <WalletsIcon size={16} /> My wallets <ChevronDown size={14} />
          </button>
        )}
        <AddButton label="Add wallet" onClick={add} />
      </div>
      {current ? (
        <>
          <WalletCards wallets={wallets} current={current} balances={balances} hidden={hidden}
            onToggle={() => setHidden(!hidden)} onSelect={setSelected} onOptions={() => setDialog('options')} />
          <div className="wallet-actions">
            {(['income', 'expense', 'transfer'] as const).map(type => (
              <button key={type} type="button" onClick={() => setDialog(type)} aria-haspopup="dialog">
                <span className={`wallet-${type}`}><WalletActionIcon type={type} /></span>
                {actions[type].label}
              </button>
            ))}
          </div>
          <div className="wallet-recent">
            <h2>Recent transactions</h2>
            <button type="button" className="wallet-link" onClick={openHistory}>View all <ChevronRight size={15} /></button>
          </div>
          {recent.length
            ? <TransactionList records={recent} wallets={byId} walletId={current.id} hidden={hidden} recent />
            : <div className="wallet-empty"><ReceiptText size={27} /><p>No transactions yet</p>
                <button type="button" className="wallet-link" onClick={() => setDialog('income')}>Add money</button>
              </div>}
        </>
      ) : (
        <div className="wallet-empty">
          <WalletIcon size={40} /><h2>No wallets yet</h2><p>Add a wallet to start tracking your balance.</p>
          <button type="button" className="btn-primary min-h-12 md:hidden" onClick={add}><Plus size={17} /> Add wallet</button>
        </div>
      )}

      {dialog === 'manage' && <WalletPicker wallets={wallets} currentId={current.id} balances={balances}
        hidden={hidden} close={close} add={add} pick={id => { setSelected(id); close(); }} />}
      {dialog === 'options' && <WalletOptions wallet={current} open={setDialog} close={close}
        history={openHistory} canDelete={wallets.length > 1} />}
      {(dialog === 'add' || dialog === 'edit') &&
        <WalletEditor wallet={dialog === 'edit' ? current : undefined} select={setSelected} close={close} />}
      {dialog === 'delete' && <DeleteWallet wallet={current} close={close} />}
      {(dialog === 'income' || dialog === 'expense' || dialog === 'transfer') &&
        <TransactionForm type={dialog} wallet={current} wallets={wallets} close={close} add={add} />}
    </div>
  );
}

function WalletOptions({ wallet, open, close, history, canDelete }: {
  wallet: WalletData; open: (dialog: Dialog) => void; close: () => void; history: () => void; canDelete: boolean;
}) {
  const items = [
    { label: 'Edit wallet', icon: Pencil, run: () => open('edit') },
    { label: 'View transactions', icon: ReceiptText, run: history },
    { label: 'My wallets', icon: WalletsIcon, run: () => open('manage') },
    { label: 'Add wallet', icon: Plus, run: () => open('add') },
  ];
  return (
    <WalletDialog title={wallet.name} close={close}>
      {items.map(({ label, icon: Icon, run }) => (
        <button key={label} type="button" className="wallet-item" onClick={run}>
          <Icon size={19} /><span>{label}</span><ChevronRight size={16} />
        </button>
      ))}
      {canDelete && (
        <button type="button" className="wallet-item wallet-expense" onClick={() => open('delete')}>
          <Trash2 size={19} /><span>Delete wallet</span><ChevronRight size={16} />
        </button>
      )}
    </WalletDialog>
  );
}
