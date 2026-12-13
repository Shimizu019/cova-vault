import { registerPlugin } from '@capacitor/core';
import { useTaskStore, useWalletStore, useSavingsStore, useSettingsStore } from '@store';
import { formatPHP } from '@lib/utils';

/**
 * Plain, non-sensitive summary the Android home-screen widget displays:
 * wallet total, open task count, next task, and savings progress.
 *
 * Privacy note: the widget never sees credentials, notes, or passwords. It
 * only receives these totals. The values are published while the vault is
 * unlocked; after the vault auto-locks, the numbers stay on the home screen
 * until the next unlock — the same trade-off widgets make everywhere. Users
 * who object can turn the widget off in onboarding or Settings.
 */

export interface CovaWidgetSnapshot {
  balanceLabel: string;
  openTasks: number;
  nextTaskTitle: string;
  savingsLabel: string;
  savingsPercent: number;
  updatedAt: string;
}

interface CovaWidgetPlugin {
  /** Push the latest snapshot to the Android widget provider. */
  updateSnapshot(options: CovaWidgetSnapshot): Promise<void>;
  /** Clear any pushed snapshot (widget shows its placeholder again). */
  clearSnapshot(): Promise<void>;
}

const CovaWidget = registerPlugin<CovaWidgetPlugin>('CovaWidget');

export function getWidgetSnapshot(): CovaWidgetSnapshot {
  const balance = useWalletStore.getState().getBalance();
  const openTasks = useTaskStore.getState().getOpenTasks();
  const goals = useSavingsStore.getState().goals;

  const nextTask = [...openTasks]
    .filter((t) => t.status !== 'done')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))[0];

  const totalCurrent = goals.reduce((s, g) => s + g.current, 0);
  const totalTarget = goals.reduce((s, g) => s + g.target, 0);
  const savingsPercent = totalTarget > 0 ? Math.round((totalCurrent / totalTarget) * 100) : 0;

  return {
    balanceLabel: formatPHP(balance),
    openTasks: openTasks.length,
    nextTaskTitle: nextTask ? nextTask.title : 'No upcoming tasks',
    savingsLabel:
      goals.length > 0
        ? `${formatPHP(totalCurrent)} of ${formatPHP(totalTarget)} (${savingsPercent}%)`
        : 'No savings goals yet',
    savingsPercent,
    updatedAt: new Date().toISOString(),
  };
}

/** Push the current snapshot to the Android widget (no-op if disabled/unavailable). Errors are swallowed — the widget is best-effort. */
export async function publishWidgetSnapshot(): Promise<void> {
  try {
    if (!useSettingsStore.getState().settings.widgetEnabled) return;
    await CovaWidget.updateSnapshot(getWidgetSnapshot());
  } catch {
    // No native widget (web) or no widget placed — nothing to do.
  }
}

/** Clear the widget's numbers (called when the user turns the widget off). */
export async function clearWidgetSnapshot(): Promise<void> {
  try {
    await CovaWidget.clearSnapshot();
  } catch {
    // ignore
  }
}

let started = false;
let lastKey = '';

/**
 * Subscribe to the wallet/task/savings stores and re-publish the snapshot
 * whenever the displayed numbers change. Call once after unlock (after
 * hydration) — subscriptions stay active for the session; publishing is
 * gated on `widgetEnabled`, so turning the widget off stops updates.
 */
export function startWidgetSync(): void {
  if (started) return;
  started = true;

  const sync = () => {
    if (!useSettingsStore.getState().settings.widgetEnabled) return;
    const snap = getWidgetSnapshot();
    const key = [snap.balanceLabel, snap.openTasks, snap.nextTaskTitle, snap.savingsLabel].join('|');
    if (key === lastKey) return;
    lastKey = key;
    void publishWidgetSnapshot();
  };

  useWalletStore.subscribe(sync);
  useTaskStore.subscribe(sync);
  useSavingsStore.subscribe(sync);
  sync();
}
