import { useEffect, useState } from 'react';
import { Bell, BellRing, Send } from 'lucide-react';
import { Toggle } from '@components/ui/Toggle';
import { Button } from '@components/ui/Button';
import { useSettingsStore, useUIStore } from '@store';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendNotification,
  type NotificationPermissionState,
} from '@lib/notifications/notifications';
import { Capacitor } from '@capacitor/core';
import { APP_NAME } from '@lib/appName';

const STATUS_LABEL: Record<NotificationPermissionState, string> = {
  granted: 'Allowed',
  denied: 'Blocked — enable it in your device Settings',
  prompt: 'Not asked yet',
  'prompt-with-rationale': 'Not asked yet',
  unsupported: 'Not supported on this platform',
};

export function NotificationsSection() {
  const { settings, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();
  const [permission, setPermission] = useState<NotificationPermissionState>('prompt');
  const [busy, setBusy] = useState(false);
  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    void getNotificationPermission().then(setPermission);
  }, []);

  const handleToggle = async (enabled: boolean) => {
    updateSettings({ notifications: enabled });
    if (!enabled) {
      addToast('Notifications turned off. Change this anytime in your device Settings.', 'info');
      return;
    }
    setBusy(true);
    const result = await requestNotificationPermission();
    setPermission(result);
    setBusy(false);
    if (result === 'granted') {
      addToast('Notifications allowed', 'success');
    } else if (result === 'denied') {
      updateSettings({ notifications: false });
      addToast(`Notifications blocked. Enable them in your device Settings → Apps → ${APP_NAME}.`, 'error');
    } else {
      addToast('Notifications are not available on this platform.', 'info');
    }
  };

  const handleTest = async () => {
    if (permission !== 'granted') {
      addToast('Allow notifications first so Cova can send them.', 'info');
      return;
    }
    const ok = await sendNotification(APP_NAME, 'Notifications are working. This is a test message.');
    addToast(ok ? 'Test notification sent' : 'Could not send the test notification.', ok ? 'success' : 'error');
  };

  return (
    <div id="notifications" className="card mb-4 overflow-hidden">
      <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
        <Bell className="w-4 h-4 text-cova-textMuted" />
        <h2 className="text-sm font-semibold text-cova-text">Notifications</h2>
      </div>
      <div className="p-5 space-y-4">
        <Toggle
          checked={settings.notifications}
          onChange={handleToggle}
          label="Allow notifications"
          description={isNative ? 'System permission prompt appears on first enable' : 'Browser notification permission on first enable'}
          disabled={busy}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-cova-textMuted" />
            <p className="text-sm font-medium text-cova-text">Permission status</p>
          </div>
          <span className="text-xs text-cova-textMuted">{STATUS_LABEL[permission]}</span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-cova-text">Test notification</p>
            <p className="text-xs text-cova-textMuted mt-0.5">Send a quick local notification to verify it works</p>
          </div>
          <Button variant="secondary" onClick={handleTest} disabled={permission !== 'granted'}>
            <Send className="w-4 h-4" /> Send test
          </Button>
        </div>
      </div>
    </div>
  );
}
