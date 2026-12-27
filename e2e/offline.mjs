// Flying without internet: first visit, updates, broken downloads and the way out, against a small website that can
// publish another build, fail, or go away. Builds what it needs by itself: node e2e/offline.mjs [words in a name]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer as devServer } from 'vite';
import { open } from './lib.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), tmp = mkdtempSync(join(tmpdir(), 'fpv-offline-'));
const A = join(tmp, 'a'), B = join(tmp, 'b'), OFF = join(tmp, 'off'), BAD = join(tmp, 'bad');
/** The next version: other script, other page, and another picture under the same name. */
const next = { name: 'next', transform: (code, id) => (id.endsWith('/src/main.ts') ? `${code}\nwindow.__next = true;` : null), transformIndexHtml: (t) => t.replace('<title>', '<title>NEXT ') };
const make = (outDir, o = {}) => build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true }, ...o });
await make(A);
cpSync(join(root, 'public'), join(tmp, 'public'), { recursive: true }); cpSync(join(root, 'public/maps/fort.jpg'), join(tmp, 'public/maps/field.jpg'));
await make(B, { publicDir: join(tmp, 'public'), plugins: [next] });
process.env.OFFLINE = 'off'; await make(OFF); delete process.env.OFFLINE;
// A worker that breaks everything: every page and every file is this text.
cpSync(A, BAD, { recursive: true }); writeFileSync(join(BAD, 'sw.js'), "oninstall = () => skipWaiting(); onactivate = (e) => e.waitUntil(caches.open(`fpv-offline ${registration.scope} bad`)); onfetch = (e) => e.respondWith(new Response('broken by the worker'));");

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', woff: 'font/woff', webmanifest: 'application/manifest+json' };
/** Like GitHub Pages: files may be kept for ten minutes. With `s.cloud` the start page is different every time, as behind Cloudflare with Rocket Loader. */
async function site(dir, folder = '/', host = '127.0.0.1') {
  const s = { dir, asked: [], /** name: folder to take it from, or null to break off in the middle */ odd: {} };
  const server = createServer((q, r) => {
    const path = new URL(q.url, 'http://x').pathname; if (!path.startsWith(folder)) return void r.writeHead(404).end();
    const name = decodeURIComponent(path.slice(folder.length)) || 'index.html', from = name in s.odd ? s.odd[name] : s.dir, file = join(from ?? s.dir, name); s.asked.push(name);
    if (!existsSync(file) || !statSync(file).isFile()) return void r.writeHead(404).end();
    let body = readFileSync(file); if (s.cloud && name === 'index.html') body = Buffer.concat([body, Buffer.from(`<!-- ${Math.random()} -->`)]);
    const etag = `"${createHash('sha1').update(body).digest('hex')}"`, head = { 'Content-Type': TYPES[name.split('.').pop()] ?? 'text/plain', 'Cache-Control': 'max-age=600', ETag: etag };
    if (from === null) { r.writeHead(200, { ...head, 'Content-Length': body.length }); r.write(body.subarray(0, 500)); return void setTimeout(() => r.destroy(), 50); }
    if (q.headers['if-none-match'] === etag) return void r.writeHead(304, head).end(); r.writeHead(200, head).end(body);
  });
  await new Promise((ok) => server.listen(0, host, ok)); const port = server.address().port;
  s.url = `http://${host}:${port}${folder}?test&offline&norender`; s.origin = `http://${host}:${port}`;
  s.stop = () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); });
  return s;
}

const { browser, close } = await open();
const button = (p, name) => p.getByRole('button', { name, exact: true }).click();
async function visitor(errors) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const visit = async (url, ready = '.panel') => { const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => errors.push(e.message)); await p.addInitScript(() => { navigator.getGamepads = () => []; window.born = Math.random(); }); await p.goto(url); if (ready) await p.waitForSelector(ready); return p; };
  return { ctx, visit };
}
const says = async (p, text) => { await button(p, 'Settings'); await p.getByText(text).waitFor(); };
const READY = 'Ready. You can fly without internet.', WAITS = 'A new version is ready.', FAILED = 'Not saved on this device yet.', NONE = 'Not available here.';
const ready = (p) => says(p, READY);
/** What the page asks for when somebody comes back to it. */
const back = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
/** Which version is this, in its script, its page and its pictures? */
const version = (p) => p.evaluate(async () => { const sum = async (u) => new Uint8Array(await crypto.subtle.digest('SHA-1', await (await fetch(u)).arrayBuffer())).join(); return [!!window.__next, document.title.startsWith('NEXT'), (await sum('./maps/field.jpg?v=2')) === (await sum('./maps/fort.jpg?v=2'))].map((x) => (x ? 'B' : 'A')).join(''); });
const kept = (p) => p.evaluate(() => caches.keys());
/** Poll an async condition. waitForFunction would take the promise itself for a yes. */
const wait = async (p, test) => { for (const end = Date.now() + 15000; !(await p.evaluate(test)); await p.waitForTimeout(100)) assert.ok(Date.now() < end, `never: ${test}`); };
const gone = (p) => wait(p, async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length);
const fly = async (p, name = 'Take off and land') => {
  await button(p, 'Lessons'); await p.locator('.lesson', { has: p.locator('b', { hasText: name }) }).click(); await button(p, 'Start');
  await p.evaluate(() => { for (let i = 0; i < 300 && !window.__fpv.state().runner.done; i++) window.__fpv.skip(0.5); }); assert.ok(await p.evaluate(() => window.__fpv.state().runner.done)); await p.locator('.card').waitFor();
};
const leave = async (p) => { await p.keyboard.press('Escape'); await button(p, 'Leave'); };

