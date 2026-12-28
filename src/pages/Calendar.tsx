import { CalendarDays } from 'lucide-react';
import { AddButton } from '@components/ui/AddButton';
import { DateNavigation } from '@features/calendar/DateNavigation';
import { DayPreview } from '@features/calendar/DayPreview';
import { EntryEditor } from '@features/calendar/EntryEditor';
import { useAgenda } from '@features/calendar/useAgenda';
import { cn, toLocalDateString } from '@lib/utils';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const priorityBorder = {
  low: 'border-cova-success',
  medium: 'border-cova-warning',
  high: 'border-cova-danger',
};

export function Calendar() {
  const { days, day, selected, select, draft, edit, preview, showDay } = useAgenda('reminder');
  const today = toLocalDateString(new Date());
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const offset = new Date(year, month, 1).getDay();
  const length = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((offset + length) / 7) * 7;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-3 sm:space-y-4">
      <header>
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <h1 className="text-xl font-bold text-cova-text flex items-center gap-2">
            <CalendarDays size={20} className="text-cova-primary" aria-hidden="true" />
            Calendar
          </h1>
          <AddButton label="New reminder" onClick={() => edit({ kind: 'reminder' })} className="min-h-12" />
        </div>
        <p className="text-sm text-cova-textSecondary mt-1">Tasks and reminders by date</p>
      </header>

      <DateNavigation date={selected} period="month" onSelect={select} />
      <div className="card overflow-hidden grid grid-cols-7">
        {DAYS.map((name) => (
          <div key={name} className="py-2.5 text-center text-[11px] sm:text-xs font-medium text-cova-textSecondary uppercase">{name}</div>
        ))}
        {Array.from({ length: cells }, (_, index) => {
          const number = index - offset + 1;
          const border = 'min-h-12 sm:min-h-24 border-t border-r last:border-r-0 border-cova-border';
          if (number < 1 || number > length) return <div key={index} className={cn(border, 'bg-cova-bg/30')} />;

          const date = new Date(year, month, number, 12);
          const key = toLocalDateString(date);
          const entries = days.get(key);
          const active = number === selected.getDate();
          const count = (entries?.tasks.length ?? 0) + (entries?.reminders.length ?? 0);
          const name = date.toLocaleDateString('en-US', { dateStyle: 'long' });
          return (
            <button
              key={key} type="button" aria-pressed={active} aria-current={key === today ? 'date' : undefined}
              aria-label={name + ', ' + count + (count === 1 ? ' item' : ' items')}
              onClick={() => showDay(date)}
              className={cn(border, 'flex flex-col items-center sm:items-start gap-1 p-1 sm:p-1.5 focus-visible:ring-inset focus-visible:ring-offset-0',
                active ? 'bg-cova-primary/10' : 'hover:bg-cova-surfaceHover')}
            >
              <span className={cn('inline-flex w-7 h-7 items-center justify-center rounded-full text-sm font-medium',
                active ? 'bg-cova-primary text-white' : key === today ? 'ring-1 ring-cova-primary text-cova-text' : 'text-cova-textSecondary')}>
                {number}
              </span>
              {entries && (
                <>
                  <span className="flex gap-1 sm:hidden" aria-hidden="true">
                    {entries.tasks.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-cova-tasks" />}
                    {entries.reminders.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-cova-primaryHover" />}
                  </span>
                  <span className="hidden sm:block w-full text-left space-y-1 text-xs">
                    {[...entries.reminders, ...entries.tasks].slice(0, 3).map((entry) => (
                      <span key={entry.id} className={cn('block truncate pl-1 border-l-2 text-cova-text',
                        'priority' in entry ? priorityBorder[entry.priority] : 'border-cova-primaryHover',
                        'status' in entry && entry.status === 'done' && 'line-through')}>
                        {entry.title}
                      </span>
                    ))}
                    {count > 3 && <span className="block text-cova-textSecondary">+{count - 3} more</span>}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <DayPreview ref={preview} date={selected} day={day} onEdit={edit} />
      {draft && <EntryEditor draft={draft} date={selected} onSaved={showDay} onClose={() => edit(null)} />}
    </div>
  );
}
