import { useLayoutEffect, useRef } from 'react';
import { Ellipsis, Eye, EyeOff } from 'lucide-react';
import type { Wallet } from '@lib/types';
import { formatPHP } from '@lib/utils';
import { useSettingsStore } from '@store';
import { cardColor, walletTypes } from './walletView';
import './walletCards.css';

interface Props {
  wallets: Wallet[];
  current: Wallet;
  balances: Map<string, number>;
  hidden: boolean;
  onToggle: () => void;
  onOptions: () => void;
  onSelect: (id: string) => void;
}

function Balance({ amount, hidden, onToggle }: Pick<Props, 'hidden' | 'onToggle'> & { amount: number }) {
  const [whole, cents] = formatPHP(amount).slice(1).split('.');
  const size = hidden || whole.length <= 6 ? '' : whole.length <= 7 ? 'large' : whole.length <= 10 ? 'largest' : 'extended';
  return (
    <div className={`wallet-amount ${size}`}>
      <span>{hidden ? '₱ ••••••' : <><span className="peso">₱</span>{whole}<span className="centavos">.{cents}</span></>}</span>
      <button type="button" aria-label={hidden ? 'Show balance' : 'Hide balance'} onClick={onToggle}>
        {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function WalletCards({ wallets, current, balances, hidden, onToggle, onOptions, onSelect }: Props) {
  const owner = useSettingsStore(s => s.user.displayName || s.user.name);
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const active = wallets.indexOf(current);
  const step = (element: HTMLElement) => element.children.length > 1
    ? element.children[1].getBoundingClientRect().left - element.children[0].getBoundingClientRect().left
    : element.clientWidth;

  useLayoutEffect(() => {
    const element = deck.current;
    if (!element) return;
    const align = () => {
      const width = step(element);
      if (width && Math.round(element.scrollLeft / width) !== active) element.scrollLeft = width * active;
    };
    align();
    const resize = new ResizeObserver(align);
    resize.observe(element);
    return () => resize.disconnect();
  }, [active, wallets.length]);

  function select(index: number) {
    const wallet = wallets[Math.min(wallets.length - 1, Math.max(index, 0))];
    if (wallet && wallet.id !== current.id) onSelect(wallet.id);
  }

  return (
    <section aria-label="Wallet cards" aria-roledescription="carousel" onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        select(active + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    }}>
      <div className="wallet-deck" ref={deck} onScroll={event => {
        const el = event.currentTarget;
        if (!drag.current) select(Math.round(el.scrollLeft / step(el)));
      }} onPointerDown={event => {
        if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button')) return;
        const el = event.currentTarget;
        el.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, start: el.scrollLeft };
        el.classList.add('dragging');
      }} onPointerMove={event => {
        if (drag.current) event.currentTarget.scrollLeft = drag.current.start + drag.current.x - event.clientX;
      }} onLostPointerCapture={event => {
        if (!drag.current) return;
        const el = event.currentTarget;
        const offset = el.scrollLeft - drag.current.start;
        drag.current = null;
        el.classList.remove('dragging');
        const index = Math.max(0, Math.min(wallets.length - 1, active + (Math.abs(offset) > 38 ? Math.sign(offset) : 0)));
        el.scrollLeft = index * step(el);
        select(index);
      }}>
        {wallets.map(wallet => {
          const { icon: Icon, label } = walletTypes[wallet.type] ?? walletTypes.other;
          return (
            <article key={wallet.id} className="wallet-card" data-finish={cardColor(wallet)}
              aria-label={wallet.name} inert={wallet.id !== current.id} aria-hidden={wallet.id !== current.id}>
              <span className="black-hole" aria-hidden="true" />
              <div className="wallet-card-top">
                <span className="wallet-type-icon"><Icon size={20} /></span>
                <div className="wallet-name"><h2>{wallet.name}</h2><p>{label}</p></div>
                <button type="button" className="wallet-options" aria-label="Wallet options" aria-haspopup="dialog" onClick={onOptions}>
                  <Ellipsis size={21} />
                </button>
              </div>
              <Balance amount={balances.get(wallet.id) ?? 0} hidden={hidden} onToggle={onToggle} />
              <div className="wallet-card-bottom">
                <span className="wallet-owner truncate">{owner}</span>
              </div>
            </article>
          );
        })}
      </div>
      <div className="wallet-pager">
        {wallets.length > 1 && wallets.map(wallet => (
          <button key={wallet.id} type="button" aria-label={'Show ' + wallet.name}
            aria-pressed={current.id === wallet.id} onClick={() => onSelect(wallet.id)}><span /></button>
        ))}
      </div>
    </section>
  );
}
