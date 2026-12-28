import { Plus, type LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { cn } from '@lib/utils';

interface AddAction {
  label: string;
  onClick: () => void;
}

export function FloatingAddButton({ label, onClick }: AddAction) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      className="mobile-add fixed z-20 flex items-center justify-center rounded-full bg-cova-primary text-white shadow dark:shadow-md hover:bg-cova-primaryHover active:brightness-90 motion-safe:transition-transform motion-safe:active:scale-95 md:hidden"
    >
      <Plus size={26} aria-hidden="true" />
    </button>
  );
}

interface AddButtonProps extends AddAction {
  desktopLabel?: string;
  desktopIcon?: LucideIcon;
  className?: string;
}

// Both layouts use the page's own creation handler and form.
export function AddButton({ label, onClick, desktopLabel, desktopIcon: Icon = Plus, className }: AddButtonProps) {
  return (
    <>
      <FloatingAddButton label={label} onClick={onClick} />
      <Button type="button" className={cn('hidden md:inline-flex', className)} onClick={onClick}>
        <Icon size={16} aria-hidden="true" /> {desktopLabel ?? label}
      </Button>
    </>
  );
}
