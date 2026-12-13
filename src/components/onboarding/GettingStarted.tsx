import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Bell, FolderOpen, ArrowRight, CheckCircle, Loader2, XCircle, AlertTriangle } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Button } from '@components/ui/Button';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '@lib/notifications/notifications';
import {
  markOnboardingComplete,
  setOnboardingNotificationOutcome,
} from '@lib/startup/onboardingState';

interface GettingStartedProps {
  onComplete: () => void;
}

type Step = 'welcome' | 'notifications' | 'storage';

const STEPS: Array<{ id: Step; label: string; icon: typeof ShieldCheck }> = [
  { id: 'welcome', label: 'Welcome', icon: ShieldCheck },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'storage', label: 'Storage', icon: FolderOpen },
];

const STEP_MESSAGES: Record<Step, { title: string; description: string }> = {
  welcome: {
    title: 'Your digital life. Your control.',
    description:
      'Keep your important information organized in one private space, designed to stay under your control.',
  },
  notifications: {
    title: 'Never miss what matters.',
    description: 'Get helpful reminders and important updates from Cova Vault.',
  },
  storage: {
    title: 'Your backups. Your choice.',
    description:
      'Choose where your backups are saved and select the files you want to restore, whenever you need them. When you export a backup, Android lets you pick the exact folder — Cova never gets broad access to your files.',
  },
};

/**
 * First-run onboarding (spec sections 4-7): Get Started -> Notifications ->
 * Storage explanation -> existing entry (/lock).
 *
 * Completion is persisted in plain preferences (onboardingState) — readable
 * before unlock. The storage step requests NO permission: backup uses the
 * Android Storage Access Framework picker at export time (BackupPicker
 * plugin), so there is nothing to grant here.
 */
