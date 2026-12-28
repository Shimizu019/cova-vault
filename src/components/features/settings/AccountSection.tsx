import { useState } from 'react';
import { User, Camera } from 'lucide-react';
import { Input, Label } from '@components/ui/Input';
import { useSettingsStore, useUIStore } from '@store';
import { useNavigate } from 'react-router-dom';
import { getInitials } from '@lib/utils';
import { clearVaultPin } from '@lib/auth/vaultPin';
import { flushEncryptedPersistence } from '@lib/crypto/encryptedStorage';
import { setMasterPassword } from '@lib/auth/authStorage';
import { getVaultKey, unlockMethod, reencryptVault, setVaultKey } from '@lib/crypto/vaultStorage';

export function AccountSection({ showPasswordChange = true }: { showPasswordChange?: boolean }) {
  const { user, updateUser } = useSettingsStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  // Master-password change form (kept separate from the profile draft because
  // it has validation, confirmation, and its own click-to-save action).
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErr, setPasswordErr] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Unsaved changes draft - initialized lazily from the current user state
  const [draft, setDraft] = useState(() => ({
    name: user.name,
    displayName: user.displayName,
    email: user.email,
    avatarUrl: user.avatarUrl,
  }));

  // Check if there are unsaved changes
  const hasUnsavedChanges =
    draft.name !== user.name ||
    draft.displayName !== user.displayName ||
    draft.email !== user.email ||
    draft.avatarUrl !== user.avatarUrl;

  // Update the draft when inputs change (the store is untouched until save)
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setDraft(prev => ({ ...prev, name: e.target.value }));
  const handleDisplayNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setDraft(prev => ({ ...prev, displayName: e.target.value }));
  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setDraft(prev => ({ ...prev, email: e.target.value }));

  // Commit the draft to the store (only called by the Save Changes button)
  const handleSaveChanges = async () => {
    try {
      const updates: Partial<typeof user> = {};
      if (draft.name !== user.name) updates.name = draft.name;
      if (draft.displayName !== user.displayName) updates.displayName = draft.displayName;
      if (draft.email !== user.email) updates.email = draft.email;
      if (draft.avatarUrl !== user.avatarUrl) updates.avatarUrl = draft.avatarUrl;

      if (Object.keys(updates).length > 0) {
        updateUser(updates);
        addToast('Profile updated', 'success', 1500);
      } else {
        addToast('No changes to save', 'info', 1500);
      }
    } catch {
      addToast('Failed to save changes', 'error', 1500);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPassword) return;
    setPasswordErr(null);

    if (newPassword !== newPassword.trim()) return setPasswordErr('Remove spaces at the start or end.');
    if (!newPassword) {
      setPasswordErr('New password is required');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordErr('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordErr('Passwords do not match');
      return;
    }

    setIsSavingPassword(true);
    try {
      const oldKey = getVaultKey();
      if (!oldKey || unlockMethod() !== 'password') {
        addToast('Unlock with your master password first.', 'error');
        setIsSavingPassword(false);
        return;
      }
      await flushEncryptedPersistence();
      await clearVaultPin();
      const newKey = await reencryptVault(oldKey, newPassword);
      setVaultKey(newKey);
      await setMasterPassword(newPassword);
      addToast('Master password updated. Please unlock with your new password.', 'success');
      setNewPassword('');
      setConfirmPassword('');
      navigate('/lock', { replace: true });
    } catch {
      addToast('Could not update master password', 'error');
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <div id="account" className="card mb-4 overflow-hidden">
      <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
        <User className="w-4 h-4 text-cova-textMuted" />
        <h2 className="text-sm font-semibold text-cova-text">Account</h2>
      </div>
      <div className="p-5 space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 text-white font-bold text-xl flex items-center justify-center overflow-hidden">
            {/* Preview the draft so a staged picture / name is visible before saving */}
            {draft.avatarUrl ? (
              <img src={draft.avatarUrl} alt="User avatar" className="w-full h-full object-cover" />
            ) : (
              getInitials(draft.displayName)
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary text-sm"
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = 'image/*';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (!file) return;
                if (!file.type.startsWith('image/')) {
                  addToast('Please select an image file', 'error');
                  return;
                }
                if (file.size > 2 * 1024 * 1024) {
                  addToast('Image must be smaller than 2 MB', 'error');
                  return;
                }
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const url = ev.target?.result as string;
                  setDraft(prev => ({ ...prev, avatarUrl: url }));
                  addToast('Profile picture staged — click Save Changes', 'success', 2000);
                };
                reader.readAsDataURL(file);
              };
              input.click();
            }}
          >
            <Camera className="w-4 h-4" /> Change Avatar
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label htmlFor="profile-name">Name</Label>
            <Input id="profile-name" defaultValue={draft.name} onChange={handleNameChange} placeholder="Your name" />
          </div>
          <div>
            <Label htmlFor="profile-display">Display Name</Label>
            <Input id="profile-display" defaultValue={draft.displayName} onChange={handleDisplayNameChange} placeholder="Display name" />
          </div>
          <div>
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" type="email" defaultValue={draft.email} onChange={handleEmailChange} placeholder="email@example.com" />
          </div>
        </div>
        <div className="flex justify-end mt-4">
          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={!hasUnsavedChanges}
            className={`btn btn-primary text-sm ${hasUnsavedChanges ? '' : 'opacity-50 cursor-not-allowed'}`}
          >
            {hasUnsavedChanges ? 'Save Changes' : 'No Changes'}
          </button>
        </div>
        {showPasswordChange && <form onSubmit={handleChangePassword} noValidate className="space-y-3" aria-label="Change master password">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="profile-password" required>New Password</Label>
              <Input
                id="profile-password"
                type="password"
                value={newPassword}
                onChange={(e) => { setNewPassword(e.target.value); if (passwordErr) setPasswordErr(null); }}
                placeholder="At least 8 characters"
                error={passwordErr ?? undefined}
                aria-invalid={!!passwordErr || undefined}
                autoComplete="new-password"
                disabled={isSavingPassword}
              />
            </div>
            <div>
              <Label htmlFor="profile-password-confirm" required>Confirm Password</Label>
              <Input
                id="profile-password-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); if (passwordErr) setPasswordErr(null); }}
                placeholder="Re-enter new password"
                error={passwordErr ?? undefined}
                aria-invalid={!!passwordErr || undefined}
                autoComplete="new-password"
                disabled={isSavingPassword}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="btn btn-primary text-sm"
              disabled={isSavingPassword}
              aria-busy={isSavingPassword || undefined}
            >
              {isSavingPassword ? 'Saving…' : 'Update master password'}
            </button>
            <p className="text-xs text-cova-textMuted">
              Use a long, unique passphrase. There is no email-based recovery for a local vault.
            </p>
          </div>
        </form>}
      </div>
    </div>
  );
}
