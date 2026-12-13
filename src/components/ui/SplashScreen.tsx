import { Loader2 } from 'lucide-react';
import { cn } from '@lib/utils';
import CovaLogo from '@/assets/image/CovaLogo.png';

interface SplashScreenProps {
  leaving?: boolean;
}

/**
 * Brand splash shown while startup initialization runs (spec §2).
 * Official logo, app name, tagline, subtle violet glow, spinner.
 * No feature chips, no progress bar, no card chrome.
 */
export function SplashScreen({ leaving }: SplashScreenProps) {
  return (
    <div
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#0B0C10] transition-opacity duration-500',
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
      role="status"
      aria-label="Loading Cova"
    >
      {/* Subtle violet ambient glow */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-[24%] h-64 w-64 -translate-x-1/2 rounded-full bg-cova-primary/20 blur-[100px]" />
      </div>

      <div className="animate-fade-in relative flex flex-col items-center px-6 text-center">
        <img
          src={CovaLogo}
          alt="Cova"
          className="h-24 w-auto drop-shadow-[0_0_24px_rgba(139,92,246,0.45)]"
        />

        <h1 className="mt-6 text-2xl font-bold tracking-[0.25em] uppercase text-white">
          Cova <span className="text-cova-primary">Vault</span>
        </h1>
        <p className="mt-2 text-sm text-cova-textMuted">Your personal space, protected.</p>
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 pb-[max(2rem,env(safe-area-inset-bottom))]" aria-hidden="true">
        <Loader2 className="h-5 w-5 animate-spin text-cova-primary" />
        <p className="text-sm text-cova-textMuted">Opening your vault…</p>
      </div>
    </div>
  );
}