export function GettingStarted({ onComplete }: GettingStartedProps) {
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [notificationState, setNotificationState] = useState<NotificationPermissionState>('prompt');
  const [isRequesting, setIsRequesting] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const stepIndex = STEPS.findIndex((s) => s.id === currentStep);
  const isLastStep = stepIndex === STEPS.length - 1;
  const CurrentIcon = STEPS[stepIndex].icon;
  const progress = ((stepIndex + 1) / STEPS.length) * 100;

  useEffect(() => {
    let cancelled = false;
    void getNotificationPermission().then((perm) => {
      if (!cancelled) setNotificationState(perm);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const goNext = useCallback(() => {
    if (stepIndex < STEPS.length - 1) setCurrentStep(STEPS[stepIndex + 1].id);
  }, [stepIndex]);

  const handleNotificationRequest = useCallback(async () => {
    setIsRequesting(true);
    try {
      const perm = await requestNotificationPermission();
      setNotificationState(perm);
      // Persist the outcome so onboarding never re-asks after a denial.
      // Settings remains the place to change it later.
      await setOnboardingNotificationOutcome(perm === 'granted' ? 'granted' : 'denied');
    } finally {
      setIsRequesting(false);
    }
  }, []);

  const handleSkipNotifications = useCallback(async () => {
    await setOnboardingNotificationOutcome('skipped');
    goNext();
  }, [goNext]);

  const finish = useCallback(async () => {
    setIsFinishing(true);
    try {
      await markOnboardingComplete();
      onComplete();
    } finally {
      setIsFinishing(false);
    }
  }, [onComplete]);

  const handleNext = useCallback(() => {
    if (isLastStep) void finish();
    else goNext();
  }, [isLastStep, finish, goNext]);

  const goBack = useCallback(() => {
    if (stepIndex > 0) setCurrentStep(STEPS[stepIndex - 1].id);
  }, [stepIndex]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C10] text-cova-text">
      <div className="pointer-events-none fixed left-0 right-0 top-0 z-40 h-1">
        <div
          className="h-full bg-gradient-to-r from-cova-primary to-purple-400 transition-all duration-500"
          style={{ width: progress + '%' }}
          role="progressbar"
          aria-valuenow={stepIndex + 1}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
        />
      </div>

      <main
        className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8"
        style={{
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="animate-fade-in w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-2" role="tablist" aria-label="Onboarding steps">
            {STEPS.map((step, i) => (
              <div
                key={step.id}
                role="tab"
                aria-selected={i === stepIndex}
                aria-label={step.label + ' ' + (i + 1) + ' of ' + STEPS.length}
                className={
                  'flex h-9 w-9 items-center justify-center rounded-full transition-colors ' +
                  (i <= stepIndex ? 'bg-cova-primary text-white' : 'bg-white/10 text-cova-textMuted')
                }
              >
                {i < stepIndex ? (
                  <CheckCircle className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <span className="text-sm font-semibold">{i + 1}</span>
                )}
              </div>
            ))}
          </div>

          <div className="mb-8 text-center">
            <div className="relative mx-auto mb-6 flex h-16 w-16 items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-cova-primary/15 blur-xl" aria-hidden="true" />
              <CurrentIcon className="relative h-10 w-10 text-cova-primary" aria-hidden="true" />
            </div>
            {currentStep === 'welcome' && (
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-cova-primary">
                Welcome to Cova Vault
              </p>
            )}
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[34px]">{STEP_MESSAGES[currentStep].title}</h1>
            <p className="mx-auto mt-3 max-w-sm leading-relaxed text-cova-textSecondary">
              {STEP_MESSAGES[currentStep].description}
            </p>
          </div>

          <div className="space-y-4">
            {currentStep === 'welcome' && (
              <p className="text-center text-sm text-cova-textMuted">Private. Local. Yours.</p>
            )}

            {currentStep === 'notifications' && (
              <div className="space-y-3">
                <div
                  className={
                    'flex items-center gap-3 rounded-xl border p-4 ' +
                    (notificationState === 'granted'
                      ? 'border-cova-success bg-cova-successLight'
                      : notificationState === 'denied'
                        ? 'border-cova-danger bg-cova-dangerLight'
                        : 'border-cova-warning bg-cova-warningLight')
                  }
                  role="status"
                >
                  <div
                    className={
                      'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ' +
                      (notificationState === 'granted'
                        ? 'bg-cova-successLight text-cova-success'
                        : notificationState === 'denied'
                          ? 'bg-cova-dangerLight text-cova-danger'
                          : 'bg-cova-warningLight text-cova-warning')
                    }
                  >
                    {notificationState === 'granted' && <CheckCircle className="h-5 w-5" aria-hidden="true" />}
                    {notificationState === 'denied' && <XCircle className="h-5 w-5" aria-hidden="true" />}
                    {(notificationState === 'prompt' || notificationState === 'prompt-with-rationale') && (
                      <Bell className="h-5 w-5" aria-hidden="true" />
                    )}
                    {notificationState === 'unsupported' && <AlertTriangle className="h-5 w-5" aria-hidden="true" />}
                  </div>
                  <div className="text-left">
                    <p className="font-medium text-cova-text">
                      {notificationState === 'granted'
                        ? 'Notifications enabled'
                        : notificationState === 'denied'
                          ? 'Notifications off'
                          : 'Reminders, when you need them'}
                    </p>
                    <p className="text-sm text-cova-textMuted">
                      {notificationState === 'granted'
                        ? 'You will receive task, schedule and savings reminders.'
                        : notificationState === 'denied'
                          ? 'No problem — you can allow them anytime in Settings.'
                          : 'For tasks, schedule events and savings milestones.'}
                    </p>
                  </div>
                </div>

                {notificationState !== 'granted' && notificationState !== 'denied' && (
                  <Button variant="primary" size="lg" className="w-full" onClick={handleNotificationRequest} disabled={isRequesting}>
                    {isRequesting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                        Requesting…
                      </>
                    ) : (
                      'Allow Notifications'
                    )}
                  </Button>
                )}
              </div>
            )}

            {currentStep === 'storage' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-cova-border bg-cova-surface p-4 text-left">
                  <h2 className="mb-2 font-medium text-cova-text">Backups use Android’s file picker</h2>
                  <ul className="space-y-1.5 text-sm text-cova-textSecondary">
                    <li>• When you export, you choose the exact folder — nothing is scanned or uploaded.</li>
                    <li>• Cova requests no broad storage or media permission, now or later.</li>
                    <li>• Restore works the same way: pick your backup file, whenever you need it.</li>
                  </ul>
                </div>
                <p className="text-center text-sm text-cova-textMuted">Your files stay under your control.</p>
              </div>
            )}
          </div>

          <div className="mt-8 flex items-center gap-3">
            {stepIndex > 0 ? (
              <Button variant="ghost" onClick={goBack} className="flex-1">
                Back
              </Button>
            ) : (
              <span className="flex-1" aria-hidden="true" />
            )}

            {currentStep === 'notifications' && notificationState !== 'denied' ? (
              <Button variant="secondary" onClick={handleSkipNotifications} className="flex-1">
                Not Now
              </Button>
            ) : (
              <span className="flex-1" aria-hidden="true" />
            )}

            <Button variant="primary" size="lg" className="flex-1" onClick={handleNext} disabled={isFinishing}>
              {isFinishing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              )}
              {currentStep === 'storage' || (currentStep === 'notifications' && notificationState === 'denied') ? 'Continue' : currentStep === 'welcome' ? 'Get Started' : 'Next'}
            </Button>
          </div>
        </div>
      </main>

      <footer
        className="border-t border-white/5 px-4 py-4 text-center"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <p className="cova-mono text-xs uppercase tracking-[0.18em] text-cova-textMuted/70">
          {Capacitor.isNativePlatform() ? 'Private · Local · Yours' : 'AES-256 · Local-only · No cloud sync'}
        </p>
      </footer>
    </div>
  );
}
