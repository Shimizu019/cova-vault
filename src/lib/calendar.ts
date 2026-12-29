import type { CalendarReminder, Task } from './types';
import { toLocalDateString } from './utils';

// Calendar dates are local wall dates. A bare YYYY-MM-DD passed to Date is UTC.
export function localDay(date: string) {
  return new Date(date + 'T12:00:00');
}

export function isCalendarDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && toLocalDateString(localDay(value)) === value;
}

export function taskDate(task: Task) {
  return task.dueDate?.split('T')[0] ?? '';
}

export function addDays(day: Date, amount: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + amount, 12);
}

export function addMonths(day: Date, amount: number) {
  const last = new Date(day.getFullYear(), day.getMonth() + amount + 1, 0, 12);
  last.setDate(Math.min(last.getDate(), day.getDate()));
  return last;
}

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function hasTimeRange(task: Task): task is Task & { startTime: string; endTime: string } {
  return validTimeRange(task);
}

export function validTimeRange(task: Pick<Task, 'startTime' | 'endTime'>) {
  return typeof task.startTime === 'string' && typeof task.endTime === 'string'
    && timePattern.test(task.startTime) && timePattern.test(task.endTime)
    && task.endTime > task.startTime;
}

export function timeLabel(time: string) {
  const [hour, minutes] = time.split(':');
  return `${Number(hour) % 12 || 12}:${minutes} ${Number(hour) >= 12 ? 'PM' : 'AM'}`;
}

export function taskTime(task: Task) {
  return hasTimeRange(task) ? timeLabel(task.startTime) + ' – ' + timeLabel(task.endTime) : 'All day';
}

export function isReminderList(value: unknown): value is CalendarReminder[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || typeof item.title !== 'string' || !item.title.trim() || !isCalendarDate(item.date)
      || typeof item.createdAt !== 'string' || typeof item.updatedAt !== 'string') return false;
    ids.add(item.id);
  }
  return true;
}

export interface Agenda {
  tasks: Task[];
  reminders: CalendarReminder[];
}

export function groupByDay(tasks: Task[], reminders: CalendarReminder[]) {
  const days = new Map<string, Agenda>();
  function day(key: string) {
    let entries = days.get(key);
    if (!entries) {
      entries = { tasks: [], reminders: [] };
      days.set(key, entries);
    }
    return entries;
  }

  for (const task of tasks) {
    const key = taskDate(task);
    if (key) day(key).tasks.push(task);
  }
  for (const reminder of reminders) day(reminder.date).reminders.push(reminder);
  for (const entries of days.values()) {
    entries.tasks.sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.title.localeCompare(b.title));
    entries.reminders.sort((a, b) => a.title.localeCompare(b.title));
  }
  return days;
}
