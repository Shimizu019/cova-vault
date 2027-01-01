import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import capacitor, { releaseChannel, releaseVersion } from './capacitor.config.ts'

// ---------------------------------------------------------------------------
// Build identity — injected into the bundle as __BUILD_INFO__ so any installed
// build can prove which source produced it. CI (GitHub Actions) supplies
// GITHUB_SHA / GITHUB_RUN_NUMBER / GITHUB_REF_NAME; local builds fall back to
// the local git state.
// ---------------------------------------------------------------------------
function resolveGitCommitSha(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'unknown'
  }
}

function resolveBuildNumber(): string {
  if (process.env.GITHUB_RUN_NUMBER) return String(process.env.GITHUB_RUN_NUMBER)
  try {
    return execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return '0'
  }
}

const buildInfo = {
  // The local package version is for display only. It must never select the stable feed.
  channel: releaseChannel,
  version: releaseVersion ?? (JSON.parse(readFileSync('./package.json', 'utf-8')) as { version?: string }).version ?? '0.0.0',
  tag: releaseVersion ? `v${releaseVersion}` : process.env.GITHUB_REF_NAME ?? 'local',
  buildNumber: resolveBuildNumber(),
  commitSha: resolveGitCommitSha(),
  buildTime: new Date().toISOString(),
}


// https://vite.dev/config/
export default defineConfig({
  build: {
    // Capacitor's Android WebView can be much older than the desktop browser.
    // Vite's baseline target emits logical-assignment syntax that older
    // WebViews cannot even parse, leaving the app stuck on the static splash.
    // Chrome 81 is a conservative Android WebView-compatible target.
    target: 'chrome81',
  },
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
    __ANDROID_APP_NAME__: JSON.stringify(capacitor.appName),
  },
  plugins: [
    react(),
    VitePWA({
      // main.tsx registers in browsers only. null keeps Workbox's autoUpdate
      // defaults (skipWaiting and clientsClaim) without injecting a script.
      injectRegister: null,
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png'],
      manifest: {
        name: 'Cova - Password Manager',
        short_name: 'Cova',
        description: 'Your secure password manager and personal vault',
        theme_color: '#0B0C10',
        background_color: '#0B0C10',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@lib': path.resolve(import.meta.dirname, './src/lib'),
      '@components': path.resolve(import.meta.dirname, './src/components'),
      '@context': path.resolve(import.meta.dirname, './src/context'),
      '@pages': path.resolve(import.meta.dirname, './src/pages'),
      '@modals': path.resolve(import.meta.dirname, './src/modals'),
      '@hooks': path.resolve(import.meta.dirname, './src/hooks'),
      '@features': path.resolve(import.meta.dirname, './src/components/features'),
      '@layout': path.resolve(import.meta.dirname, './src/components/layout'),
      '@routes': path.resolve(import.meta.dirname, './src/routes'),
      '@store': path.resolve(import.meta.dirname, './src/lib/store'),
    },
  },
})
