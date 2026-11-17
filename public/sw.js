/*
 * MyRoom offline cache. Hash routing means every navigation in the hub is
 * the same index.html; each module app is one more page of the same kind,
 * in a folder of its own (tasks/, habits/ … — written by the build from the
 * module registry, docs/DEVELOPING.md → "Module apps"). Navigations go
 * network-first (deploys land immediately), each page kept under its own
 * address as its offline fallback — never one page's copy for another's
 * address: a module's page loads everything from one folder up, and the
 * hub's page served there would find nothing. Only the build's hashed assets
 * (assets/name-HASH.ext — a new release gives them new names) are
 * cache-first; everything else that keeps its name across releases
 * (boot.js, the manifest, icons, the preset wallpapers) goes network-first
 * with the cache as the offline fallback. Cache-first for those served a
 * stale boot.js for ever: after 0.1.15 renamed the desktop host's bridge,
 * wallpapers kept the old one and never heard the app (tasks/lessons.md).
 * User data never passes through here: IndexedDB is invisible to fetch,
 * and companion /api/ requests are explicitly skipped below — caching
 * those froze reads and duplicated records when the app is served by
 * the companion itself.
 */
// v3: a new name, so activating clears v2's cache-first copies of boot.js and friends.
const CACHE = 'myroom-shell-v3'
// Vite's output names: assets/index-BUDSV6UC.js, assets/plus-jakarta-sans-latin-wght-normal-DnT7a2dv.woff2.
const HASHED = /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/

// The page a navigation is for, as the cache names it: no query, and
// tasks/index.html is tasks/. The hub's is the worker's own folder, './'.
const pageOf = (address) => {
  const page = new URL(address)
  page.search = ''
  page.hash = ''
  page.pathname = page.pathname.replace(/\/index\.html$/, '/')
  return page.href
}

self.addEventListener('install', (event) => {
  // Precache is best-effort: a failed fetch must never break the install —
  // runtime caching picks up anything missed here. The pages open right now
  // go in too: the one that brought this worker loaded before it could be
  // kept, and a module app installed from it should open offline.
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .catch(() => [])
      .then((open) => {
        const pages = open.map((client) => pageOf(client.url)).filter((page) => page.startsWith(self.registration.scope))
        const wanted = new Set([pageOf(self.registration.scope), ...pages, './manifest.webmanifest'])
        return caches.open(CACHE).then((cache) => Promise.allSettled([...wanted].map((url) => cache.add(url))))
      })
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return
  // Live companion data — always straight to the network, never cached.
  if (new URL(request.url).pathname.startsWith('/api/')) return

  // Cache writes/reads are best-effort: a broken CacheStorage must degrade
  // to plain network, never to failed requests.
  const store = (key, response) => {
    const copy = response.clone()
    caches
      .open(CACHE)
      .then((cache) => cache.put(key, copy))
      .catch(() => undefined)
    return response
  }

  if (request.mode === 'navigate') {
    // Only a page that arrived whole is kept: a redirect or an error is passed on, never stored as the page.
    const page = pageOf(request.url)
    event.respondWith(
      fetch(request)
        .then((response) => (response.ok ? store(page, response) : response))
        .catch(() => caches.match(page).then((hit) => hit ?? Response.error())),
    )
    return
  }

  if (!HASHED.test(new URL(request.url).pathname)) {
    // A file that keeps its name across releases: the network's copy, the cache's only offline.
    event.respondWith(
      fetch(request)
        .then((response) => (response.ok ? store(request, response) : response))
        .catch(() => caches.match(request).then((hit) => hit ?? Response.error())),
    )
    return
  }

  event.respondWith(
    caches
      .match(request)
      .catch(() => undefined)
      .then((hit) => hit ?? fetch(request).then((response) => (response.ok ? store(request, response) : response))),
  )
})
