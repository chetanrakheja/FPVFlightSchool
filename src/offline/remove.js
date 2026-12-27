// The way out. Published as sw.js instead of the worker (offline(false) in vite.config.ts), it takes the place of
// whatever worker a browser has, deletes the kept files and removes itself. Open pages are not reloaded.
const MINE = `fpv-offline ${new URL('./', self.location.href).href} `;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(MINE)) await caches.delete(name);
  await self.registration.unregister();
})()));
