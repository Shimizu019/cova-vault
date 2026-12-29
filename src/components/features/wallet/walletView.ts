import {
  ArrowDown, ArrowRightLeft, ArrowUp, BriefcaseBusiness, Car, Coffee,
  Landmark, type LucideIcon, ReceiptText, ShoppingBasket, Smartphone, Wallet as WalletIcon,
} from 'lucide-react';
import { walletColors, type Wallet, type WalletRecord } from '@lib/types';
import { addDays, isCalendarDate, localDay } from '@lib/calendar';
import { formatDate, formatPHP, toLocalDateString } from '@lib/utils';

export const walletTypes = {
  cash: { label: 'Cash wallet', icon: WalletIcon },
  digital: { label: 'Digital wallet', icon: Smartphone },
  bank: { label: 'Bank account', icon: Landmark },
  other: { label: 'Other', icon: WalletIcon },
};

export const actions = {
  income: { label: 'Add money', icon: ArrowUp },
  expense: { label: 'Expense', icon: ArrowDown },
  transfer: { label: 'Transfer', icon: ArrowRightLeft },
};

export function transactionIcon({ type, description, category }: WalletRecord, recent: boolean): LucideIcon | 'orbit' {
  if (!recent || type === 'transfer') return actions[type]?.icon ?? ReceiptText;

  if (type === 'income') {
    // Opening balances also carry the Salary category. Prefer the displayed description.
    return /\b(salary|payroll|paycheck|sahod|suweldo|sweldo)\b/i.test(description || category)
      ? BriefcaseBusiness : 'orbit';
  }

  const expense = [description, category].join(' ');
  if (/\b(coffee|cafe|kape|starbucks)\b|\bcafé/i.test(expense)) return Coffee;
  if (/\b(shop|shopping|groceries|grocery|market|supermarket|palengke|grabmart)\b/i.test(expense)) return ShoppingBasket;
  if (/\b(car|ride|taxi|grab(?!\s+food)|angkas|joyride|jeepney|fare|transport|transportation)\b/i.test(expense)) return Car;
  return 'orbit';
}

export function cardColor(wallet: Wallet) {
  return walletColors.find(color => color === wallet.cardColor) ?? 'graphite';
}

export function recentFirst(a: WalletRecord, b: WalletRecord) {
  // The date picker stores minutes, while transfers also include seconds.
  return b.date.localeCompare(a.date) ||
    (b.time ?? '').slice(0, 5).localeCompare((a.time ?? '').slice(0, 5)) ||
    (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
}

export function dateLabel(record: WalletRecord, relative = false) {
  if (!isCalendarDate(record.date)) return record.date;
  const today = new Date();
  const day = localDay(record.date);
  if (!relative) return formatDate(day);
  const date = record.date === toLocalDateString(today) ? 'Today'
    : record.date === toLocalDateString(addDays(today, -1)) ? 'Yesterday'
    : formatDate(day, { year: day.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
  return [date, timeLabel(record.time)].filter(Boolean).join(' · ');
}

export function timeLabel(time: string) {
  if (!time) return '';
  const date = new Date('2000-01-01T' + time);
  return Number.isNaN(date.getTime()) ? time : date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function describeTransaction(record: WalletRecord, wallets: Map<string, Wallet>, walletId?: string) {
  const from = wallets.get(record.walletId);
  const to = wallets.get(record.destinationWalletId ?? '');
  const incoming = !!walletId && record.type === 'transfer' && walletId === record.destinationWalletId;
  const title = record.type !== 'transfer' ? record.description || record.category
    : incoming ? 'From ' + (from?.name ?? 'deleted wallet') : 'To ' + (to?.name ?? 'deleted wallet');
  const sign = record.type === 'income' || incoming ? '+' : record.type === 'transfer' && !walletId ? '' : '−';
  return { title, from, to, wallet: incoming ? to : from, amount: sign + formatPHP(record.amount) };
}

// Parse the two parts separately. Convert to the store's PHP number only at its boundary.
export function readPesos(text: string) {
  const raw = text.trim().replace(/^₱\s*/, '');
  if (!raw) return 0;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d{0,2})?$/.test(raw) || raw === '.') {
    throw new Error('Enter a peso amount with up to two decimal places.');
  }
  const [whole, fraction = ''] = raw.replaceAll(',', '').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || Math.round(cents / 100 * 100) !== cents) {
    throw new Error('This amount is too large. Enter a smaller amount.');
  }
  return cents / 100;
}
