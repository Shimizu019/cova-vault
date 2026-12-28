import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTaskStore } from '@store';
import { useQuickAdd } from '@hooks/useQuickAdd';
import { groupByDay } from '@lib/calendar';
import type { CalendarReminder, Task } from '@lib/types';
import { toLocalDateString } from '@lib/utils';

export type EntryDraft =
  | { kind: 'reminder'; entry?: CalendarReminder }
  | { kind: 'block'; entry?: Task };

export function useAgenda(defaultKind: EntryDraft['kind']) {
  const quickAdd = useQuickAdd();
  const tasks = useTaskStore((state) => state.tasks);
  const reminders = useTaskStore((state) => state.reminders);
  const [selected, select] = useState(() => new Date());
  const [draft, edit] = useState<EntryDraft | null>(quickAdd ? { kind: defaultKind } : null);
  const days = useMemo(() => groupByDay(tasks, reminders), [tasks, reminders]);
  const day = days.get(toLocalDateString(selected));

  const preview = useRef<HTMLElement>(null);
  const revealDay = useRef(false);
  function showDay(date: Date) {
    revealDay.current = true;
    select(date);
  }

  // Only reveal details after a deliberate day selection or save. Keep the
  // controls in place when stepping through months and weeks.
  useLayoutEffect(() => {
    if (revealDay.current) {
      preview.current?.scrollIntoView({ block: 'nearest' });
      revealDay.current = false;
    }
  }, [selected]);

  return { days, day, selected, select, draft, edit, preview, showDay };
}
