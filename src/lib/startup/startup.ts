import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import { initStorage, flushStorage } from '@lib/storage/storage';
import { isOnboardingComplete } from './onboardingState';

/**
 * Single-flight startup initialization.
 *
 * Real work done here (before any navigation decision):
 *  1. Hydrate the native preferences cache (`initStorage`) — required by
 *     every store's synchronous cache reads, the auth hash, and the
 *     onboarding flag. Idempotent; safe to re-run on Retry.
 *  2. Explicit native read-back probe: `initStorage` logs-and-continues on
 *     failure (preserving app boot for the web build), so on native we
 *     verify the preferences bridge actually answers. A failed probe
 *     rejects `initializeApp()` → the UI shows the error state + Retry
 *     instead of navigating into a broken state (spec §3).
 *  3. Resolve the onboarding gate from plain prefs (readable pre-unlock).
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
  await flushStorage();

  if (Capacitor.isNativePlatform()) {
    // Read-back probe: throws → initializeApp rejects → error + Retry UI.
    await Preferences.keys();
  }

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