const tests = {
  async 'First visit, then without internet: every map opens, and a lesson is flown'({ visit, ctx }) {
    const s = await site(A, '/games/drone/'), out = []; ctx.on('request', (r) => { if (!r.url().startsWith(s.origin)) out.push(r.url()); });
    let p = await visit(s.url); await ready(p); await p.close(); await s.stop(); const asked = s.asked.length;
    p = await visit(s.url); const failed = []; p.on('requestfailed', (r) => failed.push(r.url())); await p.reload(); await p.waitForSelector('.panel');
    assert.ok(await p.evaluate(async () => { const all = [...document.fonts]; const got = await Promise.all(all.map((f) => f.load().then(() => true, () => false))); return all.length > 5 && got.every(Boolean); }), 'fonts');
    assert.deepEqual(await p.evaluate(async () => { const m = await (await fetch('./manifest.webmanifest')).json(), l = [...document.querySelectorAll('link[rel*=icon]')].map((x) => x.href), bad = []; for (const u of [...m.icons.map((i) => i.src), ...l]) if (!(await fetch(u)).ok) bad.push(u); return bad; }), []);
    await fly(p); await button(p, 'All lessons').catch(() => leave(p));
    await button(p, 'Free flight'); const maps = await p.locator('.map b').allTextContents(); assert.equal(maps.length, 18);
    assert.deepEqual(await p.evaluate(async () => { const bad = []; for (const i of document.querySelectorAll('.map img')) { i.loading = 'eager'; await i.decode().catch(() => bad.push(i.src)); } return bad; }), []);
    for (const m of maps) { await p.locator('.map').getByText(m, { exact: true }).click(); await button(p, 'Fly'); await leave(p); }
    await p.evaluate(() => window.__fpv.draw()); assert.deepEqual(failed, []); assert.equal(s.asked.length, asked); assert.deepEqual(out, []);
  },
  // Four parts, so that they can run side by side.
  ...Object.fromEntries([0, 1, 2, 3].map((part) => [`Without internet: every lesson and job starts, part ${part + 1}`, async ({ visit }) => {
    const s = await site(A), p = await visit(s.url); await ready(p); await s.stop(); await p.reload(); await p.waitForSelector('.panel'); const failed = []; p.on('requestfailed', (r) => failed.push(r.url()));
    for (const tab of ['Lessons', 'Jobs and games']) { await button(p, tab); const n = await p.locator('.lesson').count(); assert.ok(n >= 30); for (let i = part; i < n; i += 4) { await p.locator('.lesson').nth(i).click(); await button(p, 'Start'); assert.equal(await p.evaluate(() => window.__fpv.state().kind), 'lesson'); await leave(p); } }
    assert.deepEqual(failed, []);
  }])),
  async 'Update: old open, new published, not during a flight, and whole at the next visit'({ visit }) {
    const s = await site(A), p = await visit(s.url); await ready(p); await p.reload(); await p.waitForSelector('.panel'); assert.equal(await version(p), 'AAA'); const born = await p.evaluate(() => window.born);
    await button(p, 'Lessons'); await p.locator('.lesson').first().click(); await button(p, 'Start'); s.dir = B; s.asked.length = 0; await back(p); await p.waitForTimeout(700); assert.deepEqual(s.asked, [], 'nothing is loaded during a flight');
    await leave(p); await back(p); await says(p, WAITS); assert.equal(await version(p), 'AAA'); assert.equal(await p.evaluate(() => window.born), born, 'no reload');
    // Files that did not change are not loaded again.
    assert.ok(!s.asked.includes('maps/village.jpg') && s.asked.includes('maps/field.jpg'));
    await p.close(); const q = await visit(s.url); assert.equal(await version(q), 'BBB'); assert.equal((await kept(q)).length, 1); await ready(q); assert.equal(await q.getByText(WAITS).count(), 0);
    await s.stop(); await q.reload(); await q.waitForSelector('.panel'); assert.equal(await version(q), 'BBB'); await fly(q);
  },
  async 'Update: published while nobody plays, one visit loads it and the next one shows it'({ visit }) {
    const s = await site(A); let p = await visit(s.url); await ready(p); await p.close(); s.dir = B;
    p = await visit(s.url); assert.equal(await version(p), 'AAA'); await says(p, WAITS); assert.equal(await version(p), 'AAA'); await p.close();
    p = await visit(s.url); assert.equal(await version(p), 'BBB'); await s.stop();
  },
  async 'Update: a link in the address is still there after the new version took over'({ visit }) {
    const s = await site(A); let p = await visit(s.url); await ready(p); await p.close(); s.dir = B; p = await visit(s.url); await says(p, WAITS); await p.close();
    const { JOIN } = { JOIN: readFileSync(join(root, 'src/friends/code.ts'), 'utf8').match(/export const JOIN = '([^']+)'/)[1] };
    p = await visit(`${s.url}${JOIN}broken`); await p.getByText('This invite link is not complete').waitFor(); assert.equal(await version(p), 'BBB'); await s.stop();
  },
  async 'Update: two windows keep the old version until one is left, and Use it now says so'({ visit }) {
    const s = await site(A), p = await visit(s.url); await ready(p); await p.reload(); await p.waitForSelector('.panel'); const q = await visit(s.url); s.dir = B; await back(p); await says(p, WAITS);
    await q.reload(); await q.waitForSelector('.panel'); assert.equal(await version(q), 'AAA'); assert.equal(await version(p), 'AAA');
    await button(p, 'Use it now'); await p.getByText('Close the other windows').waitFor(); await q.close();
    await button(p, 'Use it now'); await p.waitForFunction(() => window.__next && document.querySelector('.panel')); assert.equal(await version(p), 'BBB'); await s.stop();
  },
  async 'Update: a half published website is never used, and the old version stays whole'({ visit }) {
    const s = await site(A), p = await visit(s.url); await ready(p); await p.reload(); await p.waitForSelector('.panel');
    s.dir = B; s.odd = { 'maps/field.jpg': A, 'maps/fort.jpg': null }; s.asked.length = 0; await back(p); for (const end = Date.now() + 15000; !s.asked.includes('maps/field.jpg'); await p.waitForTimeout(100)) assert.ok(Date.now() < end, 'tried'); await wait(p, async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing; }); assert.ok(await p.evaluate(async () => !(await navigator.serviceWorker.getRegistration()).waiting));
    await p.reload(); await p.waitForSelector('.panel'); assert.equal(await version(p), 'AAA');
    s.odd = {}; await back(p); await says(p, WAITS); await p.reload(); await p.waitForSelector('.panel'); assert.equal(await version(p), 'BBB'); await s.stop();
  },
  async 'Behind Cloudflare: the page is different at every request, and it still flies without internet and updates'({ visit, ctx }) {
    const s = await site(A); s.cloud = true; const p = await visit(s.url); await ready(p); await ctx.setOffline(true); await p.reload(); await p.waitForSelector('.panel'); await fly(p); await leave(p).catch(() => {});
    await ctx.setOffline(false); s.dir = B; await p.reload(); await p.waitForSelector('.panel'); await back(p); await says(p, WAITS); await p.reload(); await p.waitForSelector('.panel'); assert.equal(await version(p), 'BBB'); await s.stop();
  },
  async 'A broken first download: the game works, and the next visit gets only the rest'({ visit }) {
    const s = await site(A); s.odd = { 'maps/fort.jpg': null }; let p = await visit(s.url); await says(p, FAILED); await fly(p); await p.close();
    s.odd = {}; s.asked.length = 0; p = await visit(s.url); await ready(p); assert.ok(s.asked.includes('maps/fort.jpg')); assert.ok(!s.asked.includes('maps/village.jpg')); await s.stop(); await p.reload(); await p.waitForSelector('.panel');
  },
  async 'A full disk: the game works and nothing is left behind'({ visit, ctx }) {
    const s = await site(A), p = await visit('about:blank', null), cdp = await ctx.newCDPSession(p); await cdp.send('Storage.overrideQuotaForOrigin', { origin: s.origin, quotaSize: 300000 });
    await p.goto(s.url); await says(p, FAILED); assert.deepEqual(await kept(p), []); await fly(p); await s.stop();
  },
  async 'The browser threw the files away: they are loaded again'({ visit }) {
    const s = await site(A), p = await visit(s.url); await ready(p); await p.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); }); await p.reload(); await ready(p); await s.stop(); await p.reload(); await p.waitForSelector('.panel');
  },
  async 'The way out: a bad worker is removed from the browser, and progress stays'({ visit }) {
    const s = await site(BAD); let p = await visit(s.url); await p.evaluate(() => localStorage.setItem('fpv-school-v1', JSON.stringify({ stars: { takeoff: 3 } }))); await wait(p, async () => (await navigator.serviceWorker.getRegistration())?.active); await p.close();
    p = await visit(s.url, null); assert.equal(await p.locator('body').textContent(), 'broken by the worker'); s.dir = OFF; await p.reload();
    await gone(p); await p.reload(); await p.waitForSelector('.panel'); await gone(p); assert.equal(await p.evaluate(() => window.__fpv && JSON.parse(localStorage.getItem('fpv-school-v1')).stars.takeoff), 3);
    await says(p, NONE); await fly(p); await s.stop();
  },
  async 'The way out from a good version, and back again'({ visit }) {
    const s = await site(A); let p = await visit(s.url); await ready(p); await p.close(); s.dir = OFF; p = await visit(s.url); await wait(p, async () => !(await navigator.serviceWorker.getRegistration())); await p.reload(); await says(p, NONE); await gone(p);
    s.dir = B; await p.close(); p = await visit(`${s.url}&again`); await ready(p); await s.stop();
  },
  async 'No service workers, a refused one, and plain http on a local network: the game works as before'({ visit, ctx }) {
    const s = await site(A); let p = await visit('about:blank', null); await p.addInitScript(() => { delete Navigator.prototype.serviceWorker; }); await p.goto(s.url); await says(p, NONE); await fly(p); await p.close();
    p = await visit('about:blank', null); await p.addInitScript(() => { navigator.serviceWorker.register = () => Promise.reject(new DOMException('no', 'SecurityError')); }); await p.goto(s.url); await says(p, FAILED); await fly(p); await p.close(); await s.stop();
    const lan = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address; if (!lan) return console.log('      (no local network here: plain http was not tried)');
    const w = await site(A, '/', lan); p = await visit(w.url); assert.equal(await p.evaluate(() => isSecureContext), false); await says(p, NONE); await fly(p); assert.ok(!w.asked.includes('sw.js')); await w.stop();
  },
  async 'npm run dev keeps nothing'({ visit }) {
    const dev = await devServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' }, cacheDir: join(tmp, 'vite') }); await dev.listen();
    try { const p = await visit(`http://127.0.0.1:${dev.httpServer.address().port}/?test&offline&norender`); await says(p, NONE); assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0); assert.deepEqual(await kept(p), []); } finally { await dev.close(); }
  },
  async 'Install button, and friends without a network'({ visit, ctx }) {
    const s = await site(A), p = await visit(s.url); await ready(p); await p.getByText('Add to Home Screen').waitFor();
    assert.ok(await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.prompted = true; }; dispatchEvent(e); return e.defaultPrevented; }));
    await button(p, 'Install'); assert.ok(await p.evaluate(() => window.prompted)); assert.equal(await p.getByRole('button', { name: 'Install', exact: true }).count(), 0);
    await button(p, 'Race'); const note = p.getByText('You are offline. Flying with friends needs a network'); assert.equal(await note.isVisible(), false); await ctx.setOffline(true); await note.waitFor();
    await button(p, 'Fly with friends'); await note.waitFor(); await ctx.setOffline(false); await note.waitFor({ state: 'hidden' }); await s.stop();
  },
};
const only = process.argv.slice(2).join(' ').split('|'), queue = Object.entries(tests).filter(([n]) => only.some((w) => n.includes(w))); let failed = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let t; (t = queue.shift()); ) {
    const at = Date.now(), errors = [], v = await visitor(errors);
    try { await t[1](v); assert.deepEqual(errors, []); console.log(`ok    ${t[0]} (${((Date.now() - at) / 1000).toFixed(1)}s)`); } catch (e) { failed++; console.log(`FAIL  ${t[0]}\n      ${e.stack.split('\n').slice(0, 9).join('\n      ')}`); }
    await v.ctx.close();
  }
}));
await close(); rmSync(tmp, { recursive: true, force: true }); process.exit(failed ? 1 : 0);
