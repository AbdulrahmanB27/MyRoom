import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import '@/styles/index.css'
import { requestPersistentStorage } from '@/core/storage/persistence'
import { createAppRouter } from './app/router'

// Ask the browser to shield local data from automatic eviction (silent, no prompt).
void requestPersistentStorage()

// Offline support + installability — production web builds only. The
// wallpaper build boots from file://, where service workers don't exist.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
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
