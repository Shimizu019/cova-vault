import { create } from "zustand";
import type { WalletRecord, Budget, ActivityItem, Wallet, WalletType, WalletColor } from "../types";
import { generateId, formatPHP, toLocalDateString } from "../utils";
import { useActivityStore } from "./activityStore";
import { encryptedPersist, isStoreHydrated, pendingStoreWrite } from "../crypto/encryptedStorage";
import { getVaultKey } from "../crypto/vaultStorage";

const storeName = "cova-wallet-store";

export type WalletRecordInput = Omit<WalletRecord, "id" | "walletId" | "createdAt" | "updatedAt"> & {
  walletId?: string;
};

/** Input for a wallet-only expense: updates the wallet balance, invisible to Wallet Tracker. */
export interface WalletExpenseInput {
  walletId: string;
  amount: number;
  category?: string;
  description?: string;
  date: string;
  time: string;
  note?: string;
}

/** Input for a Wallet Tracker expense: tracked independently, never touches wallet balances. */
export interface TrackerExpenseInput {
  amount: number;
  category: string;
  description?: string;
  /** Optional association only — selecting a wallet never deducts from it. */
  walletId?: string;
  date: string;
  time: string;
  note?: string;
}

export interface WalletState {
  wallets: Wallet[];
  records: WalletRecord[];
  startingBalance: number;
  budgets: Budget[];
  setStartingBalance: (amount: number) => void;
  addRecord: (record: WalletRecordInput) => WalletRecord;
  /** Wallet-only expense: deducts from the wallet balance; never appears in Wallet Tracker. */
  addWalletExpense: (input: WalletExpenseInput) => WalletRecord;
  /** Wallet Tracker expense: tracked independently; never changes any wallet balance. */
  addTrackerExpense: (input: TrackerExpenseInput) => WalletRecord;
  updateRecord: (id: string, updates: Partial<WalletRecord>) => void;
  deleteRecord: (id: string) => void;
  getBalance: () => number;
  getMonthlyIncome: () => number;
  getMonthlyExpense: () => number;
  getTodaysExpense: () => number;
  getWeeklyExpense: () => number;
  getSpendingByCategory: () => Array<{ category: string; amount: number }>;
  getIncomeByCategory: () => Array<{ category: string; amount: number }>;
  getBudgetProgress: (category: string) => { budget: number; spent: number; remaining: number; percentage: string } | null;
  setBudget: (budget: Budget) => void;
  updateBudget: (id: string, limit: number) => void;
  deleteBudget: (id: string) => void;
  addWallet: (name: string, type: WalletType, initialAmount?: number, cardColor?: WalletColor) => Wallet;
  updateWallet: (id: string, updates: Partial<Omit<Wallet, "id" | "createdAt">>) => void;
  deleteWallet: (id: string) => void;
  setStartingBalanceForWallet: (walletId: string, amount: number) => void;
  transferMoney: (sourceWalletId: string, destinationWalletId: string, amount: number, note?: string) => void;
  getWalletBalance: (walletId: string) => number;
  getTotalBalance: () => number;
  getWalletTransactions: (walletId: string) => WalletRecord[];
  getTransfers: () => WalletRecord[];
}

/** Helper to add a wallet activity to the activity store */
const pushActivity = (activity: Omit<ActivityItem, "id" | "timestamp">) => {
  const session = getVaultKey();
  void pendingStoreWrite(storeName)?.then(() => {
    if (session && session === getVaultKey()) useActivityStore.getState().addActivity(activity);
  }, () => { /* An unsuccessful save must not appear in the activity log. */ });
};

const toCents = (amount: number) => Math.round(amount * 100);
const fromCents = (cents: number) => cents / 100;
const nowIso = () => new Date().toISOString();
const isStartingBalanceRecord = (record: Pick<WalletRecord, "id">) =>
  record.id === "starting-balance" || record.id.startsWith("starting-balance:");

/**
 * Wallet Tracker records are tagged source: "tracker" and are independent from
 * wallet finances: they never count toward any wallet balance or wallet-side
 * summary. Legacy records without a source tag stay wallet-side so existing
 * balances and history are preserved exactly.
 */
const isTrackerRecord = (record: Pick<WalletRecord, "source">) => record.source === "tracker";

