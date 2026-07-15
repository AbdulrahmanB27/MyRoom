import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import '@/styles/index.css'
import { requestPersistentStorage } from '@/core/storage/persistence'
import { createAppRouter } from './app/router'

// Ask the browser to shield local data from automatic eviction (silent, no prompt).
void requestPersistentStorage()

// Offline support + installability — production web builds only. The
// wallpaper (file://) and new-tab extension (chrome-extension://) targets
// are already local; only http(s) wants the service worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // offline caching is an enhancement; the app works without it
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={createAppRouter()} />
  </StrictMode>,
)
