import { useState, type Ref } from 'react';
import { Check, Pencil, StickyNote, Trash2 } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { ConfirmDialog } from '@components/ui/ConfirmDialog';
import { taskTime, type Agenda } from '@lib/calendar';
import { useTaskStore } from '@store';
import { cn } from '@lib/utils';
import type { CalendarReminder, Task } from '@lib/types';
import type { EntryDraft } from './useAgenda';

interface DayPreviewProps {
  ref: Ref<HTMLElement>;
  date: Date;
  day?: Agenda;
  onEdit: (draft: EntryDraft) => void;
}

const statusLabel = { todo: 'To do', in_progress: 'In progress', done: 'Completed' };

export function DayPreview({ ref, date, day, onEdit }: DayPreviewProps) {
  const setCompleted = useTaskStore((s) => s.setCompleted);
  const deleteReminder = useTaskStore((s) => s.deleteReminder);
  const [deleting, setDeleting] = useState<CalendarReminder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const heading = date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  async function change(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError('Could not save your change. Check your available storage and try again.');
    } finally {
      setBusy(false);
    }
  }

  function toggle(task: Task) {
    return change(() => setCompleted(task.id, task.status !== 'done'));
  }

  return (
    <section ref={ref} aria-label="Selected day" className="card">
      <div className="min-h-14 flex flex-wrap items-center justify-between gap-x-2 px-4 py-1">
        <h2 aria-live="polite" className="text-base font-semibold text-cova-text">{heading}</h2>
      </div>
      {error && <p className="px-4 pb-2 text-sm text-cova-danger" role="alert">{error}</p>}
      {!day && (
        <p className="px-4 py-5 text-sm text-cova-textSecondary border-t border-cova-border">No tasks or reminders for this day.</p>
      )}
      {day?.reminders.map((reminder) => (
        <div key={reminder.id} className="cal-entry flex items-center gap-1 pr-1 pl-4 border-t border-cova-border">
          <button type="button" className="min-w-0 flex-1 flex items-center gap-3 py-3 text-left" aria-label={'Edit reminder ' + reminder.title}
            onClick={() => onEdit({ kind: 'reminder', entry: reminder })}>
            <StickyNote className="shrink-0 text-cova-primaryHover" size={18} aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className="block text-base font-medium text-cova-text [overflow-wrap:anywhere]">{reminder.title}</span>
              <span className="block text-xs text-cova-textSecondary mt-1">Reminder</span>
            </span>
            <Pencil size={15} className="text-cova-textSecondary shrink-0" aria-hidden="true" />
          </button>
          <Button variant="ghost" size="icon" className="cal-delete min-h-12 w-12 shrink-0 hover:text-cova-danger"
            aria-label={'Delete reminder ' + reminder.title} onClick={() => setDeleting(reminder)} disabled={busy}>
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        </div>
      ))}
      {day?.tasks.map((task) => {
        const done = task.status === 'done';
        return (
          <div key={task.id} className="cal-entry flex items-center pr-4 border-t border-cova-border">
            <button type="button" className="h-12 w-12 flex items-center justify-center shrink-0" disabled={busy}
              aria-label={(done ? 'Reopen ' : 'Complete ') + task.title} onClick={() => toggle(task)}>
              <span className={cn('w-5 h-5 rounded-sm border-2 flex items-center justify-center',
                done ? 'bg-cova-success border-cova-success text-cova-bg' : 'border-cova-textMuted')}>
                {done && <Check size={15} aria-hidden="true" />}
              </span>
            </button>
            <button type="button" className="cal-edit-task flex items-center flex-1 min-w-0 py-3 gap-2 text-left" aria-label={'Edit task ' + task.title}
              onClick={() => onEdit({ kind: 'block', entry: task })}>
              <span className="flex-1 min-w-0">
                <span className={cn('block text-base font-medium [overflow-wrap:anywhere]', done ? 'line-through text-cova-textSecondary' : 'text-cova-text')}>{task.title}</span>
                <span className="block text-xs text-cova-textSecondary mt-1">{taskTime(task)} · {statusLabel[task.status]}</span>
              </span>
              <Pencil size={15} className="text-cova-textSecondary shrink-0" aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {deleting && (
        <ConfirmDialog isOpen title="Delete reminder?" message="This will remove the reminder from both Calendar and Schedule."
          confirmLabel="Delete" onConfirm={() => change(() => deleteReminder(deleting.id))} onClose={() => setDeleting(null)} />
      )}
    </section>
  );
}
