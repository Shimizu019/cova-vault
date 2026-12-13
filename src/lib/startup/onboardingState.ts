import { getStorage } from '@lib/storage/storage';

/**
 * Plain (unencrypted) onboarding progress, stored in the same preferences
 * backend as the master-password hash (`authStorage`).
 *
 * Why not the encrypted settings store? The onboarding gate must be
 * readable BEFORE the vault is unlocked — encrypted stores are undecryptable
 * at that point (see `encryptedStorage` write/read gate). A boolean flag and
 * the notification outcome carry no secrets, so plain prefs are safe here.
 * `onboardingComplete` is mirrored into encrypted settings after hydration
 * for the Settings UI (see `syncOnboardingToSettings`).
 */

const KEY_COMPLETE = 'cova:onboarding-complete';
const KEY_NOTIFICATIONS = 'cova:onboarding-notifications'; // 'granted' | 'denied' | 'skipped'

export type OnboardingNotificationOutcome = 'granted' | 'denied' | 'skipped';

export function isOnboardingComplete(): boolean {
  return getStorage().getItem(KEY_COMPLETE) === '1';
}

export async function markOnboardingComplete(): Promise<void> {
  await getStorage().setItem(KEY_COMPLETE, '1');
}

export function getOnboardingNotificationOutcome(): OnboardingNotificationOutcome | null {
  const v = getStorage().getItem(KEY_NOTIFICATIONS);
  return v === 'granted' || v === 'denied' || v === 'skipped' ? v : null;
}

export async function setOnboardingNotificationOutcome(
  outcome: OnboardingNotificationOutcome
): Promise<void> {
  await getStorage().setItem(KEY_NOTIFICATIONS, outcome);
}
