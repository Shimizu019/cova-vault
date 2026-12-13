import { AccountSection } from '@features/settings/AccountSection';

export function Profile() {
  return (
    <div className="flex-1 overflow-auto">
      <div className="p-4 sm:p-6 max-w-3xl mx-auto">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-cova-text">Profile</h1>
          <p className="text-sm text-cova-textMuted mt-1">Manage your local profile name, email, and avatar.</p>
        </div>
        <AccountSection showPasswordChange={false} />
      </div>
    </div>
  );
}
