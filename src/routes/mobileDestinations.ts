import { CalendarDays, CircleCheck, House, KeyRound, User, Wallet } from 'lucide-react';

export const home = { to: '/dashboard', label: 'Home', icon: House } as const;

export const destinations = [
  { to: '/credentials', label: 'Vault', icon: KeyRound },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/tasks', label: 'Tasks', icon: CircleCheck },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/profile', label: 'Profile', icon: User },
] as const;
