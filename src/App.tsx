import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { useThemeSync } from './lib/hooks/useThemeSync';
import { SplashScreen } from './components/ui/SplashScreen';
import { InitializationScreen } from './components/ui/InitializationScreen';
import { initializeApp } from '@lib/startup/startup';

type StartupPhase = 'splash' | 'initializing' | 'ready' | 'error';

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
  const [phase, setPhase] = useState<StartupPhase>('splash');
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const cancelledRef = useRef(false);

  const run = useCallback(async () => {
    cancelledRef.current = false;
    // Defer state updates out of the effect's synchronous execution path.
    await Promise.resolve();
    if (cancelledRef.current) return;
    setErrorMessage(null);
    setPhase('initializing');
    try {
      const result = await initializeApp();
      if (cancelledRef.current) return;
      setNeedsOnboarding(result.needsOnboarding);
      setPhase('ready');
    } catch (err) {
      if (cancelledRef.current) return;
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected startup error');
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    void run();
    return () => {
      cancelledRef.current = true;
    };
  }, [run]);

  if (phase === 'splash') {
    return <SplashScreen />;
  }

  if (phase === 'initializing') {
    return <InitializationScreen loading error={null} onRetry={() => void run()} />;
  }

  if (phase === 'error') {
    return <InitializationScreen loading={false} error={errorMessage} onRetry={() => void run()} />;
  }

  return <AppRoutes needsOnboarding={needsOnboarding} />;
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