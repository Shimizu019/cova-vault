import { Link, NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Key, Wallet, PiggyBank, FileText, CheckSquare,
  Folder, Star, Calendar, Clock, KeyRound, Activity, Settings, Lock, Info,
  ShieldCheck, TrendingDown,
} from 'lucide-react';
import { cn } from '@lib/utils';
import { useUIStore } from '@store';
import CovaLogo from '@/assets/image/CovaLogo.png';
import lockLogo from '@/assets/image/lockLogo.png';
import type { ComponentType } from 'react';

interface NavLinkSpec {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  href: string;
  /** When true, the link is rendered disabled and clicking it shows a "Coming soon" toast. */
  comingSoon?: boolean;
}

const moduleItems: NavLinkSpec[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  { id: 'credentials', label: 'Credentials', icon: Key, href: '/credentials' },
  { id: 'wallet', label: 'Wallet', icon: Wallet, href: '/wallet' },
  { id: 'wallet-tracker', label: 'Wallet Tracker', icon: TrendingDown, href: '/wallet-tracker' },
  { id: 'savings', label: 'Savings', icon: PiggyBank, href: '/savings' },
];

const toolItems: NavLinkSpec[] = [
  { id: 'notes', label: 'Notes', icon: FileText, href: '/notes' },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare, href: '/tasks' },
  { id: 'folder', label: 'Folders', icon: Folder, href: '/folders' },
  { id: 'favorites', label: 'Favorites', icon: Star, href: '/favorites' },
  { id: 'calendar', label: 'Calendar', icon: Calendar, href: '/calendar' },
  { id: 'schedule', label: 'Schedule', icon: Clock, href: '/schedule' },
  { id: 'generator', label: 'Password Generator', icon: KeyRound, href: '/generator' },
];

const securityItems: NavLinkSpec[] = [
  { id: 'activity', label: 'Activity Log', icon: Activity, href: '/activity' },
  { id: 'settings', label: 'Settings', icon: Settings, href: '/settings' },
  { id: 'lock', label: 'Lock', icon: Lock, href: '/lock' },
  { id: 'about', label: 'About', icon: Info, href: '/about' },
];

interface PrimarySidebarProps {
  collapsed: boolean;
}

function NavGroup({ title, items, collapsed }: { title: string; items: NavLinkSpec[]; collapsed: boolean }) {
  const { addToast } = useUIStore();

  const handleClick = (e: React.MouseEvent, item: NavLinkSpec) => {
    if (item.comingSoon) {
      e.preventDefault();
      addToast(`${item.label} — coming soon!`, 'info');
    }
  };

  return (
    <div className="mb-5">
      {!collapsed && (
        <h3 className="px-3 mb-1.5 text-xs font-semibold text-cova-textMuted uppercase tracking-wider">
          {title}
        </h3>
      )}
      <nav className="space-y-0.5" aria-label={`${title} navigation`}>
        {items.map((item) => {
          const Icon = item.icon;

          if (item.comingSoon) {
            // Render as a disabled <button> so the hash href doesn't win and the toast fires
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleClick(e, item)}
                className={cn(
                  'sidebar-item w-full text-left opacity-50 cursor-not-allowed',
                  collapsed && 'justify-center px-2'
                )}
                title={collapsed ? item.label : undefined}
                aria-label={`${item.label} — coming soon`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          }

          if (item.href.includes('#')) {
            return (
              <a
                key={item.id}
                href={item.href}
                className={cn('sidebar-item', collapsed && 'justify-center px-2')}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </a>
            );
          }

          return (
            <NavLink
              key={item.id}
              to={item.href}
              className={({ isActive: navActive }) =>
                cn(
                  'sidebar-item',
                  navActive && 'sidebar-item-active',
                  collapsed && 'justify-center px-2'
                )
              }
              title={collapsed ? item.label : undefined}
            >
              <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function PrimarySidebar({ collapsed }: PrimarySidebarProps) {
  return (
    <aside
      className={cn(
        'flex-shrink-0 bg-cova-sidebar border-r border-cova-sidebarBorder h-full overflow-y-auto scrollbar-thin transition-all duration-slow',
        collapsed ? 'w-20' : 'w-64'
      )}
      aria-label="Primary navigation"
    >
      {/* Logo */}
      <div className={cn('flex items-center justify-center py-5 border-b border-cova-sidebarBorder', collapsed ? 'px-2' : 'px-4')}>
        <img
          src={collapsed ? lockLogo : CovaLogo}
          alt="Cova"
          className={cn('flex-shrink-0', collapsed ? 'w-10 h-10' : 'h-11 w-auto')}
        />
      </div>

      <div className="px-3 py-4">
        <NavGroup title="Overview" items={moduleItems} collapsed={collapsed} />
        <NavGroup title="Tools" items={toolItems} collapsed={collapsed} />
        <NavGroup title="Security" items={securityItems} collapsed={collapsed} />
      </div>

      {!collapsed && (
        <div className="mx-3 mb-4 p-4 rounded-xl bg-gradient-to-br from-cova-primary/20 to-purple-900/20 border border-cova-primary/30">
          <div className="w-8 h-8 rounded-lg bg-cova-primary/30 flex items-center justify-center mb-2">
            <ShieldCheck className="w-4 h-4 text-cova-primary" aria-hidden="true" />
          </div>
          <h4 className="text-sm font-semibold text-cova-text mb-1">Vault backups</h4>
          <p className="text-sm text-cova-textSecondary mb-3">Save or restore an encrypted copy of your vault.</p>
          <Link
            to="/settings#data"
            className="flex min-h-12 items-center justify-center rounded-lg bg-cova-primary hover:bg-cova-primaryHover text-sm text-white font-medium transition-colors"
          >
            Backup &amp; Export
          </Link>
        </div>
      )}
    </aside>
  );
}
