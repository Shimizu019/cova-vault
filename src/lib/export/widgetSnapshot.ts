import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useTaskStore, useWalletStore, useSavingsStore, useSettingsStore } from '@store';
import { walletBalances } from '../store/walletStore';
import { unlockMethod } from '../crypto/vaultStorage';
import { formatPHP, toLocalDateString } from '../utils';
import { isCalendarDate, taskDate, taskTime } from '../calendar';
import type { AppSettings, WidgetView } from '../types';

export interface WidgetOptions {
  ids: number[];
  canPin: boolean;
}

interface CovaWidgetPlugin {
  getWidgets(): Promise<WidgetOptions>;
  pinWidget(): Promise<void>;
  updateSnapshot(options: NonNullable<ReturnType<typeof getWidgetSnapshot>>): Promise<void>;
  clearSnapshot(): Promise<void>;
  addListener(event: 'widgetsResumed', listener: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'widgetOpen', listener: (target: { view: string; walletId?: string }) => void): Promise<PluginListenerHandle>;
}

export const CovaWidget = registerPlugin<CovaWidgetPlugin>('CovaWidget');

// Keep existing installations on their original summary until the user picks another view.
export function defaultWidgetView(settings: AppSettings): WidgetView {
  return settings.widgetView ?? (settings.widgetEnabled ? 'overview' : 'wallet');
}

function walletCards() {
  const { wallets, records } = useWalletStore.getState();
  const { user } = useSettingsStore.getState();
  const balances = walletBalances(wallets, records);
  return {
    owner: (user.displayName || user.name).slice(0, 80),
    cards: wallets.map(({ id, name, type, cardColor }) => ({
      id, name: name.slice(0, 100), type, color: cardColor ?? 'graphite',
      amount: formatPHP(balances.get(id) ?? 0),
    })),
  };
}

function spending(date: string) {
  // Use the same transaction origin and date keys as the Wallet Tracker page.
  const month = date.slice(0, 7);
  let daily = 0;
  let monthly = 0;
  for (const record of useWalletStore.getState().records) {
    if (record.source !== 'tracker' || record.type !== 'expense' || !record.date.startsWith(month)) continue;
    const cents = Math.round(record.amount * 100);
    monthly += cents;
    if (record.date === date) daily += cents;
  }
  return { date, day: formatPHP(daily / 100), month: formatPHP(monthly / 100) };
}

function nextTasks() {
  return useTaskStore.getState().getOpenTasks().sort((a, b) =>
    (taskDate(a) || '9999').localeCompare(taskDate(b) || '9999')
    || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
}

function tasks() {
  const open = nextTasks();
  return {
    count: open.length,
    rows: open.slice(0, 3).map(t => ({ title: t.title.slice(0, 120), date: taskDate(t) })),
  };
}

function schedule(today: string) {
  const { getOpenTasks, reminders } = useTaskStore.getState();
  const upcoming = [
    ...getOpenTasks().map(t => ({ date: taskDate(t), sort: t.startTime ?? '', time: taskTime(t), title: t.title })),
    ...reminders.map(r => ({ date: r.date, sort: '', time: 'Reminder', title: r.title })),
  ].filter(item => isCalendarDate(item.date) && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.sort.localeCompare(b.sort));
  return {
    rows: upcoming.slice(0, 2).map(({ date, time, title }) => ({ date, time, title: title.slice(0, 120) })),
  };
}

function calendar(today: string) {
  const { tasks, reminders } = useTaskStore.getState();
  const dates = [...tasks.map(taskDate), ...reminders.map(r => r.date)];
  // Only marked days are needed. No titles, descriptions or reminder contents.
  return { dates: [...new Set(dates.filter(d => d.slice(0, 7) === today.slice(0, 7) && isCalendarDate(d)))] };
}

function overview() {
  const open = nextTasks();
  const { goals } = useSavingsStore.getState();
  const current = goals.reduce((sum, g) => sum + g.current, 0);
  const target = goals.reduce((sum, g) => sum + g.target, 0);
  const percent = target > 0 ? Math.round((current / target) * 100) : 0;
  return {
    balanceLabel: formatPHP(useWalletStore.getState().getBalance()),
    openTasks: open.length,
    nextTaskTitle: open[0]?.title.slice(0, 120) ?? 'No upcoming tasks',
    savingsLabel: goals.length ? `${formatPHP(current)} of ${formatPHP(target)} (${percent}%)` : 'No savings goals yet',
    savingsPercent: percent,
  };
}

/** Publish only the fields the chosen widgets can display, never raw records. */
export function getWidgetSnapshot(ids: number[], now = new Date()) {
  if (!ids.length) return null;
  const { settings } = useSettingsStore.getState();
  const fallback = defaultWidgetView(settings);
  const views = Object.fromEntries(ids.map(id => [id, settings.widgetViews?.[id] ?? fallback]));
  const view = views[ids[0]] ?? fallback;
  const selected = new Set([view, ...Object.values(views)]);
  const today = toLocalDateString(now);
  return {
    view, views, today,
    wallet: selected.has('wallet') ? walletCards() : undefined,
    tracker: selected.has('tracker') ? spending(today) : undefined,
    tasks: selected.has('tasks') ? tasks() : undefined,
    schedule: selected.has('schedule') ? schedule(today) : undefined,
    calendar: selected.has('calendar') ? calendar(today) : undefined,
    overview: selected.has('overview') ? overview() : undefined,
  };
}

let started = false;
let generation = 0;

function enabled() {
  return unlockMethod() && useSettingsStore.getState().settings.widgetEnabled;
}

export async function publishWidgetSnapshot(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android' || !enabled()) return;
  const request = ++generation;
  const { ids } = await CovaWidget.getWidgets();
  if (request !== generation || !enabled()) return;
  const snapshot = getWidgetSnapshot(ids);
  if (snapshot) await CovaWidget.updateSnapshot(snapshot);
  else await CovaWidget.clearSnapshot();
}

export async function clearWidgetSnapshot(): Promise<void> {
  generation++;
  if (Capacitor.getPlatform() === 'android') await CovaWidget.clearSnapshot();
}

function sync() {
  if (!enabled()) return;
  void publishWidgetSnapshot().catch(() => {
    console.warn('Could not refresh widgets. Will retry when data changes or the vault reopens.');
  });
}

/** Called after hydration on each unlock. Settings changes explicitly publish or clear. */
export function startWidgetSync(): void {
  if (Capacitor.getPlatform() !== 'android') return;
  if (!started) {
    useWalletStore.subscribe(sync);
    useTaskStore.subscribe(sync);
    useSavingsStore.subscribe(sync);
    useSettingsStore.subscribe((state, previous) => {
      if (state.user !== previous.user) sync();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) sync();
    });
    started = true;
  }
  if (enabled()) sync();
  else void clearWidgetSnapshot().catch(() => {
    // Retry removing an obsolete snapshot on the next unlock.
    console.warn('Could not clear the home screen widget.');
  });
}
