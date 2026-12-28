import { Link } from 'react-router-dom';
import { destinations, home } from '@routes/mobileDestinations';
import { cn } from '@lib/utils';

export function BottomNavigation({ pathname }: { pathname: string }) {
  const homeSlot = destinations.findIndex(({ to }) => to === pathname);

  return (
    <nav
      aria-label="Quick navigation"
      className="mobile-nav mx-auto rounded-full border border-cova-borderStrong bg-cova-surface shadow dark:shadow-lg"
    >
      <div className="relative flex">
        {homeSlot >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-full bg-cova-primaryLight border border-cova-primary/30 motion-safe:transition-transform motion-safe:duration-200"
            style={{ width: 100 / destinations.length + '%', transform: `translateX(${homeSlot * 100}%)` }}
          />
        )}
        {destinations.map((destination, index) => {
          const isHome = index === homeSlot;
          const { to, label, icon: Icon } = isHome ? home : destination;
          return (
            <Link
              key={destination.to}
              to={to}
              aria-label={label}
              title={label}
              className={cn(
                'relative flex flex-1 items-center justify-center rounded-full active:bg-cova-primary/20 active:text-cova-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-cova-primary',
                isHome ? 'text-cova-text' : 'text-cova-textSecondary'
              )}
            >
              <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
