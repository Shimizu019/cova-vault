import { validTimeRange, isReminderList } from '../calendar';
import { clearWidgetSnapshot } from '../export/widgetSnapshot';
import { replaceVaultRecords } from '../storage/vaultTransaction';
import { useSettingsStore, useTaskStore } from '../store';
import { encryptPayload, PERSISTED_STORE_KEYS, setVaultKey } from './vaultStorage';

type Row = Record<string, unknown>;

function object(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function strings(row: Row, fields: string[]) {
  return fields.every(field => typeof row[field] === 'string');
}

function rows(value: unknown, fields: string[], check?: (row: Row) => boolean) {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (!object(item) || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
        !strings(item, fields) || (check && !check(item))) return false;
    ids.add(item.id);
  }
  return true;
}

function validTask(task: Row) {
  const { startTime, endTime, dueDate, description } = task;
  if ((dueDate != null && typeof dueDate !== 'string') ||
      (description != null && typeof description !== 'string')) return false;
  if (startTime == null && endTime == null) return true;
  return !!dueDate && typeof startTime === 'string' && typeof endTime === 'string' &&
    validTimeRange({ startTime, endTime });
}

// Validate the whole decrypted document before preparing any store writes.
// Only explicitly selected fields may replace data on this installation.
function restoredStores(data: unknown, legacy: boolean): Record<string, object> {
  if (!object(data)) throw new Error('Invalid backup.');
  const { credentials, folders, notes, noteFolders, tasks, taskFolders, activities,
    savings, wallet, settings, user } = data;
  const reminders = legacy && data.reminders === undefined
    ? useTaskStore.getState().reminders : data.reminders;

  if (!rows(credentials, ['name', 'username', 'password', 'website'], item =>
        Array.isArray(item.tags) && item.tags.every(tag => typeof tag === 'string')) ||
      ![folders, noteFolders, taskFolders].every(list => rows(list, ['name'])) ||
      !rows(notes, ['title', 'content']) || !isReminderList(reminders) ||
      !rows(tasks, ['title', 'priority', 'status'], validTask) ||
      !rows(activities, ['type', 'title', 'detail', 'timestamp']) ||
      !rows(savings, ['name'], item => Number.isFinite(item.current) && Number.isFinite(item.target)) ||
      !object(wallet) || !Number.isFinite(wallet.startingBalance) ||
      !rows(wallet.wallets, ['name', 'type', 'currency']) ||
      !rows(wallet.records, ['date', 'type', 'description', 'category'], row => Number.isFinite(row.amount)) ||
      !rows(wallet.budgets, ['category'], item => Number.isFinite(item.limit)) ||
      !object(settings) || !object(user) ||
      !strings(user, ['id', 'name', 'displayName', 'email', 'avatarInitial', 'createdAt'])) {
    throw new Error('Incomplete backup.');
  }

  // Keep this device's lock, clipboard, permission and backup history settings.
  const preferences = { ...useSettingsStore.getState().settings, widgetEnabled: false };
  const { theme, accentColor, fontSize, layoutDensity } = settings;
  if (theme === 'light' || theme === 'dark') preferences.theme = theme;
  if (accentColor === 'violet' || accentColor === 'blue' || accentColor === 'green' ||
      accentColor === 'orange' || accentColor === 'pink' || accentColor === 'red') preferences.accentColor = accentColor;
  if (fontSize === 'small' || fontSize === 'medium' || fontSize === 'large') preferences.fontSize = fontSize;
  if (layoutDensity === 'compact' || layoutDensity === 'comfortable' || layoutDensity === 'spacious') {
    preferences.layoutDensity = layoutDensity;
  }
  const { id, name, displayName, email, avatarInitial, createdAt, avatarUrl } = user;
  const avatar = typeof avatarUrl === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(avatarUrl)
    ? avatarUrl : undefined;
  const { wallets, records, startingBalance, budgets } = wallet;
  return {
    'cova-credential-store': { credentials, folders },
    'cova-note-store': { notes, folders: noteFolders },
    'cova-task-store': { tasks, reminders, folders: taskFolders },
    'cova-wallet-store': { wallets, records, startingBalance, budgets },
    'cova-savings-store': { goals: savings },
    'cova-activity-store': { activities },
    'cova-settings-store': {
      settings: preferences, user: { id, name, displayName, email, avatarInitial, createdAt, avatarUrl: avatar },
    },
  };
}

export async function restoreBackup(data: unknown, legacy: boolean) {
  const states = restoredStores(data, legacy);
  await replaceVaultRecords(async () => {
    const encrypted = new Map<string, string>();
    for (const key of PERSISTED_STORE_KEYS) {
      if (!states[key]) throw new Error('Missing backup data.');
      encrypted.set(key, await encryptPayload(JSON.stringify({ state: states[key], version: 0 })));
    }
    return { encrypted, beforeWrite: clearWidgetSnapshot };
  });
  setVaultKey(null);
}
