import { initStorage, flushStorage } from '@lib/storage/storage';
import { recoverVaultTransaction } from '../storage/vaultTransaction';
import { useUIStore } from '../store/uiStore';
import { isOnboardingComplete } from './onboardingState';

/**
 * Single-flight startup initialization.
 *
 * Real work done here (before any navigation decision):
 *  1. Hydrate the native preferences cache (`initStorage`) — required by
 *     every store's synchronous cache reads, the auth hash, and the
 *     onboarding flag. Idempotent; safe to re-run on Retry.
 *     Read failures stop startup so partial data cannot appear as a fresh vault.
 *  2. Resolve the onboarding gate from plain prefs (readable pre-unlock).
 *
 * Vault stores are NOT hydrated here — that requires the vault key and
 * stays in `Lock.tsx` (`rehydrateStores` after `setVaultKey`).
 */

export interface StartupResult {
  /** True when onboarding has never been completed → show Get Started flow. */
  needsOnboarding: boolean;
}

let inFlight: Promise<StartupResult> | null = null;

async function runInitialization(): Promise<StartupResult> {
  await initStorage();
  await recoverVaultTransaction();
  await useUIStore.persist.rehydrate();
  await flushStorage();

  return { needsOnboarding: !isOnboardingComplete() };
}

/**
 * Run (or join) the single in-flight initialization. Concurrent callers
 * (React StrictMode double-effects, Retry spam) share one promise; after
 * success the result is cached for the session. On failure the cache is
 * cleared so Retry re-runs for real.
 */
export function initializeApp(): Promise<StartupResult> {
  if (inFlight) return inFlight;
  inFlight = runInitialization().catch((err) => {
    inFlight = null;
    throw err;
  });
  return inFlight;
}

/** Test/Retry hook: forget the cached success so the next call re-runs. */
export function resetInitialization(): void {
  inFlight = null;
}
