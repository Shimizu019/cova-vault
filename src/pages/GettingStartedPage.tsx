import { useNavigate } from 'react-router-dom';
import { GettingStarted } from '@components/onboarding/GettingStarted';

/**
 * Route wrapper for onboarding. On completion the user continues to the
 * existing entry point (`/lock`) — the master-password model is unchanged
 * (spec section 4: no registration/login screens). First-time CHANGEME
 * users still land on Settings → Security after unlocking, via Lock.
 */
export function GettingStartedPage() {
  const navigate = useNavigate();

  const onComplete = () => {
    navigate('/lock', { replace: true });
  };

  return <GettingStarted onComplete={onComplete} />;
}