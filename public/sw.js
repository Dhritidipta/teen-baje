// Keeps the last seen version of the page for when there is no connection.
// Online, the page always comes from the network, so nobody is stuck on an old one.

// Other apps can share this web address, so the name says whose cache it is.
const CACHE = 'teen-baje';
const PAGE = './';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(PAGE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') event.respondWith(freshOrSaved(event.request));
});

async function freshOrSaved(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(PAGE, response.clone());
    return response;
  } catch {
    return (await cache.match(PAGE)) ?? Response.error();
  }
}
