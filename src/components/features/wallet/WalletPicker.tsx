import { Check, Plus, WalletCards } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { formatPHP } from '@lib/utils';
import type { Wallet } from '@lib/types';
import { cardColor, walletTypes } from './walletView';
import { WalletDialog } from './WalletForms';

interface PickerProps {
  wallets: Wallet[];
  currentId?: string;
  balances?: Map<string, number>;
  hidden?: boolean;
  pick: (id: string) => void;
  close: () => void;
  add?: () => void;
}

export function WalletPicker({ wallets, currentId, balances, hidden, pick, close, add }: PickerProps) {
  return (
    <WalletDialog title={add ? 'My wallets' : 'Filter by wallet'} close={close}>
      <div className="wallet-picker">
        {!add && (
          <button type="button" className="wallet-item" aria-pressed={!currentId} onClick={() => pick('')}>
            <WalletCards size={19} /> <span>All wallets</span>{!currentId && <Check size={17} />}
          </button>
        )}
        {wallets.map(wallet => {
          const selected = wallet.id === currentId;
          return (
            <button key={wallet.id} type="button" className="wallet-item" aria-pressed={selected} onClick={() => pick(wallet.id)}>
              <span className="wallet-swatch" data-finish={cardColor(wallet)}>{selected && <Check size={17} />}</span>
              <span>{wallet.name}<small>{walletTypes[wallet.type]?.label ?? 'Other'}</small></span>
              {balances && <b>{hidden ? '••••••' : formatPHP(balances.get(wallet.id) ?? 0)}</b>}
            </button>
          );
        })}
      </div>
      {add && <Button type="button" className="wallet-primary" onClick={add}><Plus size={18} /> Add wallet</Button>}
    </WalletDialog>
  );
}
