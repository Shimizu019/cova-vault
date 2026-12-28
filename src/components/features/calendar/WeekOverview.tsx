import { Clock } from 'lucide-react';
import { hasTimeRange, taskTime, type Agenda } from '@lib/calendar';
import { cn, toLocalDateString } from '@lib/utils';

interface WeekOverviewProps {
  selected: Date;
  days: { date: Date; key: string; entries?: Agenda }[];
  onSelect: (date: Date) => void;
}

function minutes(time: string) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

// Group overlapping blocks into separate columns. Tasks are sorted by start time.
function dayColumns(agenda?: Agenda) {
  const timed = (agenda?.tasks ?? []).filter(hasTimeRange);
  let lanes: number[] = [];
  const blocks = timed.map((task) => {
    const start = minutes(task.startTime);
    const end = minutes(task.endTime);
    // A later, non-overlapping block can use the full width again.
    if (lanes.every((until) => until <= start)) lanes = [];
    const available = lanes.findIndex((until) => until <= start);
    const lane = available === -1 ? lanes.length : available;
    lanes[lane] = end;
    return { task, start, end, lane, lanes };
  });
  const allDay = (agenda?.reminders.length ?? 0) + (agenda?.tasks.length ?? 0) - blocks.length;
  return { blocks, allDay };
}

export function WeekOverview({ selected, days, onSelect }: WeekOverviewProps) {
  const today = toLocalDateString(new Date());
  const selectedKey = toLocalDateString(selected);
  const week = days.map(({ key, date, entries }) => ({ key, date, ...dayColumns(entries) }));

  const timed = week.flatMap((day) => day.blocks);
  const hasAllDay = week.some((day) => day.allDay > 0);
  const firstHour = timed.reduce((hour, block) => Math.min(hour, Math.floor(block.start / 60)), 9);
  const lastHour = timed.reduce((hour, block) => Math.max(hour, Math.ceil(block.end / 60)), 18);
  const duration = (lastHour - firstHour) * 60;
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);

  return (
    <div className="card overflow-hidden">
      <div role="group" aria-label="Week overview" className={cn('grid', timed.length || hasAllDay
        ? 'grid-cols-[2.75rem_repeat(7,minmax(0,1fr))]' : 'grid-cols-7')}>
        {(timed.length > 0 || hasAllDay) && (
          <div className="text-center text-[10px] text-cova-textSecondary" aria-hidden="true">
            <div className="h-16 flex items-center justify-center"><Clock size={14} /></div>
            {hasAllDay && <div className="h-9 border-t border-cova-border flex items-center justify-center">All day</div>}
            {timed.length > 0 && hours.map((hour) => (
              <div key={hour} className="h-7 sm:h-10 border-t border-cova-border pt-0.5">
                {hour % 12 || 12}{hour < 12 ? ' am' : ' pm'}
              </div>
            ))}
          </div>
        )}
        {week.map(({ key, date, allDay, blocks }) => {
          const active = key === selectedKey;
          const count = blocks.length + allDay;
          return (
            <button key={key} type="button" onClick={() => onSelect(date)}
              aria-label={date.toLocaleDateString('en-US', { dateStyle: 'long' }) + ', ' + count + (count === 1 ? ' item' : ' items')}
              aria-pressed={active} aria-current={key === today ? 'date' : undefined}
              className={cn('flex flex-col min-w-0 border-l first:border-l-0 border-cova-border focus-visible:ring-inset focus-visible:ring-offset-0',
                active ? 'bg-cova-primary/10' : 'hover:bg-cova-surfaceHover')}>
              <span className="h-16 w-full flex flex-col items-center justify-center gap-1">
                <span className="text-[10px] sm:text-xs uppercase text-cova-textSecondary">{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <span className={cn('w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold',
                  active ? 'bg-cova-primary text-white' : key === today ? 'ring-1 ring-cova-primary' : '')}>{date.getDate()}</span>
              </span>
              {hasAllDay && (
                <span className="h-9 w-full flex items-center justify-center border-t border-cova-border">
                  {allDay > 0 && <span className="text-xs font-medium bg-cova-primaryLight text-cova-text px-1.5 rounded">{allDay}</span>}
                </span>
              )}
              {timed.length > 0 && (
                <span className="relative block w-full" aria-hidden="true">
                  {hours.map((hour) => <span key={hour} className="block h-7 sm:h-10 border-t border-cova-border" />)}
                  {blocks.map(({ task, start, end, lane, lanes }) => (
                    <span key={task.id} title={task.title + ' · ' + taskTime(task)}
                      className={cn('absolute min-h-[2px] overflow-hidden rounded-sm border-l-2 text-left',
                        task.status === 'done' ? 'border-cova-success bg-cova-success/20 line-through' :
                          task.status === 'in_progress' ? 'border-cova-warning bg-cova-warning/20' : 'border-cova-primaryHover bg-cova-primary/25')}
                      style={{
                        top: ((start - firstHour * 60) / duration) * 100 + '%',
                        height: ((end - start) / duration) * 100 + '%',
                        left: (lane / lanes.length) * 100 + '%',
                        width: (100 / lanes.length) + '%',
                      }}>
                      {end - start >= 30 && <span className="hidden sm:block px-1 truncate text-xs text-cova-text">{task.title}</span>}
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