function openingRecord(walletId: string, amount: number, now: Date): WalletRecord {
  return {
    id: `starting-balance:${walletId}`, walletId, amount,
    date: toLocalDateString(now), time: now.toTimeString().slice(0, 8),
    description: "Starting Balance", category: "Salary", type: "income",
    cashGiven: 0, change: 0, note: "Initial starting balance",
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  };
}

// One pass for the carousel and wallet picker. A transfer still counts on
// its surviving side if the other wallet was deleted.
export function walletBalances(wallets: Wallet[], records: WalletRecord[]) {
  const cents = new Map(wallets.map(wallet => [wallet.id, 0]));
  for (const record of records) {
    if (isTrackerRecord(record)) continue;
    const { walletId, destinationWalletId, type } = record;
    const amount = toCents(record.amount);
    const source = cents.get(walletId);
    if (source !== undefined) cents.set(walletId, source + (type === "income" ? amount : -amount));
    if (type === "transfer" && destinationWalletId && cents.has(destinationWalletId)) {
      cents.set(destinationWalletId, cents.get(destinationWalletId)! + amount);
    }
  }
  return new Map(Array.from(cents, ([id, value]) => [id, fromCents(value)]));
}

type PersistedWalletData = {
  wallets?: Wallet[];
  records?: WalletRecord[];
  startingBalance?: number;
  budgets?: Budget[];
};

/** Normalize persisted or imported legacy wallet data without changing balances. */
export function normalizeWalletState(input: unknown): Partial<WalletState> {
  const source = input && typeof input === "object" ? input as PersistedWalletData : {};
  const wallets = Array.isArray(source.wallets) ? source.wallets : [];
  const records = Array.isArray(source.records) ? source.records : [];
  const startingBalance = typeof source.startingBalance === "number" ? source.startingBalance : 0;
  const budgets = Array.isArray(source.budgets) ? source.budgets : [];
  const hasLegacyData = records.length > 0 || startingBalance > 0;
  if (wallets.length === 0 && !hasLegacyData) return { wallets: [], records: [], startingBalance: 0, budgets };

  const now = new Date();
  const normalizedWallets = wallets.length > 0
    ? wallets
    : [{
        id: "legacy-cash",
        name: "Cash",
        type: "cash",
        currency: "PHP",
        icon: "Wallet",
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      } satisfies Wallet];
  const fallbackWalletId = normalizedWallets[0].id;
  const walletIds = new Set(normalizedWallets.map((wallet) => wallet.id));
  const normalizedRecords = records
    .filter((record) => record.id !== "starting-balance" && (!record.id.startsWith("starting-balance:") || walletIds.has(record.walletId)))
    .map((record) => (
      // Tracker records can be unlinked. Transfers may have a deleted source
      // or destination. Remapping these ids would change an unrelated balance.
      isTrackerRecord(record) || record.type === "transfer"
        ? record
        : ({
            ...record,
            walletId: walletIds.has(record.walletId) ? record.walletId : fallbackWalletId,
          } satisfies WalletRecord)
    ));
  const currentStartingRecordId = `starting-balance:${fallbackWalletId}`;
  const hasStartingRecord = normalizedRecords.some((record) => record.id === currentStartingRecordId);
  return {
    wallets: normalizedWallets,
    records: startingBalance > 0 && !hasStartingRecord
      ? [...normalizedRecords, openingRecord(fallbackWalletId, startingBalance, now)]
      : normalizedRecords,
    startingBalance,
    budgets,
  };
}

