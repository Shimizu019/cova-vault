import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { PermissionStatus } from '@capacitor/local-notifications';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'unsupported';

const isNative = Capacitor.isNativePlatform();

export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNative) {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission as NotificationPermissionState;
  }
  try {
    const status: PermissionStatus = await LocalNotifications.checkPermissions();
    return status.display as NotificationPermissionState;
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNative) {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    try {
      const result = await Notification.requestPermission();
      return result as NotificationPermissionState;
    } catch {
      return 'unsupported';
    }
  }
  try {
    // Race the native request against a timeout. On some devices/emulators the
    // permission-result callback can fail to be delivered (the JS promise then
    // never settles), which would otherwise leave onboarding stuck on
    // "Requesting…" forever. If that happens, fall back to the permission
    // state the OS has recorded so the user always reaches a determinate
    // outcome. The native request itself is left to complete/cancel on its
    // own; we simply stop waiting for its callback.
    const status = await requestWithTimeout();
    if (status !== null) {
      return status.display as NotificationPermissionState;
    }
    return await getNotificationPermission();
  } catch {
    return 'unsupported';
  }
}

const PERMISSION_REQUEST_TIMEOUT_MS = 15000;

function requestWithTimeout(): Promise<PermissionStatus | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), PERMISSION_REQUEST_TIMEOUT_MS);
    LocalNotifications.requestPermissions().then(
      (status) => {
        clearTimeout(timer);
        resolve(status);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export async function sendNotification(title: string, body: string): Promise<boolean> {
  if (!isNative) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    try {
      new Notification(title, { body, icon: '/icons/icon-192.png' });
      return true;
    } catch {
      return false;
    }
  }
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Math.random() * 100000) + 1,
          title,
          body,
          smallIcon: 'ic_stat_icon_config_sample',
          iconColor: '#8B5CF6',
          schedule: { at: new Date(Date.now() + 1000) },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
