import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Clock, ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@components/ui/Card';
import { Modal } from '@components/ui/Modal';
import { Input, Label } from '@components/ui/Input';
import { useSettingsStore, useUIStore } from '@store';
import { formatDate } from '@lib/utils';
import { changeMasterPassword } from '@lib/auth/passwordChange';
import { MasterPasswordRequired } from '@lib/auth/vaultPin';
import { isFirstTime, validateNewPassword } from '@lib/auth/authStorage';
import { PinSettings } from './PinSettings';
import { unlockMethod } from '@lib/crypto/vaultStorage';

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
  const [currentPassword, setCurrentPassword] = useState('');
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
    if (!firstTime && !currentPassword) return setPasswordErr('Enter your current master password.');
    const invalid = validateNewPassword(newPassword);
    if (invalid) return setPasswordErr(invalid);
    if (newPassword !== confirmPassword) return setPasswordErr('Passwords do not match');

    setIsSavingPassword(true);
    try {
      await changeMasterPassword(newPassword, currentPassword);
      addToast('Master password updated. Please unlock with your new password.', 'success');
      setNewPassword('');
      setConfirmPassword('');
      navigate('/lock', { replace: true });
    } catch (reason) {
      setPasswordErr(reason instanceof MasterPasswordRequired
        ? 'Incorrect current master password.'
        : 'Could not update your password. Check local storage and try again.');
    } finally {
      setCurrentPassword('');
      setIsSavingPassword(false);
    }
  };

  function closePasswordForm() {
    if (isSavingPassword) return;
    setEditingPassword(false);
    setCurrentPassword('');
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
      {!firstTime && (
        <div>
          <Label htmlFor="security-current-password" required>Current master password</Label>
          <Input id="security-current-password" type="password" required data-initial-focus
            autoComplete="current-password" disabled={busy} value={currentPassword}
            onChange={(event) => { setCurrentPassword(event.target.value); setPasswordErr(null); }} />
        </div>
      )}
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

      {!firstTime && <SecurityCard icon={Clock} title="Auto-lock & clipboard">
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
        <p className="pb-5 text-xs text-cova-textSecondary">Clipboard clearing needs the app to stay open and have clipboard access.</p>
      </SecurityCard>}
    </div>
  );
}
