import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import { cn } from '@lib/utils';
import { APP_NAME } from '@lib/appName';
import { Button } from '@components/ui/Button';
import CovaLogo from '@/assets/image/CovaLogo.png';

interface InitializationScreenProps {
  /** True while initialization is running. */
  loading: boolean;
  /** Non-null when initialization failed — shows the error state + Retry. */
  error: string | null;
  onRetry: () => void;
  leaving?: boolean;
}

/**
 * Startup initialization surface (spec §3). Shown after the brand splash
 * while `initializeApp()` runs the real preferences hydration. On failure
 * it explains the problem in plain language and offers Retry — it never
 * shows a fake progress percentage and never navigates on failure.
 */
export function InitializationScreen({ loading, error, onRetry, leaving }: InitializationScreenProps) {
  return (
    <div
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#0B0C10] transition-opacity duration-500',
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
      role="status"
      aria-label={error ? `${APP_NAME} could not start` : `Preparing ${APP_NAME}`}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-[24%] h-64 w-64 -translate-x-1/2 rounded-full bg-cova-primary/20 blur-[100px]" />
      </div>

      <div className="animate-fade-in relative flex w-full max-w-sm flex-col items-center px-6 text-center">
        <img
          src={CovaLogo}
          alt="Cova"
          className="h-16 w-auto drop-shadow-[0_0_24px_rgba(139,92,246,0.45)]"
        />

        {error ? (
          <>
            <div className="mt-8 flex h-12 w-12 items-center justify-center rounded-full bg-cova-dangerLight">
              <AlertTriangle className="h-6 w-6 text-cova-danger" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-white">{APP_NAME} couldn’t start</h1>
            <p className="mt-2 text-sm leading-relaxed text-cova-textMuted">
              Something went wrong while preparing your vault on this device. Your saved
              data is untouched — try again.
            </p>
            <p className="mt-3 text-xs text-cova-textMuted/80">{error}</p>
            <Button variant="primary" size="lg" className="mt-6 w-full" onClick={onRetry}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-xl font-bold text-white">Preparing your private space…</h1>
            <p className="mt-2 text-sm leading-relaxed text-cova-textMuted">
              Initializing local storage…
            </p>
            {loading && (
              <Loader2 className="mt-8 h-6 w-6 animate-spin text-cova-primary" aria-hidden="true" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
