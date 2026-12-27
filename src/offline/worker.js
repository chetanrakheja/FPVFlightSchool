// The service worker: keeps one complete version of the game on the device, so that it flies without internet.
// The build writes VERSION, FILES (name: checksum) and PAGE in front of this text and saves it as sw.js. See build.ts.
//
// PAGE is index.html itself. It is not loaded like the other files, because our website stands behind Cloudflare, and
// its Rocket Loader changes the script line of the page at every request: no checksum would ever match.
//
// The rule for updates:
// 1. A page is always served from ONE version. Nothing is replaced while a page of the game is open.
// 2. The browser asks for sw.js when the game is opened, and page.ts asks again while it stays open. When a new
//    version is published, that file differs, and the new version is downloaded beside the old one.
// 3. Each file must match its checksum. One missing or older file, and the new version is not used: next time again.
// 4. The new version takes over when the game is opened the next time, before anything is on the screen
//    (start.ts), and only when no other window of the game is open. A flight is never interrupted.

const HERE = new URL('./', self.location.href).href;
/** Other games may live on the same address, in other folders, so the folder is part of the name. */
const MINE = `fpv-offline ${HERE} `, CACHE = MINE + VERSION;
const mine = async () => (await caches.keys()).filter((n) => n.startsWith(MINE));

const right = async (body, sum) => {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  return btoa(String.fromCharCode(...d)) === sum;
};
/** One file with the right contents: from a version that is already here, or else from the website. */
async function find(name) {
  if (!name) return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const url = HERE + name;
  for (const cacheName of await mine()) {
    const old = await caches.match(url, { cacheName }); if (!old) continue;
    const body = await old.arrayBuffer(); if (await right(body, FILES[name])) return keep(old, body);
  }
  const fresh = await fetch(url, { cache: 'no-cache' }), body = await fresh.arrayBuffer();
  if (!fresh.ok || !(await right(body, FILES[name]))) throw new Error(`Not the file of this version: ${url}`);
  return keep(fresh, body);
}
/** A plain copy. The answer to a redirect may not be used for a page, and other headers are of no use here. */
const keep = (from, body) => new Response(body, { headers: { 'Content-Type': from.headers.get('Content-Type') ?? 'application/octet-stream' } });

/** Get every file that is not here yet. What a broken download has brought stays, so the next try is shorter. */
async function fill() {
  const cache = await caches.open(CACHE), todo = Object.keys(FILES);
  const lane = async () => { for (let name; (name = todo.shift()) !== undefined; ) if (!(await cache.match(HERE + name))) await cache.put(HERE + name, await find(name)); };
  const ends = await Promise.allSettled([lane(), lane(), lane(), lane()]), bad = ends.find((e) => e.status === 'rejected');
  if (!bad) return;
  if (bad.reason?.name === 'QuotaExceededError') await caches.delete(CACHE);
  throw bad.reason;
}

self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil(mine().then((all) => Promise.all(all.filter((n) => n !== CACHE).map((n) => caches.delete(n))))));

self.addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request, at = new URL(url);
  if (method !== 'GET' || !(at.origin + at.pathname).startsWith(HERE)) return;
  let name = (at.origin + at.pathname).slice(HERE.length); if (name === 'index.html') name = '';
  if (!Object.hasOwn(FILES, name) || (mode === 'navigate' && name)) return;
  e.respondWith(caches.match(HERE + name, { cacheName: CACHE }).catch(() => undefined).then((kept) => kept ?? fetch(e.request)));
});

self.addEventListener('message', (e) => {
  const answer = (x) => e.ports[0]?.postMessage(x);
  // Is everything here? The browser may have thrown the files away and kept the worker, so get them again.
  if (e.data === 'ready?') e.waitUntil(fill().then(() => answer(true), () => answer(false)));
  // Asked by a page that has not started the game yet.
  if (e.data === 'take over') e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(HERE));
    const alone = open.length <= 1; answer(alone); if (alone) await self.skipWaiting();
  })());
});
