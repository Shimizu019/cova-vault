import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import { Capacitor } from '@capacitor/core'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// Android already ships its offline assets in the APK. A service worker can
// serve a previous bundle after an update, even across cold starts.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      console.warn('Offline caching is unavailable.')
    })
  })
}

import('./App.tsx').then(({ default: App }) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
