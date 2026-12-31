import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { destinations, home } from '@routes/mobileDestinations';
import { animateNavigation } from './navigationMotion';

export function BottomNavigation({ pathname }: { pathname: string }) {
  const homeSlot = destinations.findIndex(({ to }) => to === pathname);
  const Destination = destinations[homeSlot]?.icon ?? home.icon;
  const nav = useRef<HTMLElement>(null);
  // Start a new transition from the current frame, even when taps come in quickly.
  const position = useRef({
    slot: Math.max(0, homeSlot), depth: homeSlot < 0 ? 0 : 1, hop: 0, scale: 1,
  });

  useLayoutEffect(() => {
    if (nav.current) return animateNavigation(nav.current, position.current, homeSlot);
  }, [homeSlot]);

  return (
    <nav ref={nav} aria-label="Quick navigation" className="mobile-nav">
      <svg aria-hidden="true" className="nav-surface" width="100%" height="100%">
        <circle cy=".65" fill="var(--cova-bg)" stroke="none" />
        <path />
      </svg>
      {destinations.map(({ to, label, icon: Icon }, index) => {
        const raised = index === homeSlot;
        const action = raised ? home.label : label;
        return (
          <Link key={to} to={raised ? home.to : to} className="nav-button" aria-label={action} data-raised={raised}>
            <span className="nav-base" aria-hidden="true"><Icon size={23} strokeWidth={1.8} /></span>
            <span className="nav-label" aria-hidden="true">
              <span className="nav-action">{action}</span>
              {raised && <span className="nav-name">{label}</span>}
            </span>
          </Link>
        );
      })}
      <div className="nav-orb" aria-hidden="true">
        <home.icon size={27} strokeWidth={1.85} />
        <Destination size={27} strokeWidth={1.85} />
      </div>
    </nav>
  );
}
