/*
 * MyRoom offline cache. Hash routing means every navigation is the same
 * index.html: navigations go network-first (deploys land immediately) with
 * the cached shell as the offline fallback; hashed assets are cache-first.
 * User data never passes through here: IndexedDB is invisible to fetch,
 * and companion /api/ requests are explicitly skipped below — caching
 * those froze reads and duplicated records when the app is served by
 * the companion itself.
 */
const CACHE = 'myroom-shell-v2'

self.addEventListener('install', (event) => {
  // Precache is best-effort: a failed fetch must never break the install —
  // runtime caching picks up anything missed here.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(['./', './manifest.webmanifest'].map((url) => cache.add(url))))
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
    event.respondWith(fetch(request).then((response) => store('./', response)).catch(() => caches.match('./')))
    return
  }

  event.respondWith(
    caches
      .match(request)
      .catch(() => undefined)
      .then((hit) => hit ?? fetch(request).then((response) => (response.ok ? store(request, response) : response))),
  )
})
