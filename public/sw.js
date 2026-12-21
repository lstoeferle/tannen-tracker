/* global caches, self */

const tileCacheName = 'tannen-tracker-map-tiles'
const tileCacheLimit = 256
const tileUrl = /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.destination !== 'image' || request.mode !== 'cors'
    || request.cache !== 'default' || !tileUrl.test(request.url)) return

  event.respondWith(loadTile(event))
})

function isFreshTile(response) {
  if (!response?.ok || response.headers.get('content-type') !== 'image/png') return false

  const cacheControl = response.headers.get('cache-control') ?? ''
  if (/(?:^|,)\s*(?:no-store|no-cache|private)\b/i.test(cacheControl)) return false

  // OSM provides an absolute Expires header readable over CORS. Let the HTTP
  // cache handle responses without it rather than guessing their current age.
  const remaining = Date.parse(response.headers.get('expires')) - Date.now()
  const maxAge = /(?:^|,)\s*max-age=(\d+)\b/i.exec(cacheControl)
  return remaining > 0 && (!maxAge || remaining <= Number(maxAge[1]) * 1000)
}

async function loadTile(event) {
  const { request } = event
  let cache
  try {
    cache = await caches.open(tileCacheName)
    const stored = await cache.match(request)
    if (isFreshTile(stored)) return stored
  } catch {
    // Storage can be unavailable; proceed with normal HTTP caching.
  }

  const response = await fetch(request)
  if (cache && isFreshTile(response)) {
    event.waitUntil(storeTile(cache, request, response.clone()).catch(() => {
      // A full cache must not prevent the map from rendering.
    }))
  }
  return response
}

async function storeTile(cache, request, response) {
  await cache.put(request, response)
  const keys = await cache.keys()
  const overflow = keys.length - tileCacheLimit
  if (overflow > 0) await Promise.all(keys.slice(0, overflow).map(key => cache.delete(key)))
}
