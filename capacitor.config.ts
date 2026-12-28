import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cova.vault',
  appName: 'Cova Vault',
  webDir: 'dist',
  // Unlock operations exchange sensitive material over the native bridge.
  android: { loggingBehavior: 'none' },
};

export default config;
