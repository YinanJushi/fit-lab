// Minimal offline support: the app is fully client-side, so cache what it loads.
// BUILD is replaced with a new value on every production build (vite.config.ts), so each deploy
// installs a new worker with its own cache. The previous deploy's files stay one round longer: a page
// opened before the deploy still asks for them. NEED and MORE are filled in by the build too. The pose
// model and its runtime (~24 MB) live in a cache of their own that survives deploys.
const BUILD = '__BUILD__'
const CACHE = `fitlab-${BUILD}`
const MODELS = 'fitlab-models-v1'
const CORE = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './rider.webp', '__NEED__']
const MORE = ['__MORE__']

// this deploy's copy first, then the one before it
const kept = async (req) => (await (await caches.open(CACHE)).match(req)) ?? caches.match(req)

const isModel = (url) => /\/(models|mediapipe)\//.test(new URL(url).pathname)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).then(() => Promise.all(MORE.map((f) => c.add(f).catch(() => {}))))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => {
        const old = keys.filter((k) => k.startsWith('fitlab-') && k !== CACHE && k !== MODELS).sort()
        return Promise.all(old.slice(0, -1).map((k) => caches.delete(k)))
      })
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return
  if (req.mode === 'navigate') {
    // newest page when online, cached page when offline
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('./', copy)).catch(() => {})
          return res
        })
        .catch(() => kept('./').then((hit) => hit ?? Response.error())),
    )
    return
  }
  const store = isModel(req.url) ? MODELS : CACHE
  // the model never changes under the same name: cache first, network only when missing
  if (store === MODELS) {
    e.respondWith(
      caches.match(req).then((hit) => hit ?? fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(MODELS).then((c) => c.put(req, copy)).catch(() => {}) }
        return res
      })),
    )
    return
  }
  // app files: serve the cache at once, refresh in the background; offline with no copy is an error
  e.respondWith(
    kept(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          // clone now: the page may read the body before the cache does
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}) }
          return res
        })
        .catch(() => null)
      if (hit) {
        e.waitUntil(net)
        return hit
      }
      return net.then((res) => res ?? Response.error())
    }),
  )
})
