import { useState, type FormEvent } from 'react';
import { Button } from '@components/ui/Button';
import { Input, Label } from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { hasTimeRange, isCalendarDate, localDay } from '@lib/calendar';
import { toLocalDateString } from '@lib/utils';
import { useTaskStore } from '@store';
import type { EntryDraft } from './useAgenda';

interface EntryEditorProps {
  draft: EntryDraft;
  date: Date;
  onSaved: (date: Date) => void;
  onClose: () => void;
}

export function EntryEditor({ draft, date, onSaved, onClose }: EntryEditorProps) {
  const isReminder = draft.kind === 'reminder';
  const task = draft.kind === 'block' ? draft.entry : undefined;
  const editing = Boolean(draft.entry);
  const [title, setTitle] = useState(draft.entry?.title ?? '');
  const [day, setDay] = useState(toLocalDateString(date));
  const [allDay, setAllDay] = useState(!!task && !hasTimeRange(task));
  const [start, setStart] = useState(task?.startTime ?? '09:00');
  const [end, setEnd] = useState(task?.endTime ?? '10:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsTime = !isReminder && !allDay;
  const invalidTime = needsTime && !!start && !!end && end <= start;
  const heading = isReminder
    ? editing ? 'Edit reminder' : 'New reminder'
    : editing ? 'Edit schedule block' : 'New schedule block';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim()) return setError('Enter a title.');
    if (!isCalendarDate(day)) return setError('Choose a valid date.');
    if (needsTime && (!start || !end)) return setError('Choose both a start and end time.');
    if (invalidTime) return;

    setBusy(true);
    setError('');
    try {
      const { saveReminder, saveBlock } = useTaskStore.getState();
      if (isReminder) {
        await saveReminder({ title: title.trim(), date: day }, draft.entry?.id);
      } else {
        await saveBlock({
          title: title.trim(), dueDate: day,
          startTime: allDay ? undefined : start, endTime: allDay ? undefined : end,
        }, task?.id);
      }
      onSaved(localDay(day));
      onClose();
    } catch {
      setError('Could not save this entry. Check available space and try again.');
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={heading} footer={
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Button variant="secondary" disabled={busy} onClick={onClose} className="min-h-12 flex-1 sm:flex-none">Cancel</Button>
        <Button form="calendar-entry" type="submit" className="min-h-12 grow sm:grow-0"
          disabled={busy || invalidTime || !title.trim()} aria-busy={busy}>
          {busy ? 'Saving…' : editing ? 'Save changes' : isReminder ? 'Add reminder' : 'Create block'}
        </Button>
      </div>
    }>
      <form id="calendar-entry" className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-cova-textSecondary">
          {isReminder ? 'Appears on Calendar and Schedule only.' : 'This task also appears in Tasks and Calendar.'}
        </p>
        <div>
          <Label htmlFor="entry-title">Title</Label>
          <Input id="entry-title" required data-initial-focus maxLength={isReminder ? 120 : undefined} value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={isReminder ? 'What do you want to remember?' : 'What are you planning?'} />
        </div>
        <div>
          <Label htmlFor="entry-date">Date</Label>
          <Input id="entry-date" type="date" required min="1000-01-01" max="9999-12-31" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        {task && (
          <label className="flex gap-3 min-h-12 items-center text-sm cursor-pointer">
            <input type="checkbox" className="w-5 h-5 accent-cova-primary" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            All day
          </label>
        )}
        {needsTime && (
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <Label htmlFor="entry-start">Start time</Label>
              <Input id="entry-start" type="time" className="min-w-0 px-2" required value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="entry-end">End time</Label>
              <Input id="entry-end" type="time" className="min-w-0 px-2" required value={end} onChange={(e) => setEnd(e.target.value)}
                error={invalidTime ? 'Invalid range' : undefined} aria-invalid={invalidTime} aria-describedby={invalidTime ? 'time-error' : undefined} />
            </div>
            {invalidTime && <p id="time-error" role="alert" className="col-span-2 text-sm text-cova-danger">End time must be later than start time.</p>}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-cova-danger">{error}</p>}
      </form>
    </Modal>
  );
}
