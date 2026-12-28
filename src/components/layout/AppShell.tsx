import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useUIStore } from '@store';
import { home } from '@routes/mobileDestinations';
import { QuickAdd } from './QuickAdd';
import './mobileNavigation.css';
import { BottomNavigation } from './BottomNavigation';
import { PrimarySidebar } from './PrimarySidebar';
import { SecondarySidebar } from './SecondarySidebar';
import { Menu, Search, ChevronDown, X, User, Settings as SettingsIcon, LogOut, Lock } from 'lucide-react';
import { cn } from '@lib/utils';
import { Avatar } from '@components/ui/Badge';
import { useSettingsStore } from '@store';
import { useAutoLock } from '@hooks/useAutoLock';
import { logVaultDataMetadata, setVaultKey } from '@lib/crypto/vaultStorage';
import { flushStorage } from '@lib/storage/storage';
import { resetVaultPersistence } from '@lib/storage/vaultPersistence';
import { flushEncryptedPersistence } from '@lib/crypto/encryptedStorage';

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sidebarCollapsed, toggleSidebar, toasts, removeToast, searchQuery, setSearchQuery } = useUIStore();
  const { user } = useSettingsStore();
  const [settingsNavOpen, setSettingsNavOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  useAutoLock();

  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 767px)');
    const closeDrawer = () => setMobileNavOpen(false);
    const handler = (e: MediaQueryListEvent) => {
      closeDrawer();
      setIsMobile(e.matches);
    };
    mql.addEventListener('change', handler);
    window.addEventListener('popstate', closeDrawer);
    return () => {
      mql.removeEventListener('change', handler);
      window.removeEventListener('popstate', closeDrawer);
    };
  }, []);

  const contentRef = useRef<HTMLDivElement>(null);

  // Close user dropdown on outside click
  useEffect(() => {
    if (!userDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [userDropdownOpen]);

  // Auto-collapse sidebar when on settings route (per spec)
  const shouldCollapse = sidebarCollapsed || location.pathname.startsWith('/settings');
  const showSecondarySidebar = location.pathname.startsWith('/settings');

  useEffect(() => {
    if (isMobile) contentRef.current?.scrollTo(0, 0);
  }, [location.pathname, isMobile]);

  // Update html lang attr for accessibility
  useEffect(() => {
    document.documentElement.lang = 'en';
  }, []);

  return (
    <div className="mobile-shell flex h-dvh w-full bg-cova-bg text-cova-text overflow-hidden">
      {/* Desktop primary sidebar (hidden on mobile) */}
      <div className="hidden md:block">
        <PrimarySidebar collapsed={shouldCollapse} />
      </div>

      {/* Mobile drawer overlay */}
      {mobileNavOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile drawer (slides in from left) */}
      <div
        className={cn(
          'md:hidden fixed inset-y-0 left-0 z-50 transform transition-transform duration-slow ease-out pb-[env(safe-area-inset-bottom)]',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        inert={!mobileNavOpen}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a')) setMobileNavOpen(false);
        }}
      >
        <div className="relative h-full">
          <PrimarySidebar collapsed={false} />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="absolute top-4 right-4 p-2.5 rounded-lg text-cova-textSecondary hover:bg-cova-surfaceHover hover:text-cova-text transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {showSecondarySidebar && settingsNavOpen && <SecondarySidebar />}

      <main inert={isMobile && mobileNavOpen} className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="flex-shrink-0 bg-cova-bg border-b border-cova-border px-3 sm:px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              if (isMobile) {
                setMobileNavOpen(true);
              } else if (showSecondarySidebar) {
                setSettingsNavOpen((open) => !open);
              } else {
                toggleSidebar();
              }
            }}
            className="p-2.5 rounded-lg text-cova-textSecondary hover:bg-cova-surfaceHover hover:text-cova-text transition-colors"
            aria-label={isMobile ? 'Open navigation' : showSecondarySidebar
              ? (settingsNavOpen ? 'Hide settings navigation' : 'Show settings navigation')
              : (shouldCollapse ? 'Expand sidebar' : 'Collapse sidebar')}
          >
            <Menu className="w-5 h-5" />
          </button>

          {!showSecondarySidebar && (
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cova-textMuted pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="input pl-9 pr-3 w-full"
                aria-label="Global search"
              />
            </div>
          )}

          <div className="flex-1" />

          {/* User */}
          <div className="relative" ref={userDropdownRef}>
            <button
              type="button"
              onClick={() => setUserDropdownOpen((open) => !open)}
              className="flex items-center gap-2 sm:gap-2.5 px-1.5 sm:px-2 py-1.5 rounded-lg hover:bg-cova-surfaceHover transition-colors cursor-pointer"
              aria-haspopup="menu"
              aria-expanded={userDropdownOpen}
              aria-label="Open user menu"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt="User avatar"
                  className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                />
              ) : (
                <Avatar initial={user.avatarInitial} />
              )}
              <div className="hidden md:flex flex-col text-left">
                <span className="text-sm font-medium text-cova-text leading-tight">{user.displayName}</span>
                <span className="text-xs text-cova-textMuted leading-tight">{user.email}</span>
              </div>
              <ChevronDown className={cn('w-4 h-4 text-cova-textMuted hidden md:block transition-transform duration-fast', userDropdownOpen && 'rotate-180')} />
            </button>

            {userDropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 min-w-[200px] bg-cova-modal rounded-xl border border-cova-border py-1 z-50 shadow-lg animate-scale-in"
              >
                <div className="px-3 py-2 border-b border-cova-border md:hidden">
                  <p className="text-sm font-medium text-cova-text truncate">{user.displayName}</p>
                  <p className="text-xs text-cova-textMuted truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-cova-textSecondary hover:bg-cova-surfaceHover hover:text-cova-text transition-colors duration-fast w-full text-left"
                  onClick={() => {
                    setUserDropdownOpen(false);
                    navigate('/profile');
                  }}
                >
                  <User className="w-4 h-4" />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-cova-textSecondary hover:bg-cova-surfaceHover hover:text-cova-text transition-colors duration-fast w-full text-left"
                  onClick={() => {
                    setUserDropdownOpen(false);
                    navigate('/settings#appearance');
                  }}
                >
                  <SettingsIcon className="w-4 h-4" />
                  <span>Settings</span>
                </button>
                <div className="my-1 border-t border-cova-border" />
                <button
                  type="button"
                  role="menuitem"
                  className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-cova-textSecondary hover:bg-cova-surfaceHover hover:text-cova-text transition-colors duration-fast w-full text-left"
                  onClick={() => {
                    setUserDropdownOpen(false);
                    void (async () => {
                      await logVaultDataMetadata('before-lock');
                      await flushEncryptedPersistence();
                      await flushStorage();
                      setVaultKey(null);
                      // Re-arm persistence gates: the next unlock must hydrate
                      // before any store is allowed to write again.
                      resetVaultPersistence();
                      await logVaultDataMetadata('after-lock');
                      navigate('/lock');
                    })();
                  }}
                >
                  <Lock className="w-4 h-4" />
                  <span>Lock Vault</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-cova-danger hover:bg-cova-dangerLight transition-colors duration-fast w-full text-left"
                  onClick={() => {
                    setUserDropdownOpen(false);
                    void (async () => {
                      await logVaultDataMetadata('before-logout');
                      await flushEncryptedPersistence();
                      await flushStorage();
                      setVaultKey(null);
                      // Logout must NOT clear application data. It only re-arms
                      // the persistence gates so the next unlock re-hydrates.
                      resetVaultPersistence();
                      await logVaultDataMetadata('after-logout');
                      navigate('/lock');
                    })();
                  }}
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Content */}
        <div
          ref={contentRef}
          className="mobile-content flex-1 overflow-auto bg-cova-bg md:pb-[env(safe-area-inset-bottom)]"
        >
          <Outlet />
          {isMobile && location.pathname === home.to && <QuickAdd />}
        </div>
        {isMobile && <BottomNavigation pathname={location.pathname} />}
      </main>

      {/* Toasts */}
      <div className="mobile-toasts fixed right-5 left-5 sm:left-auto md:bottom-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto px-4 py-3 rounded-xl shadow-lg border animate-slide-in flex items-center gap-3 sm:min-w-[280px]',
              toast.type === 'success' && 'bg-cova-successLight border-cova-success text-cova-success',
              toast.type === 'error' && 'bg-cova-dangerLight border-cova-danger text-cova-danger',
              toast.type === 'info' && 'bg-cova-primaryLight border-cova-primary text-cova-primary'
            )}
          >
            <span className="text-sm font-medium flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="text-current opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
