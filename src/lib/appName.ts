import { Capacitor } from '@capacitor/core';

// Keep the web app's product name independent of the Android build.
export const APP_NAME = Capacitor.getPlatform() === 'android' ? __ANDROID_APP_NAME__ : 'Cova Vault';
