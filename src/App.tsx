import { useEffect, useReducer, useState, useTransition } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { useThemeSync } from './lib/hooks/useThemeSync';
import { SplashScreen } from './components/ui/SplashScreen';
import { InitializationScreen } from './components/ui/InitializationScreen';
import { initializeApp } from '@lib/startup/startup';

type StartupOutcome =
  | { phase: 'ready'; needsOnboarding: boolean }
  | { phase: 'error'; message: string };

/**
 * Startup gate (spec sections 2, 3, 7):
 *  splash -> initialization -> onboarding (first-run) or /lock.
 *
 * - The brand splash shows first; once real initialization starts the
 *   initialization surface takes over. No fake timers, no fake percentage.
 *   Navigation happens only after `initializeApp()` succeeds.
 * - On failure: understandable error state + Retry (spec section 3).
 * - Returning users (onboarding persisted in plain prefs) skip onboarding.
 * - Safe under React StrictMode double-effects and process recreation:
 *   `initializeApp()` is single-flight, and state setters are guarded
 *   against unmount.
 */
function StartupGate() {
  const [outcome, setOutcome] = useState<StartupOutcome | null>(null);
  const [initializing, startTransition] = useTransition();
  const [attempt, retry] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    let active = true;
    startTransition(async () => {
      try {
        const { needsOnboarding } = await initializeApp();
        if (active) setOutcome({ phase: 'ready', needsOnboarding });
      } catch (err) {
        if (!active) return;
        const message = err instanceof Error ? err.message : 'Unexpected startup error';
        setOutcome({ phase: 'error', message });
      }
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (initializing) {
    return <InitializationScreen loading error={null} onRetry={retry} />;
  }

  if (!outcome) return <SplashScreen />;

  if (outcome.phase === 'error') {
    return <InitializationScreen loading={false} error={outcome.message} onRetry={retry} />;
  }

  return <AppRoutes needsOnboarding={outcome.needsOnboarding} />;
}

function AppContent() {
  useThemeSync();
  return <StartupGate />;
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;