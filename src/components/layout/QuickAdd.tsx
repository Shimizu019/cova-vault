import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, ChevronRight, CircleCheck, Clock, FileText, KeyRound, PiggyBank, Wallet } from 'lucide-react';
import { FloatingAddButton } from '@components/ui/AddButton';
import { Modal } from '@components/ui/Modal';

const actions = [
  { to: '/credentials', label: 'New credential', icon: KeyRound, color: 'text-cova-credentials' },
  { to: '/notes', label: 'New note', icon: FileText, color: 'text-cova-notes' },
  { to: '/tasks', label: 'New task', icon: CircleCheck, color: 'text-cova-tasks' },
  { to: '/schedule', label: 'New schedule block', icon: Clock, color: 'text-cova-primaryHover' },
  { to: '/calendar', label: 'New reminder', icon: CalendarDays, color: 'text-cova-primaryHover' },
  { to: '/wallet', label: 'Add wallet', icon: Wallet, color: 'text-cova-success' },
  { to: '/savings', label: 'New savings goal', icon: PiggyBank, color: 'text-cova-primaryHover' },
];

export function QuickAdd() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <>
      <FloatingAddButton label="Quick Add" onClick={() => setOpen(true)} />
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Quick Add" size="sm">
        <div className="pb-[env(safe-area-inset-bottom)]">
          {actions.map(({ to, label, icon: Icon, color }) => (
            <button
              key={to}
              type="button"
              onClick={() => navigate(to, { state: { quickAdd: true } })}
              className="flex min-h-[52px] w-full items-center gap-4 rounded-lg px-2 py-2 text-left text-base font-medium text-cova-text [@media(hover:hover)]:hover:bg-cova-surfaceHover active:bg-cova-surfaceHover"
            >
              <Icon size={20} className={color} aria-hidden="true" />
              {label}
              <ChevronRight size={16} className="ml-auto text-cova-textSecondary" aria-hidden="true" />
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
