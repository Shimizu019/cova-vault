import type { WalletRecord } from '@lib/types';

const orbitSymbols = {
  income: { d: 'M11.4 14.6H19m-3.8-3.8v7.6', strokeWidth: 2.55 },
  expense: { d: 'M12.2 14.6h9.2', strokeWidth: 2.65 },
  transfer: { d: 'M10 12h10.5l-2.8-2.8M20.5 17.1H10l2.8 2.8', strokeWidth: 2.1 },
};

export function WalletActionIcon({ type, size = 28 }: { type: WalletRecord['type']; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round">
      <g transform={type === 'expense' ? 'rotate(28 16 16)' : 'rotate(-28 16 16)'}>
        <ellipse cx="16" cy="16" rx="15.6" ry="7.5" />
        <circle cx="16" cy="16" r="12.8" fill="var(--wallet-icon-base)" stroke="none" />
        <circle cx="16" cy="16" r="11.8" fill="currentColor" stroke="none" />
        <path d="M30 19.32a15.6 7.5 0 0 1-28 0" stroke="var(--wallet-icon-base)" strokeWidth="4.5" />
        <path d="M31.6 16a15.6 7.5 0 0 1-31.2 0" />
      </g>
      <path {...orbitSymbols[type]} stroke="var(--wallet-icon-base)" />
    </svg>
  );
}
