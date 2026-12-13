import type { ComponentType, ElementType } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@lib/utils';

interface MetricCardProps {
  label: string;
  value: string | number;
  icon: ComponentType<{ className?: string }>;
  color: 'credentials' | 'notes' | 'tasks' | 'wallet';
  /** Optional route — when set, the card is a tappable shortcut link. */
  to?: string;
}

const colorClasses: Record<MetricCardProps['color'], { bg: string; icon: string }> = {
  credentials: { bg: 'bg-cova-danger/10', icon: 'text-cova-credentials' },
  notes: { bg: 'bg-cova-success/10', icon: 'text-cova-notes' },
  tasks: { bg: 'bg-cova-tasks/10', icon: 'text-cova-tasks' },
  wallet: { bg: 'bg-cova-success/10', icon: 'text-cova-success' },
};

export function MetricCard({ label, value, icon: Icon, color, to }: MetricCardProps) {
  const colors = colorClasses[color];

  const Card: ElementType = to ? Link : 'div';

  return (
    <Card
      {...(to ? { to } : {})}
      className={cn(
        'card p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4 cursor-pointer',
        to && 'hover:bg-cova-surfaceHover active:bg-cova-surfaceActive transition-colors'
      )}
    >
      <div className={cn('w-9 h-9 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0', colors.bg)}>
        <Icon className={cn('w-5 h-5', colors.icon)} aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] sm:text-xs text-cova-textMuted font-medium uppercase tracking-wider truncate">{label}</p>
        <p className="text-lg sm:text-xl font-bold text-cova-text mt-1 truncate">{value}</p>
      </div>
    </Card>
  );
}