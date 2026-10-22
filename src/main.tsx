import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
// The app's one typeface, bundled: it must work offline, as an extension and from file://.
import '@fontsource-variable/plus-jakarta-sans'
import '@/styles/index.css'
import { detectCompanion, getLockedCompanion, watchForCompanion } from '@/core/storage/companionDetect'
import { requestPersistentStorage } from '@/core/storage/persistence'
import { CompanionFollows } from '@/features/companion/CompanionFollows'
import { CompanionUnlock } from '@/features/companion/CompanionUnlock'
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

// Storage is chosen once at boot, so companion discovery gates the first
// render (bounded to ~a second; instant when none is running locally).
// A companion shared over the Wi-Fi asks for its sync password first.
const root = createRoot(document.getElementById('root')!)
function renderApp() {
  root.render(
    <StrictMode>
      <RouterProvider router={createAppRouter()} />
      <CompanionFollows />
    </StrictMode>,
  )
}
void detectCompanion().finally(() => {
  const locked = getLockedCompanion()
  if (locked === undefined) {
    watchForCompanion()
    return renderApp()
  }
  root.render(
    <StrictMode>
      <CompanionUnlock locked={locked} onDone={renderApp} />
    </StrictMode>,
  )
})
