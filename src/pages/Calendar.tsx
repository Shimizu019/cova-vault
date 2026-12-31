import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { AddButton } from '@components/ui/AddButton';
import { DayPreview } from '@features/calendar/DayPreview';
import { EntryEditor } from '@features/calendar/EntryEditor';
import { useAgenda } from '@features/calendar/useAgenda';
import { addDays, addMonths } from '@lib/calendar';
import { cn, toLocalDateString } from '@lib/utils';
import '@features/calendar/calendar.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' });
const weekday = (date: Date) => (date.getDay() + 6) % 7;
const inRange = (date: Date) => date.getFullYear() >= 1000 && date.getFullYear() <= 9999;
const priorityBorder = {
  low: 'border-cova-success',
  medium: 'border-cova-warning',
  high: 'border-cova-danger',
};

export function Calendar() {
  const { days, day, selected, select, draft, edit, preview } = useAgenda('reminder');
  const [direction, setDirection] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const focusDate = useRef(false);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const today = toLocalDateString(new Date());
  const selectedKey = toLocalDateString(selected);
  const first = new Date(selected.getFullYear(), selected.getMonth(), 1, 12);
  const gridStart = addDays(first, -weekday(first));
  const activeIndex = weekday(first) + selected.getDate() - 1;
  const previous = addMonths(selected, -1);
  const next = addMonths(selected, 1);

  function choose(date: Date, focus = false) {
    if (!inRange(date)) return;
    const key = toLocalDateString(date);
    if (key === selectedKey) return;
    focusDate.current = focus;
    if (key.slice(0, 7) !== selectedKey.slice(0, 7)) setDirection(key > selectedKey ? 1 : -1);
    select(date);
  }

  useLayoutEffect(() => {
    if (focusDate.current) {
      const button = grid.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest' });
      focusDate.current = false;
    }
  }, [selectedKey]);

  function moveFocus(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const shifts: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -weekday(selected), End: 6 - weekday(selected),
    };
    const months = event.key === 'PageUp' ? -1 : event.key === 'PageDown' ? 1 : 0;
    if (!months && !Object.hasOwn(shifts, event.key)) return;
    event.preventDefault();
    choose(months ? addMonths(selected, months * (event.shiftKey ? 12 : 1)) : addDays(selected, shifts[event.key]), true);
  }

  return (
    <div className="calendar-screen">
      <header className="cal-intro">
        <h1><CalendarDays size={22} aria-hidden="true" />Calendar</h1>
        <button type="button" className="cal-today" onClick={() => choose(new Date())}><span>Today</span></button>
        <AddButton label="New reminder" onClick={() => edit({ kind: 'reminder' })} className="min-h-12" />
      </header>
      <section className="cal-card" aria-labelledby="cal-caption">
        <div className="cal-month">
          <button type="button" aria-label="Previous month" disabled={!inRange(previous)} onClick={() => choose(previous)}>
            <span><ChevronLeft size={19} aria-hidden="true" /></span>
          </button>
          <h2 id="cal-caption" aria-live="polite" aria-atomic="true">{monthLabel.format(selected)}</h2>
          <button type="button" aria-label="Next month" disabled={!inRange(next)} onClick={() => choose(next)}>
            <span><ChevronRight size={19} aria-hidden="true" /></span>
          </button>
        </div>
        <div className="cal-swipe" ref={grid} onKeyDown={moveFocus}
          onPointerDown={event => {
            if (!event.isPrimary) return;
            swiped.current = false;
            start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerCancel={() => { start.current = null; }}
          onPointerUp={event => {
            const point = start.current;
            start.current = null;
            if (point?.id !== event.pointerId) return;
            const dx = event.clientX - point.x;
            if (Math.abs(dx) < 44 || Math.abs(dx) < 1.5 * Math.abs(event.clientY - point.y)) return;
            swiped.current = true;
            choose(dx > 0 ? previous : next);
          }}
        >
          <div className="cal-week" aria-hidden="true">{DAYS.map(name => <span key={name}>{name}</span>)}</div>
          <div key={selectedKey.slice(0, 7)} className="cal-grid" role="group" aria-label="Dates" data-direction={direction}>
            <div className="cal-active" aria-hidden="true" style={{
              transform: 'translate(' + activeIndex % 7 * 100 + '%, ' + Math.floor(activeIndex / 7) * 100 + '%)',
            }} />
            {Array.from({ length: 42 }, (_, index) => {
              const date = addDays(gridStart, index);
              const key = toLocalDateString(date);
              const entries = days.get(key);
              const active = index === activeIndex;
              const count = (entries?.tasks.length ?? 0) + (entries?.reminders.length ?? 0);
              return (
                <button key={key} type="button" className="cal-date" data-date={key}
                  data-adjacent={date.getMonth() !== selected.getMonth()} disabled={!inRange(date)}
                  tabIndex={active ? 0 : -1} aria-pressed={active} aria-current={key === today ? 'date' : undefined}
                  aria-label={dateLabel.format(date) + (count ? ', ' + count + (count === 1 ? ' item' : ' items') : '')}
                  onClick={event => {
                    if (!event.detail || !swiped.current) choose(date, event.detail === 0);
                  }}>
                  <span className="cal-number">{date.getDate()}</span>
                  {entries && !active && (
                    <span className="cal-dots" aria-hidden="true">
                      {entries.tasks.length > 0 && <i className="cal-task-mark" />}
                      {entries.reminders.length > 0 && <i className="cal-reminder-mark" />}
                    </span>
                  )}
                  {entries && (
                    <span className="hidden md:block w-full min-w-0 text-left space-y-1 text-xs">
                      {[...entries.reminders, ...entries.tasks].slice(0, 3).map(entry => (
                        <span key={entry.id} className={cn('block truncate pl-1 border-l-2 text-cova-text',
                          'priority' in entry ? priorityBorder[entry.priority] : 'border-cova-primaryHover',
                          'status' in entry && entry.status === 'done' && 'line-through')}>
                          {entry.title}
                        </span>
                      ))}
                      {count > 3 && <span className="block text-cova-textSecondary">+{count - 3} more</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      <div className="cal-agenda" key={selectedKey}>
        <DayPreview ref={preview} date={selected} day={day} onEdit={edit} />
      </div>
      {draft && <EntryEditor draft={draft} date={selected} onSaved={choose} onClose={() => edit(null)} />}
    </div>
  );
}
