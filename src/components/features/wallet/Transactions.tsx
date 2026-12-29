import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, Check, ChevronDown, ReceiptText, Search, WalletCards, X,
} from 'lucide-react';
import type { Wallet, WalletRecord } from '@lib/types';
import { localDay } from '@lib/calendar';
import { formatPHP } from '@lib/utils';
import { actions, dateLabel, describeTransaction, timeLabel, transactionIcon, walletTypes } from './walletView';
import { WalletActionIcon } from './WalletActionIcon';
import { WalletDialog } from './WalletForms';
import { WalletPicker } from './WalletPicker';

interface TransactionsProps {
  records: WalletRecord[];
  wallets: Map<string, Wallet>;
  walletId?: string;
  hidden: boolean;
}

const filters = { all: 'All', income: 'Income', expense: 'Expenses', transfer: 'Transfers' } as const;
const monthTitle = (month: string) => month
  ? localDay(month + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  : 'All dates';

function renderTransactionIcon(record: WalletRecord, recent: boolean, size = 19) {
  const Icon = transactionIcon(record, recent);
  if (Icon === 'orbit') return <WalletActionIcon type={record.type} size={size} />;
  return <Icon size={size} strokeWidth={1.85} aria-hidden="true" />;
}

export function TransactionList({ records, wallets, walletId, hidden, recent = false }: TransactionsProps & { recent?: boolean }) {
  const [detail, setDetail] = useState<WalletRecord | null>(null);
  const info = detail && describeTransaction(detail, wallets, walletId);
  return (
    <div className={recent ? 'wallet-recent-list' : 'wallet-history-list'}>
      {records.map(record => {
        const { title, wallet, amount } = describeTransaction(record, wallets, walletId);
        const TypeIcon = wallet ? walletTypes[wallet.type]?.icon ?? WalletCards : WalletCards;
        return (
          <button type="button" className="wallet-row" key={record.id} onClick={() => setDetail(record)}>
            <span className={`wallet-emblem wallet-${record.type}`}>{renderTransactionIcon(record, recent)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{title}</span>
              <small>{recent ? dateLabel(record, true) : (
                <><TypeIcon size={14} className="shrink-0" /><span className="truncate">{wallet?.name ?? 'Deleted wallet'}</span></>
              )}</small>
            </span>
            <span className="wallet-row-amount">
              <span className={`wallet-${record.type}`}>{hidden ? '••••••' : amount}</span>
              {!recent && <small>{dateLabel(record)}</small>}
            </span>
          </button>
        );
      })}
      {detail && info && (
        <WalletDialog title="Transaction details" close={() => setDetail(null)}>
          <div className="wallet-detail">
            <span className={`wallet-emblem wallet-${detail.type}`}>{renderTransactionIcon(detail, recent, 23)}</span>
            <h3>{info.title}</h3>
            <p className={`wallet-${detail.type}`}>{hidden ? '••••••' : info.amount}</p>
          </div>
          <div className="wallet-line"><span>Type</span><b>{detail.type === 'income' ? 'Income' : actions[detail.type]?.label ?? 'Other'}</b></div>
          <div className="wallet-line"><span>{detail.type === 'transfer' ? 'From' : 'Wallet'}</span><b>{info.from?.name ?? 'Deleted wallet'}</b></div>
          {detail.type === 'transfer' && <div className="wallet-line"><span>To</span><b>{info.to?.name ?? 'Deleted wallet'}</b></div>}
          <div className="wallet-line"><span>Date</span><b>{dateLabel(detail)} {timeLabel(detail.time)}</b></div>
          {detail.note && <div className="wallet-line"><span>Note</span><b>{detail.note}</b></div>}
        </WalletDialog>
      )}
    </div>
  );
}

export function TransactionHistory({ records, wallets, walletId, hidden }: TransactionsProps) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [scope, setScope] = useState(walletId ?? '');
  const [month, setMonth] = useState('');
  const [kind, setKind] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(state?.search === true);
  const [dialog, setDialog] = useState<'wallet' | 'month' | null>(null);
  const [limit, setLimit] = useState(50);
  const close = () => setDialog(null);
  const selected = wallets.get(scope);
  const SelectedIcon = selected ? walletTypes[selected.type]?.icon ?? WalletCards : WalletCards;
  const months = useMemo(() => Array.from(new Set(records.map(r => r.date.slice(0, 7))))
    .filter(value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)), [records]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter(record => {
      if (scope && record.walletId !== scope && record.destinationWalletId !== scope) return false;
      if (kind !== 'all' && record.type !== kind) return false;
      if (month && !record.date.startsWith(month)) return false;
      if (!needle) return true;
      const { title, from, to } = describeTransaction(record, wallets, scope);
      return [title, from?.name, to?.name, record.category, record.note, record.date,
        ...(hidden ? [] : [formatPHP(record.amount), record.amount])].join(' ').toLowerCase().includes(needle);
    });
  }, [records, scope, kind, month, query, wallets, hidden]);

  function reset() {
    setScope(''); setMonth(''); setQuery(''); setKind('all'); setLimit(50);
  }

  return (
    <div className="wallet-screen wallet-history">
      <div className="wallet-filters">
        <div className="wallet-header">
          <button type="button" aria-label="Back to Wallet" onClick={() => state?.fromWallet ? navigate(-1) : navigate('/wallet', { replace: true })}>
            <ArrowLeft size={20} />
          </button>
          <h1>My Transactions</h1>
          <button type="button" aria-label={searching ? 'Close search' : 'Search transactions'}
            onClick={() => { setSearching(!searching); setQuery(''); }}>
            {searching ? <X size={19} /> : <Search size={19} />}
          </button>
        </div>
        {searching && (
          <div className="wallet-search">
            <input autoFocus type="search" aria-label="Search transactions" placeholder="Search transactions" className="input"
              value={query} onChange={e => { setQuery(e.target.value); setLimit(50); }} />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={17} /></button>}
          </div>
        )}
        <div className="wallet-filter-row">
          <button type="button" aria-label="Filter by wallet" onClick={() => setDialog('wallet')}>
            <SelectedIcon size={16} /><span className="truncate">{selected?.name ?? 'All wallets'}</span><ChevronDown size={15} />
          </button>
          <button type="button" aria-label="Filter by date" onClick={() => setDialog('month')}>
            <CalendarDays size={16} />{monthTitle(month)}<ChevronDown size={15} />
          </button>
        </div>
        <div className="wallet-kinds" role="group" aria-label="Transaction type">
          {Object.entries(filters).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={kind === key} onClick={() => { setKind(key); setLimit(50); }}>{label}</button>
          ))}
        </div>
      </div>
      <TransactionList records={results.slice(0, limit)} wallets={wallets} walletId={scope} hidden={hidden} />
      {results.length > limit && <button type="button" className="wallet-link mx-auto" onClick={() => setLimit(limit + 50)}>Show more</button>}
      {!results.length && <div className="wallet-empty">
        <ReceiptText size={28} /><p>{records.length ? 'No matching transactions' : 'No transactions yet'}</p>
        {!!records.length && <button type="button" className="wallet-link" onClick={reset}>Clear filters</button>}
      </div>}
      {dialog === 'wallet' && <WalletPicker currentId={scope} wallets={[...wallets.values()]} close={close}
        pick={id => { setScope(id); setLimit(50); close(); }} />}
      {dialog === 'month' && (
        <WalletDialog title="Filter by date" close={close}>
          {['', ...months].map(value => (
            <button type="button" key={value} className="wallet-item" aria-pressed={value === month}
              onClick={() => { setMonth(value); setLimit(50); close(); }}>
              <CalendarDays size={19} /><span>{monthTitle(value)}</span>{month === value && <Check size={17} />}
            </button>
          ))}
        </WalletDialog>
      )}
    </div>
  );
}
