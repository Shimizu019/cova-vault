import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Clock, ChevronDown, ChevronRight, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@components/ui/Card';
import { Modal } from '@components/ui/Modal';
import { Toggle } from '@components/ui/Toggle';
import { Input, Label } from '@components/ui/Input';
import { useSettingsStore, useUIStore } from '@store';
import { formatDate } from '@lib/utils';
import { clearVaultPin } from '@lib/auth/vaultPin';
import { flushEncryptedPersistence } from '@lib/crypto/encryptedStorage';
import { isFirstTime, setMasterPassword } from '@lib/auth/authStorage';
import { PinSettings } from './PinSettings';
import { getVaultKey, unlockMethod, reencryptVault, setVaultKey } from '@lib/crypto/vaultStorage';

const AUTO_LOCK_OPTIONS = [
  { label: '1 minute', value: 60 * 1000 },
  { label: '5 minutes', value: 5 * 60 * 1000 },
  { label: '15 minutes', value: 15 * 60 * 1000 },
  { label: '30 minutes', value: 30 * 60 * 1000 },
  { label: 'Never', value: 0 },
];

const CLIPBOARD_OPTIONS = [
  { label: '10 seconds', value: 10 * 1000 },
  { label: '30 seconds', value: 30 * 1000 },
  { label: '1 minute', value: 60 * 1000 },
  { label: '5 minutes', value: 5 * 60 * 1000 },
  { label: 'Never', value: 0 },
];

function SecurityCard({ icon: Icon, title, children }: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex items-center gap-2">
        <Icon size={16} className="text-cova-textMuted" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{title}</h2>
      </CardHeader>
      <CardContent className="py-0">{children}</CardContent>
    </Card>
  );
}

function DurationSelect({ id, label, value, options, onChange }: {
  id: string;
  label: string;
  value: number;
  options: typeof AUTO_LOCK_OPTIONS;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <select id={id} className="input block min-h-12 appearance-none pr-10" value={value}
          onChange={(event) => onChange(Number(event.target.value))}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <ChevronDown size={18} aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-cova-textSecondary" />
      </div>
    </div>
  );
}