export const useWalletStore = create<WalletState>()(
  encryptedPersist(
    (set, get) => ({
      wallets: [],
      records: [],
      startingBalance: 0,
      budgets: [],
      setStartingBalance: (amount) => {
        let wallet = get().wallets[0];
        if (!wallet) {
          const now = nowIso();
          wallet = {
            id: generateId(),
            name: "Cash",
            type: "cash",
            currency: "PHP",
            icon: "Wallet",
            createdAt: now,
            updatedAt: now,
          };
          set({ wallets: [wallet] });
        }
        get().setStartingBalanceForWallet(wallet.id, amount);
        pushActivity({
          type: "wallet",
          title: "Starting balance updated",
          detail: "Set balance to " + formatPHP(amount),
        });
      },
      addRecord: (record) => {
        const now = nowIso();
        let wallet = get().wallets.find((item) => item.id === record.walletId);
        if (!wallet && record.walletId) throw new Error("Wallet not found");
        if (!wallet) {
          wallet = get().wallets[0];
        }
        if (!wallet) {
          wallet = {
            id: generateId(),
            name: "Cash",
            type: "cash",
            currency: "PHP",
            icon: "Wallet",
            createdAt: now,
            updatedAt: now,
          };
          set({ wallets: [wallet] });
        }
        const newRecord: WalletRecord = {
          ...record,
          walletId: wallet.id,
          id: generateId(),
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ records: [...s.records, newRecord] }));
        pushActivity({
          type: "wallet",
          title: newRecord.type === "income" ? "Income recorded" : "Expense recorded",
          detail: newRecord.description + " " + formatPHP(newRecord.amount),
        });
        return newRecord;
      },
      addWalletExpense: (input) => {
        if (!get().wallets.some((wallet) => wallet.id === input.walletId)) throw new Error("Wallet not found");
        if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Amount must be greater than zero");
        const now = nowIso();
        const description = input.description?.trim() || "Wallet expense";
        const newRecord: WalletRecord = {
          id: generateId(),
          walletId: input.walletId,
          date: input.date,
          time: input.time,
          description,
          category: input.category?.trim() || "Other",
          amount: input.amount,
          type: "expense",
          source: "wallet",
          note: input.note,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ records: [...s.records, newRecord] }));
        const wallet = get().wallets.find((item) => item.id === input.walletId)!;
        pushActivity({
          type: "wallet",
          title: "Wallet expense recorded",
          detail: `${wallet.name}: ${description} ${formatPHP(input.amount)}`,
        });
        return newRecord;
      },
      addTrackerExpense: (input) => {
        if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Amount must be greater than zero");
        if (input.walletId && !get().wallets.some((wallet) => wallet.id === input.walletId)) throw new Error("Wallet not found");
        const now = nowIso();
        const newRecord: WalletRecord = {
          id: generateId(),
          // An empty walletId means "not associated with any wallet"; it never
          // matches a real wallet so no balance can be affected.
          walletId: input.walletId ?? "",
          date: input.date,
          time: input.time,
          description: input.description?.trim() || input.category,
          category: input.category,
          amount: input.amount,
          type: "expense",
          source: "tracker",
          cashGiven: 0,
          change: 0,
          note: input.note,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ records: [...s.records, newRecord] }));
        pushActivity({
          type: "wallet",
          title: "Tracker expense recorded",
          detail: newRecord.description + " " + formatPHP(input.amount),
        });
        return newRecord;
      },
      updateRecord: (id, updates) => {
        set((s) => ({
          records: s.records.map((r) =>
            r.id === id ? { ...r, ...updates, updatedAt: new Date().toISOString() } : r
          ),
        }));
        const rec = get().records.find((r) => r.id === id);
        if (rec) {
          pushActivity({
            type: "wallet",
            title: "Transaction updated",
            detail: rec.description + " " + formatPHP(rec.amount),
          });
        }
      },
      deleteRecord: (id) => {
        const rec = get().records.find((r) => r.id === id);
        set((s) => ({ records: s.records.filter((r) => r.id !== id) }));
        if (rec) {
          pushActivity({
            type: "wallet",
            title: rec.type === "income" ? "Income deleted" : "Expense deleted",
            detail: rec.description + " " + formatPHP(rec.amount),
          });
        }
      },
      getBalance: () => get().getTotalBalance(),
      getMonthlyIncome: () => {
        const month = new Date().toISOString().slice(0, 7);
        return get().records
          .filter((r) => r.type === "income" && r.date.startsWith(month) && !isStartingBalanceRecord(r))
          .reduce((sum, r) => sum + r.amount, 0);
      },
      getMonthlyExpense: () => {
        const month = new Date().toISOString().slice(0, 7);
        return get().records
          .filter((r) => r.type === "expense" && !isTrackerRecord(r) && r.date.startsWith(month))
          .reduce((sum, r) => sum + r.amount, 0);
      },
      getTodaysExpense: () => {
        const today = new Date().toISOString().slice(0, 10);
        return get().records
          .filter((r) => r.type === "expense" && !isTrackerRecord(r) && r.date === today)
          .reduce((sum, r) => sum + r.amount, 0);
      },
      getWeeklyExpense: () => {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        return get().records
          .filter((r) => r.type === "expense" && !isTrackerRecord(r) && r.date >= sevenDaysAgo)
          .reduce((sum, r) => sum + r.amount, 0);
      },
      getSpendingByCategory: () => {
        const month = new Date().toISOString().slice(0, 7);
        const map: Record<string, number> = {};
        get().records
          .filter((r) => r.type === "expense" && !isTrackerRecord(r) && r.date.startsWith(month))
          .forEach((r) => {
            map[r.category] = (map[r.category] || 0) + r.amount;
          });
        return Object.entries(map)
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount);
      },
      getIncomeByCategory: () => {
        const month = new Date().toISOString().slice(0, 7);
        const map: Record<string, number> = {};
        get().records
          .filter((r) => r.type === "income" && r.date.startsWith(month) && !isStartingBalanceRecord(r))
          .forEach((r) => {
            map[r.category] = (map[r.category] || 0) + r.amount;
          });
        return Object.entries(map)
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount);
      },
      getBudgetProgress: (category) => {
        const budget = get().budgets.find((b) => b.category === category);
        if (!budget) return null;
        const month = new Date().toISOString().slice(0, 7);
        const spent = get().records
          .filter((r) => r.category === category && r.type === "expense" && !isTrackerRecord(r) && r.date.startsWith(month))
          .reduce((sum, r) => sum + r.amount, 0);
        const remaining = budget.limit - spent;
        const percentage = budget.limit > 0 ? ((Math.min(spent, budget.limit) / budget.limit) * 100).toFixed(1) : "0";
        return {
          budget: budget.limit,
          spent,
          remaining,
          percentage,
        };
      },
      setBudget: (budget) => {
        set((s) => ({ budgets: [...s.budgets, budget] }));
        pushActivity({
          type: "wallet",
          title: "Budget created",
          detail: budget.category + " limit " + formatPHP(budget.limit),
        });
      },
      updateBudget: (id, limit) => {
        set((s) => ({
          budgets: s.budgets.map((b) => (b.id === id ? { ...b, limit, updatedAt: new Date().toISOString() } : b)),
        }));
        const bud = get().budgets.find((b) => b.id === id);
        if (bud) {
          pushActivity({
            type: "wallet",
            title: "Budget updated",
            detail: bud.category + " limit " + formatPHP(limit),
          });
        }
      },
      deleteBudget: (id) => {
        const bud = get().budgets.find((b) => b.id === id);
        set((s) => ({ budgets: s.budgets.filter((b) => b.id !== id) }));
        if (bud) {
          pushActivity({
            type: "wallet",
            title: "Budget deleted",
            detail: bud.category,
          });
        }
      },
      addWallet: (name, type, initialAmount = 0, cardColor) => {
        if (!Number.isFinite(initialAmount) || initialAmount < 0) throw new Error("Starting balance must be zero or greater");
        const now = nowIso();
        const wallet: Wallet = {
          id: generateId(),
          name: name.trim() || "Wallet",
          type,
          cardColor,
          currency: "PHP",
          icon: type === "cash" ? "Wallet" : type === "bank" ? "Landmark" : "Smartphone",
          createdAt: now,
          updatedAt: now,
        };
        // Persist the wallet and its opening entry in the same encrypted snapshot.
        set((s) => ({
          wallets: [...s.wallets, wallet],
          startingBalance: s.wallets.length ? s.startingBalance : initialAmount,
          records: initialAmount > 0
            ? [...s.records, openingRecord(wallet.id, initialAmount, new Date(now))]
            : s.records,
        }));
        pushActivity({
          type: "wallet",
          title: "Wallet added",
          detail: wallet.name,
        });
        return wallet;
      },
      updateWallet: (id, updates) => {
        set((s) => ({
          wallets: s.wallets.map((wallet) =>
            wallet.id === id
              ? { ...wallet, ...updates, name: updates.name?.trim() || wallet.name, updatedAt: nowIso() }
              : wallet
          ),
        }));
      },
      deleteWallet: (id) => {
        if (get().wallets.length <= 1) throw new Error("Keep at least one wallet");
        const wallet = get().wallets.find((item) => item.id === id);
        if (!wallet) return;
        set((s) => {
          const wallets = s.wallets.filter((item) => item.id !== id);
          const ids = new Set(wallets.map(item => item.id));
          const records = s.records.filter(record =>
            isTrackerRecord(record) || ids.has(record.walletId) ||
            (record.type === "transfer" && ids.has(record.destinationWalletId ?? ""))
          );
          // Don't apply a deleted first wallet's legacy opening balance to its successor.
          const startingBalance = records.find(record => record.id === `starting-balance:${wallets[0].id}`)?.amount ?? 0;
          return { wallets, records, startingBalance };
        });
        pushActivity({ type: "wallet", title: "Wallet deleted", detail: wallet.name });
      },
      setStartingBalanceForWallet: (walletId, amount) => {
        if (!get().wallets.some((wallet) => wallet.id === walletId)) throw new Error("Wallet not found");
        if (!Number.isFinite(amount) || amount < 0) throw new Error("Starting balance must be zero or greater");
        const record = openingRecord(walletId, amount, new Date());
        set((s) => ({
          startingBalance: s.wallets[0]?.id === walletId ? amount : s.startingBalance,
          records: [...s.records.filter((item) => item.id !== record.id), record],
        }));
      },
      transferMoney: (sourceWalletId, destinationWalletId, amount, note) => {
        if (sourceWalletId === destinationWalletId) throw new Error("Choose two different wallets");
        if (!get().wallets.some((wallet) => wallet.id === sourceWalletId) || !get().wallets.some((wallet) => wallet.id === destinationWalletId)) {
          throw new Error("Wallet not found");
        }
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Transfer amount must be greater than zero");
        if (get().getWalletBalance(sourceWalletId) < amount) throw new Error("Insufficient wallet balance");
        const now = nowIso();
        const source = get().wallets.find((wallet) => wallet.id === sourceWalletId)!;
        const destination = get().wallets.find((wallet) => wallet.id === destinationWalletId)!;
        const record: WalletRecord = {
          id: generateId(),
          walletId: sourceWalletId,
          destinationWalletId,
          date: toLocalDateString(new Date(now)),
          time: new Date(now).toTimeString().slice(0, 8),
          description: `Transfer to ${destination.name}`,
          category: "Transfer",
          amount,
          type: "transfer",
          note,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ records: [...s.records, record] }));
        pushActivity({
          type: "wallet",
          title: "Money transferred",
          detail: `${source.name} → ${destination.name} ${formatPHP(amount)}`,
        });
      },
      getWalletBalance: (walletId) => walletBalances(get().wallets, get().records).get(walletId) ?? 0,
      getTotalBalance: () => {
        const balances = walletBalances(get().wallets, get().records);
        return fromCents(Array.from(balances.values()).reduce((sum, amount) => sum + toCents(amount), 0));
      },
      getWalletTransactions: (walletId) => get().records.filter((record) =>
        !isTrackerRecord(record) &&
        (record.walletId === walletId || (record.type === "transfer" && record.destinationWalletId === walletId))
      ),
      getTransfers: () => get().records.filter((record) => record.type === "transfer"),
    }),
    {
      name: storeName,
      partialize: (state) => ({
        wallets: state.wallets,
        records: state.records,
        startingBalance: state.startingBalance,
        budgets: state.budgets,
      }),
    }
  )
);

/** Only confirm a form after its own encrypted write succeeds. */
export async function saveWalletChange<T>(change: (wallet: WalletState) => T): Promise<T> {
  const session = getVaultKey();
  if (!session || !isStoreHydrated(storeName)) throw new Error("Unlock the vault again before saving.");
  const before = useWalletStore.getState();
  const result = change(before);
  const after = useWalletStore.getState();
  const write = pendingStoreWrite(storeName);
  try {
    if (!write) throw new Error("Wallet write not started");
    await write;
  } catch {
    if (getVaultKey() === session && useWalletStore.getState() === after) {
      useWalletStore.setState(before);
      // Finish the rollback before accepting a retry, even when storage is still full.
      const rollback = pendingStoreWrite(storeName);
      if (rollback) await Promise.allSettled([rollback]);
    }
    throw new Error("Could not save. Check available storage and try again.");
  }
  return result;
}
