/* Calisthenics Athlete OS — service worker.
   Enables installability + fast loads. Caches static assets and an offline
   app-shell fallback. NEVER caches /api/* or cross-origin (Supabase) requests,
   so your data is always fresh. */
const CACHE = 'aos-v1'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  let url
  try { url = new URL(req.url) } catch { return }
  if (url.origin !== self.location.origin) return      // leave Supabase/CDN alone
  if (url.pathname.startsWith('/api/')) return          // never cache live data

  const isStatic =
    url.pathname.startsWith('/_next/static') ||
    /\.(?:png|svg|jpg|jpeg|webp|gif|ico|woff2?|ttf)$/.test(url.pathname)

  // Static assets: cache-first (immutable, hashed).
  if (isStatic) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const hit = await cache.match(req)
      if (hit) return hit
      try {
        const res = await fetch(req)
        if (res.ok) cache.put(req, res.clone())
        return res
      } catch {
        return hit || Response.error()
      }
    })())
    return
  }

  // Page navigations: network-first, fall back to cache/offline shell.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      try {
        const res = await fetch(req)
        if (res.ok) cache.put(req, res.clone())
        return res
      } catch {
        return (await cache.match(req)) || (await cache.match('/')) || Response.error()
      }
    })())
  }
})