export function SecuritySection() {
  const { settings, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErr, setPasswordErr] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const firstTime = isFirstTime();
  const [editingPassword, setEditingPassword] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  if (unlockMethod() === 'pin') {
    return (
      <div id="security">
        <SecurityCard icon={Shield} title="Master password required">
          <div className="space-y-4 py-5">
            <p className="text-sm text-cova-textSecondary">Unlock with your master password to change security settings.</p>
            <button className="btn-primary min-h-12" onClick={() => navigate('/lock', { replace: true, state: { requirePassword: true } })}>
              Lock and use password
            </button>
          </div>
        </SecurityCard>
      </div>
    );
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinBusy || isSavingPassword) return;
    setPasswordErr(null);
    if (newPassword !== newPassword.trim()) return setPasswordErr('Remove spaces at the start or end.');
    if (!newPassword) return setPasswordErr('New password is required');
    if (newPassword.length < 8) return setPasswordErr('Password must be at least 8 characters');
    if (newPassword !== confirmPassword) return setPasswordErr('Passwords do not match');

    setIsSavingPassword(true);
    try {
      const oldKey = getVaultKey();
      if (!oldKey) {
        addToast('Vault is locked. Please unlock first.', 'error');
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
      setPasswordErr('Could not update your password. Check local storage and try again.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  function closePasswordForm() {
    if (isSavingPassword) return;
    setEditingPassword(false);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordErr(null);
  }

  const busy = pinBusy || isSavingPassword;
  const passwordForm = (
    <form onSubmit={handleChangePassword} noValidate className="space-y-4" aria-label="Change master password">
      <p className="text-sm text-cova-textSecondary">
        {firstTime
          ? 'Set your own master password before adding a PIN. Keep it safe as there is no email recovery.'
          : 'Changing your master password removes PIN unlock. You can add a new PIN after unlocking again.'}
      </p>
      <div>
        <Label htmlFor="security-new-password" required>New password</Label>
        <Input id="security-new-password" type="password" required value={newPassword}
          onChange={(event) => { setNewPassword(event.target.value); setPasswordErr(null); }}
          placeholder="At least 8 characters" autoComplete="new-password" disabled={busy} />
      </div>
      <div>
        <Label htmlFor="security-confirm-password" required>Confirm password</Label>
        <Input id="security-confirm-password" type="password" required value={confirmPassword}
          onChange={(event) => { setConfirmPassword(event.target.value); setPasswordErr(null); }}
          placeholder="Re-enter new password" autoComplete="new-password" disabled={busy} />
      </div>
      {passwordErr && <p className="text-sm text-cova-danger" role="alert">{passwordErr}</p>}
      <div className="flex flex-wrap gap-2">
        {!firstTime && (
          <button type="button" className="btn-secondary min-h-12 flex-1" disabled={busy}
            onClick={closePasswordForm}>Cancel</button>
        )}
        <button type="submit" className="btn-primary min-h-12 flex-auto" disabled={busy}>
          {isSavingPassword ? 'Saving…' : 'Update master password'}
        </button>
      </div>
    </form>
  );

  return (
    <div id="security" className="space-y-4">
      <SecurityCard icon={Shield} title="Vault access">
        {firstTime ? (
          <div className="py-5">{passwordForm}</div>
        ) : (
          <div className="divide-y divide-cova-border">
            <PinSettings busy={busy} setBusy={setPinBusy} />
            <button
              type="button" onClick={() => setEditingPassword(true)} disabled={busy}
              aria-label="Change master password" aria-haspopup="dialog"
              className="flex w-full items-center justify-between gap-3 py-4 text-left enabled:hover:text-cova-primary"
            >
              <span>
                <span className="block text-sm font-medium">Master password</span>
                {settings.lastUnlockedAt && (
                  <span className="mt-1 block text-xs text-cova-textSecondary">
                    Last unlocked {formatDate(settings.lastUnlockedAt)}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
                Change<ChevronRight size={16} className="text-cova-textSecondary" aria-hidden="true" />
              </span>
            </button>
            <Modal isOpen={editingPassword} onClose={closePasswordForm} title="Change master password">
              {passwordForm}
            </Modal>
          </div>
        )}
      </SecurityCard>

      <SecurityCard icon={Clock} title="Auto-lock & clipboard">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-4 py-5">
          <DurationSelect id="auto-lock-timeout" label="Lock after inactivity"
            value={settings.autoLock ? settings.autoLockTimeout || AUTO_LOCK_OPTIONS[0].value : 0}
            options={AUTO_LOCK_OPTIONS}
            onChange={(timeout) => updateSettings(timeout
              ? { autoLock: true, autoLockTimeout: timeout }
              : { autoLock: false })} />
          <DurationSelect id="clipboard-clear-delay" label="Clear clipboard after"
            value={settings.clipboardClearDelay} options={CLIPBOARD_OPTIONS}
            onChange={(clipboardClearDelay) => updateSettings({ clipboardClearDelay })} />
        </div>
      </SecurityCard>

      <Card>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal size={16} className="text-cova-textMuted" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              Saved preferences
              <span className="mt-1 block text-xs font-normal text-cova-textSecondary">Password visibility and 2FA</span>
            </span>
            <ChevronDown size={18} className="shrink-0 text-cova-textSecondary group-open:rotate-180" aria-hidden="true" />
          </summary>
          <CardContent className="space-y-4 border-t border-cova-border">
            <p className="text-sm text-cova-textSecondary">Cova saves these preferences but doesn’t apply them yet.</p>
            <Toggle checked={settings.showPasswords} onChange={(showPasswords) => updateSettings({ showPasswords })}
              label="Show passwords" description="Passwords stay hidden until you reveal them." />
            <Toggle checked={settings.twoFactorEnabled} onChange={(twoFactorEnabled) => updateSettings({ twoFactorEnabled })}
              label="Two-factor authentication" description="Unlock still requires only one method." />
          </CardContent>
        </details>
      </Card>
    </div>
  );
}
