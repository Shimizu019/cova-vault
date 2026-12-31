import type { CapacitorConfig } from '@capacitor/cli';

// Only a plain release version targets the installed stable app. Development
// and prerelease builds default to their own Android installation.
const tag = process.env.COVA_RELEASE_TAG?.trim()
  || (process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined);
export const releaseVersion = process.env.COVA_VERSION_NAME?.trim() || tag?.replace(/^v/, '');
export const releaseChannel = /^\d+\.\d+\.\d+$/.test(releaseVersion ?? '') ? 'stable' : 'beta';

const config: CapacitorConfig = {
  appId: releaseChannel === 'stable' ? 'com.cova.vault' : 'com.cova.vault.beta',
  appName: releaseChannel === 'stable' ? 'Cova Vault' : 'Cova Beta',
  webDir: 'dist',
  // Unlock operations exchange sensitive material over the native bridge.
  android: { loggingBehavior: 'none' },
};

export default config;
