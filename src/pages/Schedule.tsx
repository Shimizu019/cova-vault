import { useState } from 'react';
import { Clock, Plus } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { AddButton } from '@components/ui/AddButton';
import { DateNavigation } from '@features/calendar/DateNavigation';
import { DayPreview } from '@features/calendar/DayPreview';
import { EntryEditor } from '@features/calendar/EntryEditor';
import { WeekOverview } from '@features/calendar/WeekOverview';
import { useAgenda } from '@features/calendar/useAgenda';
import { addDays } from '@lib/calendar';
import { cn, toLocalDateString } from '@lib/utils';

export function Schedule() {
  const { days, day, selected, select, draft, edit, preview, showDay } = useAgenda('block');
  const [view, setView] = useState<'week' | 'day'>('week');

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(selected, index - selected.getDay());
    const key = toLocalDateString(date);
    return { date, key, entries: days.get(key) };
  });

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-cova-text flex items-center gap-2">
          <Clock size={20} className="text-cova-primary" aria-hidden="true" />
          Schedule
        </h1>
        <AddButton label="New block" onClick={() => edit({ kind: 'block' })} className="min-h-12" />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-cova-border bg-cova-surface p-1" role="group" aria-label="Schedule view">
          {(['week', 'day'] as const).map((period) => (
            <button type="button" key={period} aria-pressed={view === period} onClick={() => setView(period)}
              className={cn('px-4 min-h-11 rounded-md text-sm transition-colors',
                view === period ? 'bg-cova-primaryLight font-semibold text-cova-text' : 'text-cova-textSecondary hover:text-cova-text')}>
              {period === 'week' ? 'Week' : 'Day'}
            </button>
          ))}
        </div>
        <Button variant="ghost" className="min-h-12 px-2 text-cova-text" onClick={() => edit({ kind: 'reminder' })}>
          <Plus size={16} className="text-cova-primaryHover" aria-hidden="true" /> Add reminder
        </Button>
      </div>

      <DateNavigation date={selected} period={view} onSelect={select} />
      {view === 'week' && <WeekOverview selected={selected} days={week} onSelect={showDay} />}
      {view === 'week' && week.every(({ entries }) => !entries) ? (
        <section ref={preview} className="card p-8 text-center" aria-label="Selected day">
          <Clock className="w-14 h-14 mx-auto mb-4 text-cova-textMuted" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-cova-text mb-2">No schedules this week</h2>
          <p className="text-sm text-cova-textSecondary max-w-xs mx-auto">
            Select a day above, then add a time block or a reminder.
          </p>
        </section>
      ) : (
        <DayPreview ref={preview} date={selected} day={day} onEdit={edit} />
      )}
      {draft && <EntryEditor draft={draft} date={selected} onSaved={showDay} onClose={() => edit(null)} />}
    </div>
  );
}
