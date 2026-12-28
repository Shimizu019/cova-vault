import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { addDays, addMonths } from '@lib/calendar';

interface DateNavigationProps {
  date: Date;
  period: 'month' | 'week' | 'day';
  onSelect: (day: Date) => void;
}

function periodTitle(date: Date, period: DateNavigationProps['period']) {
  if (period === 'month') return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  if (period === 'day') return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const start = addDays(date, -date.getDay());
  const end = addDays(start, 6);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(start, end);
}

export function DateNavigation({ date, period, onSelect }: DateNavigationProps) {
  const move = (step: number) => {
    onSelect(period === 'month' ? addMonths(date, step) : addDays(date, step * (period === 'week' ? 7 : 1)));
  };

  return (
    <div className="flex items-center justify-between gap-1">
      <span aria-live="polite" className="text-base font-semibold text-cova-text leading-snug text-balance">
        {periodTitle(date, period)}
      </span>
      <div className="flex items-center shrink-0">
        <Button variant="secondary" size="sm" className="min-h-11 px-3 mr-1" onClick={() => onSelect(new Date())}>Today</Button>
        <Button variant="ghost" size="icon" className="min-h-12 w-11" onClick={() => move(-1)} aria-label={'Previous ' + period}>
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" className="min-h-12 w-11" onClick={() => move(1)} aria-label={'Next ' + period}>
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
