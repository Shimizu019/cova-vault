import { Routes, Route, Navigate } from 'react-router-dom';
import { isFirstTime } from '@lib/auth/authStorage';
import { SecuritySection } from '@features/settings/SecuritySection';
import { SmartBackupSearch } from '@features/settings/SmartBackupSearch';
import { canRestoreFresh } from '@lib/crypto/restoreBackup';
import { useAutoLock } from '@hooks/useAutoLock';
import { unlockMethod } from '@lib/crypto/vaultStorage';
import { AppShell } from '@layout/AppShell';
import { Dashboard } from '@pages/Dashboard';
import { Credentials } from '@pages/Credentials';
import { Generator } from '@pages/Generator';
import { Settings } from '@pages/Settings';
import { Profile } from '@pages/Profile';
import { Notes } from '@pages/Notes';
import { Tasks } from '@pages/Tasks';
import { Favorites } from '@pages/Favorites';
import { Folders } from '@pages/Folders';
import { Calendar } from '@pages/Calendar';
import { Schedule } from '@pages/Schedule';
import { Activity } from '@pages/Activity';
import { Wallet } from '@pages/Wallet';
import { MoneyTracker } from '@pages/MoneyTracker';
import { Savings } from '@pages/Savings';
import { Lock } from '@pages/Lock';
import { About } from '@pages/About';
import { AboutChangelog } from '@pages/AboutChangelog';
import { AboutLicenses } from '@pages/AboutLicenses';
import { AboutPrivacy } from '@pages/AboutPrivacy';
import { DiagnosticsPage } from '@components/features/settings/DiagnosticsSection';
import { GettingStartedPage } from '@pages/GettingStartedPage';

interface AppRoutesProps {
  /** True on first run (onboarding not yet completed in plain prefs). */
  needsOnboarding?: boolean;
}

// The shared setup password must never open the dashboard or creation forms.
function SetupPassword() {
  useAutoLock();
  return (
    <main className="h-dvh overflow-y-auto bg-cova-bg text-cova-text">
      <div className="mx-auto max-w-lg px-4 py-14">
        <h1 className="mb-4 text-xl font-bold">Set your master password</h1>
        <SecuritySection />
      </div>
    </main>
  );
}

function UnlockedShell() {
  if (!unlockMethod()) return <Navigate to="/lock" replace />;
  return isFirstTime() ? <SetupPassword /> : <AppShell />;
}

function FreshRestore() {
  if (!canRestoreFresh()) return <Navigate to="/lock" replace />;
  return (
    <main className="bk-recovery">
      <div className="mx-auto max-w-lg">
        <SmartBackupSearch setup />
      </div>
    </main>
  );
}

export function AppRoutes({ needsOnboarding = false }: AppRoutesProps) {
  return (
    <Routes>
      <Route path="/lock" element={<Lock />} />
      <Route path="/restore" element={<FreshRestore />} />
      <Route
        path="/getting-started"
        element={needsOnboarding ? <GettingStartedPage /> : <Navigate to="/lock" replace />}
      />
      {import.meta.env.DEV && <Route path="/diagnostics" element={<DiagnosticsPage />} />}
      {/* Root redirect lives OUTSIDE AppShell so first-run/relaunch never
          flashes the main shell before onboarding/Lock renders. */}
      <Route path="/" element={<Navigate to={needsOnboarding ? '/getting-started' : '/lock'} replace />} />
      <Route element={<UnlockedShell />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/credentials" element={<Credentials />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/favorites" element={<Favorites />} />
        <Route path="/folders" element={<Folders />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/schedule" element={<Schedule />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/wallet/transactions" element={<Wallet history />} />
        <Route path="/money-tracker" element={<Navigate to="/wallet-tracker" replace />} />
        <Route path="/wallet-tracker" element={<MoneyTracker />} />
        <Route path="/savings" element={<Savings />} />
        <Route path="/generator" element={<Generator />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/about" element={<About />} />
        <Route path="/about/whats-new" element={<AboutChangelog />} />
        <Route path="/about/licenses" element={<AboutLicenses />} />
        <Route path="/about/privacy" element={<AboutPrivacy />} />
        <Route path="*" element={<Navigate to="/lock" replace />} />
      </Route>
    </Routes>
  );
}
