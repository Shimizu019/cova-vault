import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { Button } from '@components/ui/Button';
import { walletColors, type Wallet, type WalletRecord, type WalletColor } from '@lib/types';
import { saveWalletChange, type WalletState } from '@lib/store/walletStore';
import { useUIStore } from '@store';
import { toLocalDateString } from '@lib/utils';
import { actions, cardColor, readPesos, walletTypes } from './walletView';
import { PesoInput } from './PesoInput';
import './walletDialogs.css';

interface DialogProps {
  title: string;
  close: () => void;
  children: ReactNode;
}

export function WalletDialog({ title, close, children }: DialogProps) {
  return (
    <Modal isOpen onClose={close} title={title} size="sm" overlayClassName="wallet-dialog">
      {children}
    </Modal>
  );
}

interface FormProps extends DialogProps {
  submit: string;
  success: string;
  apply: (store: WalletState, fields: FormData) => string | void;
  onSaved?: (id: string) => void;
  destructive?: boolean;
}

function WalletForm({ title, close, children, submit, success, apply, onSaved, destructive }: FormProps) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const id = await saveWalletChange(store => apply(store, data));
      if (id) onSaved?.(id);
      close();
      useUIStore.getState().addToast(success, 'success');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Check the details and try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <WalletDialog title={title} close={() => { if (!pending.current) close(); }}>
      <form onSubmit={save} aria-busy={busy}>
        <fieldset disabled={busy} className="wallet-fields">
          {children}
          {error && <p role="alert" className="wallet-error">{error}</p>}
          <Button type="submit" className="wallet-primary" variant={destructive ? 'danger' : 'primary'}>
            {busy ? 'Saving…' : submit}
          </Button>
          {destructive && <Button type="button" variant="secondary" className="min-h-11" onClick={close}>Cancel</Button>}
        </fieldset>
      </form>
    </WalletDialog>
  );
}

const field = (fields: FormData, name: string) => String(fields.get(name) ?? '').trim();

export function WalletEditor({ wallet, close, select }: {
  wallet?: Wallet; close: () => void; select: (id: string) => void;
}) {
  const [color, setColor] = useState<WalletColor>(wallet ? cardColor(wallet) : 'graphite');
  return (
    <WalletForm title={wallet ? 'Edit wallet' : 'Add wallet'} close={close}
      submit={wallet ? 'Save changes' : 'Add wallet'} success={wallet ? 'Wallet updated' : 'Wallet added'}
      onSaved={select} apply={(store, fields) => {
        const name = field(fields, 'name');
        if (!name) throw new Error('Enter a wallet name.');
        if (wallet) {
          store.updateWallet(wallet.id, { name, cardColor: color });
          return wallet.id;
        }
        const type = field(fields, 'type');
        if (type !== 'cash' && type !== 'digital' && type !== 'bank' && type !== 'other') throw new Error('Select a wallet type.');
        return store.addWallet(name, type, readPesos(field(fields, 'amount')), color).id;
      }}>
      <label>Wallet name
        <input id="wallet-name" name="name" defaultValue={wallet?.name} required autoComplete="off" maxLength={40} placeholder="Travel" />
      </label>
      {!wallet && <>
        <label>Wallet type
          <span className="wallet-select">
            <select name="type" id="wallet-type" defaultValue="digital">
              {Object.entries(walletTypes).map(([key, type]) => <option key={key} value={key}>{type.label}</option>)}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </span>
        </label>
        <PesoInput starting />
      </>}
      <fieldset className="wallet-palette">
        <legend>Card color</legend>
        <output>{color}</output>
        <div>
          {walletColors.map(tone => (
            <label key={tone} title={tone}>
              <input type="radio" name="color" value={tone} checked={tone === color}
                aria-label={tone[0].toUpperCase() + tone.slice(1)} onChange={() => setColor(tone)} />
              <span className="wallet-swatch" data-finish={tone}>{tone === color && <Check size={18} />}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </WalletForm>
  );
}

export function TransactionForm({ type, wallet, wallets, close, add }: {
  type: WalletRecord['type']; wallet: Wallet; wallets: Wallet[]; close: () => void; add: () => void;
}) {
  const transfer = type === 'transfer';
  const [now] = useState(() => new Date());
  if (transfer && wallets.length < 2) {
    return (
      <WalletDialog title="Transfer" close={close}>
        <p className="text-sm text-cova-textSecondary">Add a second wallet to transfer money between wallets.</p>
        <Button type="button" className="wallet-primary" onClick={add}>Add wallet</Button>
      </WalletDialog>
    );
  }

  return (
    <WalletForm title={actions[type].label} close={close}
      submit={type === 'expense' ? 'Save expense' : actions[type].label}
      success={transfer ? 'Money transferred' : type === 'expense' ? 'Expense recorded' : 'Money added'}
      apply={(store, fields) => {
        const amount = readPesos(field(fields, 'amount'));
        if (amount <= 0) throw new Error('Enter an amount greater than zero.');
        if (transfer) {
          store.transferMoney(wallet.id, field(fields, 'to'), amount);
          return;
        }
        const details = {
          walletId: wallet.id, amount, description: field(fields, 'description'),
          date: field(fields, 'date'), time: field(fields, 'time'),
        };
        if (type === 'expense') {
          if (amount > store.getWalletBalance(wallet.id)) throw new Error('This expense exceeds the wallet balance.');
          store.addWalletExpense(details);
        } else {
          store.addRecord({ ...details, description: details.description || 'Money added', category: 'Other', type, source: 'wallet' });
        }
      }}>
      <div className="wallet-line"><span>{transfer ? 'From' : 'Wallet'}</span><b>{wallet.name}</b></div>
      {transfer ? (
        <label>To
          <span className="wallet-select">
            <select name="to" required>
              {wallets.filter(w => w.id !== wallet.id).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </span>
        </label>
      ) : (
        <label>Description
          <input name="description" maxLength={80} placeholder={type === 'income' ? 'Salary' : 'Groceries'} autoComplete="off" />
        </label>
      )}
      <PesoInput />
      {!transfer && (
        <details>
          <summary className="cursor-pointer text-sm text-cova-textSecondary">Date and time</summary>
          <div className="wallet-when">
            <label>Date<input type="date" name="date" required defaultValue={toLocalDateString(now)} /></label>
            <label>Time<input type="time" name="time" required defaultValue={now.toTimeString().slice(0, 5)} /></label>
          </div>
        </details>
      )}
    </WalletForm>
  );
}

export function DeleteWallet({ wallet, close }: { wallet: Wallet; close: () => void }) {
  return (
    <WalletForm title="Delete wallet?" close={close} submit="Delete wallet" destructive
      success="Wallet deleted" apply={store => store.deleteWallet(wallet.id)}>
      <p className="text-sm text-cova-textSecondary break-words">
        Delete {wallet.name} and its transactions? Transfers in other wallets and Wallet Tracker entries will stay.
      </p>
    </WalletForm>
  );
}
